/**
 * Fund profile view model. Pure functions only, so they run on the server and in unit tests.
 *
 * Rules (docs/SPEC.md, Phase 5 and the data rules):
 * - Empty sections and rows are hidden (returned as null or left out).
 * - Only facts with a source URL are shown: team members and portfolio
 *   companies without one are dropped.
 * - Each section lists the sources its facts came from, falling back to the
 *   fund's main source.
 */
import { formatRange } from "./currency.ts";
import {
  CURRENCIES,
  FUND_TYPE_LABELS,
  GEOGRAPHY_LABELS,
  SECTOR_LABELS,
  STAGE_LABELS,
  type Currency,
} from "./taxonomy.ts";

export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const PORTFOLIO_CAP = 30;

/** The row read from Supabase (funds plus related tables). */
export type FundProfileRow = {
  slug: string;
  name: string;
  aliases: string[];
  fund_type: string | null;
  website: string | null;
  description: string | null;
  location: string | null;
  investment_thesis: string | null;
  sectors: string[] | null;
  stages: string[] | null;
  geography: string[] | null;
  ticket_min: number | null;
  ticket_max: number | null;
  ticket_currency: string | null;
  ticket_is_estimate: boolean;
  portfolio: unknown;
  source_url: string;
  verified_at: string | null;
  team_members: { name: string; designation: string | null; source_url: string }[];
  sources: {
    source_url: string;
    source_type: string;
    extracted_information: unknown;
    last_checked_at: string | null;
  }[];
  fund_contacts: {
    person_name: string | null;
    designation: string | null;
    email: string;
    contact_type: string;
    source_url: string;
    verification_status: string;
  }[];
};

export type Evidence = { label: string; text: string };

export type ProfileSource = {
  url: string;
  host: string;
  typeLabel: string;
  lastChecked: string | null;
  usedForTicket: boolean;
  evidence: Evidence[];
};

export type FundProfile = {
  slug: string;
  name: string;
  formerNames: string[];
  typeLabel: string | null;
  website: { url: string; host: string } | null;
  location: string | null;
  verified: string | null;
  overview: { description: string | null; sources: string[] };
  thesis: {
    text: string | null;
    sectors: string[];
    stages: string[];
    geography: string[];
    ticket: { label: string; estimate: boolean; sourceUrl: string } | null;
    sources: string[];
  } | null;
  portfolio: {
    companies: { name: string; url: string | null; sector: string | null; sourceUrl: string }[];
    mayBeIncomplete: boolean;
  } | null;
  team: { name: string; designation: string | null; sourceUrl: string }[] | null;
  contacts: {
    email: string;
    personName: string | null;
    designation: string | null;
    typeLabel: string;
    statusLabel: string;
    sourceUrl: string;
  }[] | null;
  sources: ProfileSource[] | null;
};

// Which recorded quotes back which section (keys of sources.extracted_information).
const OVERVIEW_KEYS = ["description", "location", "offices", "aliases", "founded", "fund", "page_title"];
const THESIS_KEYS = [
  "thesis", "sectors", "stages", "geography", "sectors_and_stage", "ticket_and_stages", "stage_detail",
  "themes", "focus_area_filters", "sector_filters", "stages_firmwide", "sectors_firmwide", "india_stages",
  "india_fund", "scale", "lead", "follow_on", "exclusions", "instrument", "seed_program", "growth",
];
const TICKET_MARKER = "used_for_ticket";

const SOURCE_TYPE_LABELS: Record<string, string> = {
  official_website: "Official website",
  news: "News",
  database: "Database",
  other: "Other",
};
const CONTACT_TYPE_LABELS: Record<string, string> = { generic: "General inbox", professional: "Person" };
const STATUS_LABELS: Record<string, string> = {
  unverified: "Unverified",
  deliverability_checked: "Deliverability checked",
  confirmed: "Confirmed",
};

const isUrl = (value: unknown): value is string => typeof value === "string" && /^https?:\/\/\S+$/.test(value);
const nonEmpty = (value: string | null | undefined) => (value && value.trim() ? value.trim() : null);

export function hostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** "20 Dec 2026" (UTC, so server and browser agree). */
export function formatDate(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

function humanise(key: string): string {
  const text = key.replaceAll("_", " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function evidenceOf(info: unknown): Record<string, unknown> {
  return info && typeof info === "object" && !Array.isArray(info) ? (info as Record<string, unknown>) : {};
}

function labelled(values: string[] | null, labels: Record<string, string>): string[] {
  return (values ?? []).map((v) => labels[v] ?? v);
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

export function buildProfile(row: FundProfileRow): FundProfile {
  const sourcesWith = (keys: string[]) =>
    row.sources
      .filter((s) => isUrl(s.source_url) && Object.keys(evidenceOf(s.extracted_information)).some((k) => keys.includes(k)))
      .map((s) => s.source_url);
  const orMain = (urls: string[]) => (urls.length > 0 ? unique(urls) : [row.source_url]);

  // Ticket: only when disclosed, with its own source.
  const currency = (CURRENCIES as readonly string[]).includes(row.ticket_currency ?? "")
    ? (row.ticket_currency as Currency)
    : null;
  const ticketSource =
    row.sources.find((s) => evidenceOf(s.extracted_information)[TICKET_MARKER] === true)?.source_url ?? null;
  const ticket =
    currency && (row.ticket_min !== null || row.ticket_max !== null) && isUrl(ticketSource)
      ? {
          label: formatRange(row.ticket_min, row.ticket_max, currency),
          estimate: row.ticket_is_estimate,
          sourceUrl: ticketSource,
        }
      : null;

  const thesisText = nonEmpty(row.investment_thesis);
  const sectors = labelled(row.sectors, SECTOR_LABELS);
  const stages = labelled(row.stages, STAGE_LABELS);
  const geography = labelled(row.geography, GEOGRAPHY_LABELS);
  const hasThesis = thesisText || sectors.length || stages.length || geography.length || ticket;

  const companies = (Array.isArray(row.portfolio) ? row.portfolio : []).flatMap((item: unknown) => {
    const p = evidenceOf(item);
    if (typeof p.name !== "string" || !p.name.trim() || !isUrl(p.source_url)) return [];
    return [{
      name: p.name.trim(),
      url: isUrl(p.url) ? p.url : null,
      sector: typeof p.sector === "string" && p.sector.trim() ? p.sector.trim() : null,
      sourceUrl: p.source_url,
    }];
  });

  const team = row.team_members
    .filter((t) => nonEmpty(t.name) && isUrl(t.source_url))
    .map((t) => ({ name: t.name.trim(), designation: nonEmpty(t.designation), sourceUrl: t.source_url }));

  const contacts = row.fund_contacts
    .filter((c) => isUrl(c.source_url) && nonEmpty(c.email))
    .map((c) => ({
      email: c.email,
      personName: nonEmpty(c.person_name),
      designation: nonEmpty(c.designation),
      typeLabel: CONTACT_TYPE_LABELS[c.contact_type] ?? c.contact_type,
      statusLabel: STATUS_LABELS[c.verification_status] ?? c.verification_status,
      sourceUrl: c.source_url,
    }));

  const sources = row.sources
    .filter((s) => isUrl(s.source_url))
    .map((s) => {
      const info = evidenceOf(s.extracted_information);
      return {
        url: s.source_url,
        host: hostname(s.source_url),
        typeLabel: SOURCE_TYPE_LABELS[s.source_type] ?? s.source_type,
        lastChecked: formatDate(s.last_checked_at),
        usedForTicket: info[TICKET_MARKER] === true,
        evidence: Object.entries(info).flatMap(([key, value]) =>
          typeof value === "string" && value.trim() ? [{ label: humanise(key), text: value.trim() }] : [],
        ),
      };
    })
    .sort((a, b) => Number(b.typeLabel === "Official website") - Number(a.typeLabel === "Official website"));

  return {
    slug: row.slug,
    name: row.name,
    formerNames: row.aliases.filter((a) => a.trim()),
    typeLabel: row.fund_type ? (FUND_TYPE_LABELS as Record<string, string>)[row.fund_type] ?? row.fund_type : null,
    website: isUrl(row.website) ? { url: row.website, host: hostname(row.website) } : null,
    location: nonEmpty(row.location),
    verified: formatDate(row.verified_at),
    overview: { description: nonEmpty(row.description), sources: orMain(sourcesWith(OVERVIEW_KEYS)) },
    thesis: hasThesis
      ? { text: thesisText, sectors, stages, geography, ticket, sources: orMain(sourcesWith(THESIS_KEYS)) }
      : null,
    portfolio: companies.length > 0 ? { companies, mayBeIncomplete: companies.length >= PORTFOLIO_CAP } : null,
    team: team.length > 0 ? team : null,
    contacts: contacts.length > 0 ? contacts : null,
    sources: sources.length > 0 ? sources : null,
  };
}
