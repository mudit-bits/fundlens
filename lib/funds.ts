import { cacheLife, cacheTag } from "next/cache";
import { createBrowserClient } from "@/lib/supabase/client";
import type { FundSummary } from "@/lib/discover";
import { buildProfile, SLUG_PATTERN, type FundProfile } from "@/lib/profile";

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
