/**
 * Checks every claim in /api/match results against the database, for three
 * example startups. It does not reuse the app's matching code: it reloads the
 * funds from Supabase and checks each fund, company, quote, URL, stage,
 * geography and ticket shown.
 *
 * Usage (with the app running):
 *   node --env-file=.env.local scripts/check-matches.mts --base http://localhost:3123 --expect rules
 *   ... --expect ai           (when ANTHROPIC_API_KEY is set on the server)
 *   ... --rate-limit 3        (also checks that request 4 from one IP gets HTTP 429)
 */
import { createClient } from "@supabase/supabase-js";
import { randomInt } from "node:crypto";
import { parseArgs } from "node:util";

const { values: args } = parseArgs({
  options: {
    base: { type: "string", default: "http://localhost:3123" },
    expect: { type: "string", default: "rules" },
    "rate-limit": { type: "string" },
  },
});
const BASE = args.base!;
const EXPECT = args.expect as "rules" | "ai" | "fallback";

const INR_PER_USD = 92.3659;
const UNIT = { INR: 10_000_000, USD: 1_000_000 } as const;

type Startup = {
  name: string;
  description: string;
  sector: string;
  stage: string;
  amount: number;
  currency: "INR" | "USD";
  geography: string;
};

// Made-up example startups (not real companies).
export const STARTUPS: Startup[] = [
  {
    name: "LedgerLeaf",
    description:
      "LedgerLeaf gives small retailers in tier-2 Indian cities working-capital loans and digital payments, using their UPI sales data to underwrite credit for merchants.",
    sector: "fintech",
    stage: "seed",
    amount: 4,
    currency: "INR",
    geography: "india",
  },
  {
    name: "Krishi Sense",
    description:
      "Krishi Sense sells low-cost soil and weather sensors to smallholder farmers, with an app that recommends irrigation and fertiliser to improve crop yields and farm income.",
    sector: "agritech",
    stage: "pre-seed",
    amount: 0.5,
    currency: "USD",
    geography: "india",
  },
  {
    name: "OrbitOps",
    description:
      "OrbitOps is AI software for enterprise IT teams: it uses large language models to automate incident response, cloud cost management and developer infrastructure.",
    sector: "saas",
    stage: "series-a",
    amount: 8,
    currency: "USD",
    geography: "us",
  },
];

type Fund = {
  slug: string;
  name: string;
  sectors: string[] | null;
  stages: string[] | null;
  geography: string[] | null;
  ticket_min: number | null;
  ticket_max: number | null;
  ticket_currency: string | null;
  investment_thesis: string | null;
  description: string | null;
  portfolio: unknown;
  source_url: string;
  sources: { source_url: string; extracted_information: unknown }[];
};
type Company = { name: string; sector: string | null; source_url: string };

const LABELS: Record<string, string> = {
  fintech: "Fintech", saas: "SaaS", agritech: "Agritech", "pre-seed": "Pre-seed", seed: "Seed",
  "series-a": "Series A", india: "India", us: "United States", global: "Global",
};

let failures = 0;
let checks = 0;
function check(ok: boolean, message: string) {
  checks++;
  if (!ok) {
    failures++;
    console.error(`  FAIL: ${message}`);
  }
}

const squash = (t: string) => t.replace(/\s+/g, " ").trim();
const documented = (v: string[] | null) => (v && v.length > 0 ? v : null);
const companies = (f: Fund): Company[] =>
  (Array.isArray(f.portfolio) ? f.portfolio : []).flatMap((p: unknown) =>
    p && typeof p === "object" && "name" in p && typeof p.name === "string"
      ? [{ name: p.name, sector: "sector" in p && typeof p.sector === "string" ? p.sector : null, source_url: String((p as { source_url?: unknown }).source_url) }]
      : [],
  );
function knownUrls(f: Fund): Set<string> {
  return new Set([f.source_url, ...f.sources.map((s) => s.source_url), ...companies(f).map((c) => c.source_url)]);
}
const toCurrency = (amount: number, from: string, to: string) =>
  from === to ? amount : from === "USD" ? amount * INR_PER_USD : amount / INR_PER_USD;

/** Clearly incompatible by documented stage or geography (computed here, independently). */
function shouldExclude(f: Fund, s: Startup): boolean {
  const stages = documented(f.stages);
  const geo = documented(f.geography);
  if (stages && !stages.includes(s.stage)) return true;
  if (geo && s.geography !== "global" && !geo.includes(s.geography) && !geo.includes("global")) return true;
  return false;
}

function aiTextOk(text: string, fund: Fund, all: Fund[]): boolean {
  if (/https?:|www\.|@|[₹$]|\b(crore|lakh|million|billion)\b/i.test(text)) return false;
  if (/(^|[^\p{L}\p{N}])\d+([.,]\d+)?($|[^\p{L}\p{N}])/u.test(text)) return false;
  const own = new Set(companies(fund).map((c) => c.name.toLowerCase()));
  for (const other of all) {
    if (other.slug === fund.slug) continue;
    if (text.toLowerCase().includes(other.name.toLowerCase())) return false;
    for (const c of companies(other)) {
      if (c.name.length >= 4 && !own.has(c.name.toLowerCase()) && new RegExp(`\\b${c.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(text)) return false;
    }
  }
  return true;
}

type Reason = { kind: string; text: string; sources: string[] };
type Match = {
  slug: string; name: string; score: number; breakdown: Record<string, number>;
  summary: string; summaryBy: "ai" | "template"; reasons: Reason[];
  relevantPortfolio: { name: string; sector: string | null; sourceUrl: string }[];
  thesisEvidence: { quote: string; sourceUrl: string } | null;
  concerns: Reason[]; aiNotes: string[]; missing: string[]; sources: string[];
};
type Response = {
  mode: string; aiNote: string | null; compatibleCount: number; totalFunds: number;
  matches: Match[]; excluded: { slug: string; name: string; reasons: string[]; sources: string[] }[];
};

const fakeIp = () => `203.0.113.${randomInt(1, 254)}`; // TEST-NET range, so local runs get a fresh limit
async function post(body: unknown, ip: string) {
  return fetch(`${BASE}/api/match`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Forwarded-For": ip },
    body: JSON.stringify(body),
  });
}

async function main() {
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false },
  });
  const { data, error } = await db
    .from("funds")
    .select("slug, name, sectors, stages, geography, ticket_min, ticket_max, ticket_currency, investment_thesis, description, portfolio, source_url, sources (source_url, extracted_information)");
  if (error) throw new Error(error.message);
  const funds = data as Fund[];
  const bySlug = new Map(funds.map((f) => [f.slug, f]));
  console.log(`Database: ${funds.length} funds. Checking ${BASE} (expect mode: ${EXPECT}).\n`);

  const ip = fakeIp();
  for (const s of STARTUPS) {
    const before = checks;
    const res = await post(s, ip);
    check(res.status === 200, `${s.name}: HTTP ${res.status}`);
    if (res.status !== 200) {
      console.error(await res.text());
      continue;
    }
    const r = (await res.json()) as Response;
    const round = s.amount * UNIT[s.currency];

    check(r.mode === (EXPECT === "fallback" ? "rules" : EXPECT), `${s.name}: mode ${r.mode}, expected ${EXPECT}`);
    if (EXPECT === "fallback") check(Boolean(r.aiNote), `${s.name}: fallback should explain that AI ranking was unavailable`);
    if (EXPECT === "ai") check(r.matches.some((m) => m.summaryBy === "ai"), `${s.name}: no Claude explanations kept`);
    check(!JSON.stringify(r).includes(s.description), `${s.name}: response echoes the description`);
    check(r.totalFunds === funds.length, `${s.name}: totalFunds ${r.totalFunds}`);

    // Exclusions, recomputed independently
    const expectedExcluded = new Set(funds.filter((f) => shouldExclude(f, s)).map((f) => f.slug));
    const gotExcluded = new Set(r.excluded.map((e) => e.slug));
    check(
      expectedExcluded.size === gotExcluded.size && [...expectedExcluded].every((x) => gotExcluded.has(x)),
      `${s.name}: excluded ${[...gotExcluded].sort()} but database says ${[...expectedExcluded].sort()}`,
    );
    check(r.compatibleCount === funds.length - expectedExcluded.size, `${s.name}: compatibleCount ${r.compatibleCount}`);
    check(r.matches.length === Math.min(15, r.compatibleCount), `${s.name}: ${r.matches.length} matches shown`);
    for (const e of r.excluded) {
      const f = bySlug.get(e.slug);
      check(Boolean(f) && f!.name === e.name, `excluded ${e.slug}: not in database`);
      if (!f) continue;
      for (const reason of e.reasons) {
        if (reason.startsWith("Invests only at")) check(documented(f.stages) !== null && !f.stages!.includes(s.stage), `excluded ${e.slug}: stage reason "${reason}"`);
        else if (reason.startsWith("Invests only in")) check(documented(f.geography) !== null && !f.geography!.includes(s.geography), `excluded ${e.slug}: geography reason "${reason}"`);
        else check(false, `excluded ${e.slug}: unexpected reason "${reason}"`);
      }
      for (const url of e.sources) check(knownUrls(f).has(url), `excluded ${e.slug}: unknown URL ${url}`);
    }

    // Each match
    const seen = new Set<string>();
    for (const m of r.matches) {
      const f = bySlug.get(m.slug);
      check(Boolean(f), `${m.slug}: fund not in database`);
      if (!f) continue;
      const tag = `${s.name} / ${f.name}`;
      check(!seen.has(m.slug), `${tag}: listed twice`);
      seen.add(m.slug);
      check(m.name === f.name, `${tag}: name "${m.name}"`);
      check(!expectedExcluded.has(m.slug), `${tag}: shown but incompatible`);
      check(Number.isInteger(m.score) && m.score >= 0 && m.score <= 100, `${tag}: score ${m.score}`);
      check(Object.values(m.breakdown).reduce((a, b) => a + b, 0) === m.score, `${tag}: breakdown does not add up`);

      const urls = knownUrls(f);
      for (const url of m.sources) check(urls.has(url), `${tag}: unknown source URL ${url}`);
      for (const r2 of [...m.reasons, ...m.concerns]) {
        check(r2.sources.length > 0, `${tag}: claim without source: "${r2.text}"`);
        for (const url of r2.sources) check(urls.has(url), `${tag}: unknown URL ${url} for "${r2.text}"`);
      }

      const sectors = documented(f.sectors);
      const stages = documented(f.stages);
      const geo = documented(f.geography);
      const tickets = f.ticket_min !== null || f.ticket_max !== null;
      for (const reason of m.reasons) {
        switch (reason.kind) {
          case "sector":
            check(sectors?.includes(s.sector) === true && reason.text.includes(LABELS[s.sector]), `${tag}: sector claim "${reason.text}"`);
            break;
          case "stage":
            check(stages?.includes(s.stage) === true && reason.text.includes(LABELS[s.stage]), `${tag}: stage claim "${reason.text}"`);
            break;
          case "geography":
            check(geo !== null && (geo.includes(s.geography) || geo.includes("global")), `${tag}: geography claim "${reason.text}"`);
            break;
          case "ticket": {
            const min = f.ticket_min === null ? null : toCurrency(f.ticket_min, f.ticket_currency!, s.currency);
            check(tickets && (min === null || min <= round), `${tag}: ticket claim "${reason.text}"`);
            const hasTicketSource = f.sources.some((x) => (x.extracted_information as Record<string, unknown> | null)?.used_for_ticket === true);
            check(hasTicketSource && reason.sources.length === 1, `${tag}: ticket source`);
            break;
          }
          case "portfolio": {
            const n = Number(reason.text.split(" ")[0]);
            check(n > 0 && n <= companies(f).length, `${tag}: portfolio count claim "${reason.text}"`);
            break;
          }
          case "thesis": {
            const words = reason.text.split(": ")[1]?.replace(/\.$/, "").split(", ") ?? [];
            const fundText = `${f.investment_thesis ?? ""} ${f.description ?? ""}`.toLowerCase();
            for (const w of words) {
              const root = w.replace(/y$/, "");
              check(fundText.includes(root) && s.description.toLowerCase().includes(root), `${tag}: shared word "${w}" not in both texts`);
            }
            break;
          }
          default:
            check(false, `${tag}: unknown reason kind ${reason.kind}`);
        }
      }
      for (const c of m.concerns) {
        if (c.kind === "ticket") {
          check(f.ticket_min !== null && toCurrency(f.ticket_min, f.ticket_currency!, s.currency) > round, `${tag}: ticket concern "${c.text}"`);
        } else if (c.kind === "sector") {
          check(sectors !== null && !sectors.includes(s.sector), `${tag}: sector concern "${c.text}"`);
        } else if (c.kind === "geography") {
          check(geo !== null && !geo.includes("global"), `${tag}: geography concern "${c.text}"`);
        } else check(false, `${tag}: unknown concern kind ${c.kind}`);
      }
      check(m.missing.includes("Sector focus not recorded.") === (sectors === null), `${tag}: sector missing flag`);
      check(m.missing.includes("Stage focus not recorded.") === (stages === null), `${tag}: stage missing flag`);
      if (!tickets) check(m.missing.includes("Cheque size not disclosed."), `${tag}: undisclosed cheque not flagged`);

      const portfolio = companies(f);
      for (const p of m.relevantPortfolio) {
        const real = portfolio.find((c) => c.name === p.name);
        check(Boolean(real), `${tag}: portfolio company "${p.name}" not in this fund's portfolio`);
        if (real) check(real.source_url === p.sourceUrl && real.sector === p.sector, `${tag}: "${p.name}" sector/source differ from database`);
      }
      if (m.thesisEvidence) {
        const inThesis = f.investment_thesis !== null && squash(f.investment_thesis).includes(m.thesisEvidence.quote);
        const inDesc = f.description !== null && squash(f.description).includes(m.thesisEvidence.quote);
        check(inThesis || inDesc, `${tag}: quote not word for word from database: "${m.thesisEvidence.quote}"`);
        check(urls.has(m.thesisEvidence.sourceUrl), `${tag}: quote source ${m.thesisEvidence.sourceUrl}`);
      }
      if (m.summaryBy === "ai") check(aiTextOk(m.summary, f, funds), `${tag}: unsafe Claude explanation: "${m.summary}"`);
      for (const note of m.aiNotes) check(aiTextOk(note, f, funds), `${tag}: unsafe Claude note: "${note}"`);
    }

    const top = r.matches.slice(0, 5).map((m) => `${m.name} ${m.score}`).join(", ");
    console.log(`${s.name} (${LABELS[s.sector]}, ${LABELS[s.stage]}, ${LABELS[s.geography]}): mode ${r.mode}, ${r.compatibleCount} compatible, ${r.excluded.length} excluded.`);
    console.log(`  Top: ${top || "none"}`);
    console.log(`  ${checks - before} claims checked.`);
    if (r.aiNote) console.log(`  Note: ${r.aiNote}`);
  }

  // Invalid input is rejected
  const bad = await post({ ...STARTUPS[0], description: "short", extra: 1 }, fakeIp());
  check(bad.status === 400, `invalid input: HTTP ${bad.status}`);

  if (args["rate-limit"]) {
    const limit = Number(args["rate-limit"]);
    const limitIp = fakeIp();
    const statuses: number[] = [];
    for (let i = 0; i <= limit; i++) statuses.push((await post(STARTUPS[0], limitIp)).status);
    check(statuses.slice(0, limit).every((x) => x === 200) && statuses[limit] === 429, `rate limit: statuses ${statuses.join(",")}`);
    console.log(`Rate limit (${limit}): statuses ${statuses.join(", ")}.`);
  }

  console.log(`\n${checks} checks, ${failures} failed.`);
  process.exit(failures === 0 ? 0 : 1);
}

await main();
