import { cacheLife, cacheTag } from "next/cache";
import { createBrowserClient } from "@/lib/supabase/client";
import type { FundSummary } from "@/lib/discover";
import { buildProfile, SLUG_PATTERN, type FundProfile } from "@/lib/profile";
import { toMatchFund, type MatchFund } from "@/lib/match";

/**
 * All funds with the columns the Discover page needs, cached for about an hour
 * (tag "funds"). Throws on failure so errors are never cached; the page's
 * error boundary shows the error state instead.
 */
export async function getFundSummaries(): Promise<FundSummary[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("funds");

  const { data, error } = await createBrowserClient()
    .from("funds")
    .select(
      "slug, name, aliases, fund_type, website, description, location, sectors, stages, geography, ticket_min, ticket_max, ticket_currency, ticket_is_estimate, portfolio",
    )
    .order("name");

  if (error) throw new Error(`Could not load funds: ${error.message}`);

  return data.map(({ portfolio, ...fund }) => ({
    ...fund,
    portfolio_names: portfolioNames(portfolio),
  }));
}

function portfolioNames(portfolio: unknown): string[] {
  if (!Array.isArray(portfolio)) return [];
  return portfolio.flatMap((item: unknown) =>
    item && typeof item === "object" && "name" in item && typeof item.name === "string"
      ? [item.name]
      : [],
  );
}

/**
 * One fund with its team, sources and public contacts, or null if there is no
 * such fund. Row Level Security only returns contacts marked public.
 */
export async function getFundProfile(slug: string): Promise<FundProfile | null> {
  "use cache";
  cacheLife("hours");
  cacheTag("funds", `fund:${slug}`);

  if (!SLUG_PATTERN.test(slug)) return null;

  const { data, error } = await createBrowserClient()
    .from("funds")
    .select(
      `slug, name, aliases, fund_type, website, description, location, investment_thesis,
       sectors, stages, geography, ticket_min, ticket_max, ticket_currency, ticket_is_estimate,
       portfolio, source_url, verified_at,
       team_members (name, designation, source_url),
       sources (source_url, source_type, extracted_information, last_checked_at),
       fund_contacts (person_name, designation, email, contact_type, source_url, verification_status)`,
    )
    .eq("slug", slug)
    .order("name", { referencedTable: "team_members" })
    .maybeSingle();

  if (error) throw new Error(`Could not load fund: ${error.message}`);
  return data ? buildProfile(data) : null;
}

export type PublicContact = {
  email: string;
  personName: string | null;
  designation: string | null;
  contactType: string;
  verificationStatus: string;
  sourceUrl: string;
};

/** Public contacts for all funds, by fund slug. Row Level Security returns only public ones. */
export async function getPublicContacts(): Promise<Record<string, PublicContact[]>> {
  "use cache";
  cacheLife("hours");
  cacheTag("funds", "contacts");

  const { data, error } = await createBrowserClient()
    .from("fund_contacts")
    .select("email, person_name, designation, contact_type, verification_status, source_url, funds!inner (slug)")
    .order("email");

  if (error) throw new Error(`Could not load contacts: ${error.message}`);

  const bySlug: Record<string, PublicContact[]> = {};
  for (const row of data) {
    (bySlug[row.funds.slug] ??= []).push({
      email: row.email,
      personName: row.person_name,
      designation: row.designation,
      contactType: row.contact_type,
      verificationStatus: row.verification_status,
      sourceUrl: row.source_url,
    });
  }
  return bySlug;
}

/** Every fund with what matching needs (thesis, portfolio, ticket, sources). */
export async function getMatchFunds(): Promise<MatchFund[]> {
  "use cache";
  cacheLife("hours");
  cacheTag("funds");

  const { data, error } = await createBrowserClient()
    .from("funds")
    .select(
      `slug, name, aliases, fund_type, website, description, location, investment_thesis,
       sectors, stages, geography, ticket_min, ticket_max, ticket_currency, ticket_is_estimate,
       portfolio, source_url, verified_at,
       team_members (name, designation, source_url),
       sources (source_url, source_type, extracted_information, last_checked_at)`,
    )
    .order("name");

  if (error) throw new Error(`Could not load funds: ${error.message}`);
  return data.map((row) => toMatchFund({ ...row, fund_contacts: [] }));
}

export type LastScan = {
  status: string;
  pagesScanned: number;
  contactsFound: number;
  reason: string | null;
  scannedAt: string;
};

/** The fund's most recent finished website scan, or null. Refreshed when a scan finishes. */
export async function getLastScan(slug: string): Promise<LastScan | null> {
  "use cache";
  cacheLife("hours");
  cacheTag("funds", `fund:${slug}`);

  if (!SLUG_PATTERN.test(slug)) return null;
  const { data, error } = await createBrowserClient()
    .from("scans")
    .select("status, pages_scanned, contacts_found, error, started_at, finished_at, funds!inner (slug)")
    .eq("funds.slug", slug)
    .neq("status", "running")
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw new Error(`Could not load scan: ${error.message}`);
  if (!data) return null;
  return {
    status: data.status,
    pagesScanned: data.pages_scanned,
    contactsFound: data.contacts_found,
    reason: data.error,
    scannedAt: data.finished_at ?? data.started_at,
  };
}
