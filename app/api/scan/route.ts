import { revalidateTag } from "next/cache";
import { z } from "zod";
import { SLUG_PATTERN } from "@/lib/profile";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";
import { crawlWebsite } from "@/lib/scanner/crawl";
import { scanMessage, type ScanStatus, type ScanView } from "@/lib/scanner/view";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * POST /api/scan { slug }: scans the fund's own website (read from the
 * database, never from the request) for publicly listed email addresses.
 */
export const maxDuration = 60;

const CACHE_HOURS = 24;
const STUCK_MINUTES = 2;
const NO_STORE = { "Cache-Control": "no-store" };
const BodySchema = z.strictObject({ slug: z.string().max(100).regex(SLUG_PATTERN) });

type Admin = ReturnType<typeof createAdminClient>;
type ScanRow = {
  status: string;
  pages_scanned: number;
  contacts_found: number;
  error: string | null;
  started_at: string;
  finished_at: string | null;
};

function positiveInt(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

function error(status: number, message: string, headers: Record<string, string> = {}) {
  return Response.json({ error: message }, { status, headers: { ...NO_STORE, ...headers } });
}

async function buildView(admin: Admin, fundId: string, scan: ScanRow, cached: boolean): Promise<ScanView> {
  const [publicRes, heldRes] = await Promise.all([
    admin
      .from("fund_contacts")
      .select("email, contact_type, person_name, source_url")
      .eq("fund_id", fundId)
      .eq("is_public", true)
      .order("email"),
    admin
      .from("fund_contacts")
      .select("id", { count: "exact", head: true })
      .eq("fund_id", fundId)
      .eq("is_public", false)
      .eq("discovery_method", "website_scan"),
  ]);
  if (publicRes.error) throw new Error(publicRes.error.message);
  if (heldRes.error) throw new Error(heldRes.error.message);
  const status = scan.status as ScanStatus;
  return {
    status,
    reason: scan.error,
    message: scanMessage(status, scan.error, scan.pages_scanned, scan.contacts_found),
    pagesScanned: scan.pages_scanned,
    contactsFound: scan.contacts_found,
    contacts: publicRes.data.map((c) => ({
      email: c.email,
      contactType: c.contact_type === "professional" ? "professional" : "generic",
      personName: c.person_name,
      sourceUrl: c.source_url,
    })),
    heldForReview: heldRes.count ?? 0,
    scannedAt: scan.finished_at ?? scan.started_at,
    cached,
  };
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = JSON.parse((await request.text()).slice(0, 1_000));
  } catch {
    return error(400, "Your request could not be read.");
  }
  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) return error(400, "Unknown fund.");
  const { slug } = parsed.data;

  let admin: Admin;
  try {
    admin = createAdminClient();
  } catch (cause) {
    console.error("[scan] not configured:", cause instanceof Error ? cause.message : cause);
    return error(503, "Scanning is temporarily unavailable. Please try again later.");
  }

  try {
    const { data: fund, error: fundError } = await admin.from("funds").select("id, website").eq("slug", slug).maybeSingle();
    if (fundError) throw new Error(fundError.message);
    if (!fund) return error(404, "Unknown fund.");

    // Recover scans left running by a crash or a platform timeout.
    const stuckBefore = new Date(Date.now() - STUCK_MINUTES * 60_000).toISOString();
    const { error: stuckError } = await admin
      .from("scans")
      .update({ status: "failed", error: "stuck", finished_at: new Date().toISOString() })
      .eq("fund_id", fund.id)
      .eq("status", "running")
      .lt("started_at", stuckBefore);
    if (stuckError) throw new Error(stuckError.message);

    const { data: latest, error: latestError } = await admin
      .from("scans")
      .select("status, pages_scanned, contacts_found, error, started_at, finished_at")
      .eq("fund_id", fund.id)
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (latestError) throw new Error(latestError.message);

    if (latest?.status === "running") {
      return Response.json(await buildView(admin, fund.id, latest, false), { status: 409, headers: NO_STORE });
    }
    const freshSince = Date.now() - CACHE_HOURS * 3_600_000;
    if (latest?.finished_at && latest.error !== "stuck" && Date.parse(latest.finished_at) > freshSince) {
      return Response.json(await buildView(admin, fund.id, latest, true), { headers: NO_STORE });
    }

    const limit = positiveInt(process.env.SCAN_RATE_LIMIT, 5);
    const windowSeconds = positiveInt(process.env.SCAN_RATE_WINDOW_SECONDS, 3_600);
    const check = await checkRateLimit(clientIp(request.headers), "scan", limit, windowSeconds);
    if (!check.ok) {
      const minutes = Math.max(1, Math.ceil(check.retryAfterSeconds / 60));
      return error(429, `You have reached the limit of ${limit} scans. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`, {
        "Retry-After": String(check.retryAfterSeconds),
      });
    }

    // The unique index allows one running scan per fund.
    const { data: scan, error: insertError } = await admin
      .from("scans")
      .insert({ fund_id: fund.id, status: "running" })
      .select("id")
      .single();
    if (insertError) {
      if (insertError.code === "23505") return error(409, "A scan of this website is already running. Try again in a minute.");
      throw new Error(insertError.message);
    }

    let finished: ScanRow;
    try {
      const result = await crawlWebsite(fund.website);
      if (result.contacts.length > 0) {
        const { error: saveError } = await admin.from("fund_contacts").upsert(
          result.contacts.map((c) => ({
            fund_id: fund.id,
            email: c.email,
            contact_type: c.contactType,
            person_name: c.personName,
            source_url: c.sourceUrl,
            discovery_method: "website_scan",
            verification_status: "unverified",
            is_public: c.contactType === "generic",
          })),
          { onConflict: "fund_id,email", ignoreDuplicates: true },
        );
        if (saveError) throw new Error(saveError.message);
      }
      const update = {
        status: result.status,
        pages_scanned: result.pagesScanned,
        contacts_found: result.contacts.length,
        error: result.reason,
        finished_at: new Date().toISOString(),
      };
      const { data: row, error: updateError } = await admin
        .from("scans")
        .update(update)
        .eq("id", scan.id)
        .select("status, pages_scanned, contacts_found, error, started_at, finished_at")
        .single();
      if (updateError) throw new Error(updateError.message);
      finished = row;
    } catch (cause) {
      await admin
        .from("scans")
        .update({ status: "failed", error: "unreachable", finished_at: new Date().toISOString() })
        .eq("id", scan.id);
      throw cause;
    }

    // Profiles and the Saved list show the new public contacts on their next visit.
    revalidateTag(`fund:${slug}`, { expire: 0 });
    revalidateTag("contacts", { expire: 0 });
    return Response.json(await buildView(admin, fund.id, finished, false), { headers: NO_STORE });
  } catch (cause) {
    console.error("[scan] failed:", cause instanceof Error ? cause.message : cause);
    return error(503, "Scanning is temporarily unavailable. Please try again later.");
  }
}
