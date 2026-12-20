// Phase 3 seed: validates data/funds.json and upserts it into Supabase.
//
//   npm run db:seed                 validate, then insert or update
//   npm run db:seed -- --validate   validate only, write nothing
//   add --file=path/to/other.json to validate a different file
//
// Safe to run again: funds are upserted on slug, team members on
// (fund_id, name) and sources on (fund_id, source_url). It never deletes rows.
// Uses the secret key from .env.local (server-side only) and prints no key values.

import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import type { Database, Json } from "../types/database.ts";
import { CURRENCIES, FUND_TYPES, GEOGRAPHIES, SECTORS, STAGES } from "../lib/taxonomy.ts";

type PortfolioItem = {
  name: string;
  url: string | null;
  sector: string | null;
  source_url: string;
};

type TeamMember = { name: string; designation: string | null; source_url: string };

type Source = {
  source_url: string;
  source_type: "official_website" | "news" | "database" | "other";
  extracted_information: { [key: string]: Json };
};

type FundRecord = {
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
  ticket_source_url: string | null;
  portfolio: PortfolioItem[];
  portfolio_is_partial: boolean;
  source_url: string;
  verified_at: string | null;
  team_members: TeamMember[];
  sources: Source[];
  review_notes: string[];
};

const fileArg = process.argv.find((arg) => arg.startsWith("--file="));
const DATA_FILE = fileArg ? fileArg.slice("--file=".length) : new URL("../data/funds.json", import.meta.url);
const SOURCE_TYPES = ["official_website", "news", "database", "other"];

const isUrl = (value: unknown): value is string =>
  typeof value === "string" && /^https?:\/\/\S+$/.test(value);
const isText = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;
const isNullableText = (value: unknown) => value === null || typeof value === "string";

function checkList(errors: string[], label: string, value: unknown, allowed: readonly string[]) {
  if (value === null) return;
  if (!Array.isArray(value) || value.length === 0) {
    errors.push(`${label} must be null or a non-empty list`);
    return;
  }
  for (const item of value) {
    if (!allowed.includes(item)) errors.push(`${label} has unknown value "${item}"`);
  }
  if (new Set(value).size !== value.length) errors.push(`${label} has duplicate values`);
}

function validate(funds: unknown): string[] {
  const errors: string[] = [];
  if (!Array.isArray(funds) || funds.length === 0) return ["funds must be a non-empty list"];

  const slugs = new Set<string>();
  funds.forEach((raw: FundRecord, index) => {
    const at = raw?.slug ? `"${raw.slug}"` : `fund #${index + 1}`;
    const e: string[] = [];

    if (!isText(raw.slug) || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(raw.slug)) e.push("slug must be lowercase words joined by hyphens");
    else if (slugs.has(raw.slug)) e.push("slug is used twice");
    else slugs.add(raw.slug);

    if (!isText(raw.name)) e.push("name is required");
    if (!Array.isArray(raw.aliases) || !raw.aliases.every(isText)) e.push("aliases must be a list of names");
    if (raw.fund_type !== null && !FUND_TYPES.includes(raw.fund_type as never)) e.push(`unknown fund_type "${raw.fund_type}"`);
    if (raw.website !== null && !isUrl(raw.website)) e.push("website must be a URL or null");
    for (const field of ["description", "location", "investment_thesis"] as const) {
      if (!isNullableText(raw[field])) e.push(`${field} must be text or null`);
    }
    checkList(e, "sectors", raw.sectors, SECTORS);
    checkList(e, "stages", raw.stages, STAGES);
    checkList(e, "geography", raw.geography, GEOGRAPHIES);

    // Ticket size: every disclosed ticket needs a currency and its own source.
    const hasTicket = raw.ticket_min !== null || raw.ticket_max !== null;
    for (const field of ["ticket_min", "ticket_max"] as const) {
      const v = raw[field];
      if (v !== null && (typeof v !== "number" || !Number.isFinite(v) || v < 0)) e.push(`${field} must be a positive number or null`);
    }
    if (typeof raw.ticket_is_estimate !== "boolean") e.push("ticket_is_estimate must be true or false");
    if (hasTicket) {
      if (!CURRENCIES.includes(raw.ticket_currency as never)) e.push("ticket_currency must be INR or USD when a ticket is given");
      if (raw.ticket_min !== null && raw.ticket_max !== null && raw.ticket_min > raw.ticket_max) e.push("ticket_min is above ticket_max");
      if (!isUrl(raw.ticket_source_url)) e.push("a ticket size needs ticket_source_url");
      else if (!raw.sources?.some((s) => s.source_url === raw.ticket_source_url)) e.push("ticket_source_url must also appear in sources");
    } else if (raw.ticket_currency !== null || raw.ticket_source_url !== null) {
      e.push("ticket_currency and ticket_source_url must be null when no ticket is given");
    }

    if (!isUrl(raw.source_url)) e.push("source_url is required");
    if (raw.verified_at !== null && Number.isNaN(Date.parse(raw.verified_at))) e.push("verified_at must be a date or null");

    if (!Array.isArray(raw.portfolio)) e.push("portfolio must be a list");
    else {
      if (raw.portfolio.length > 30) e.push("portfolio has more than 30 companies");
      raw.portfolio.forEach((p) => {
        if (!isText(p?.name)) e.push("a portfolio company has no name");
        if (!isUrl(p?.source_url)) e.push(`portfolio company "${p?.name}" needs a source_url`);
        if (p?.url !== null && !isUrl(p?.url)) e.push(`portfolio company "${p?.name}" has an invalid url`);
        if (!isNullableText(p?.sector)) e.push(`portfolio company "${p?.name}" has an invalid sector`);
      });
    }

    if (!Array.isArray(raw.team_members)) e.push("team_members must be a list");
    else {
      const names = raw.team_members.map((t) => t?.name);
      if (new Set(names).size !== names.length) e.push("a team member is listed twice");
      raw.team_members.forEach((t) => {
        if (!isText(t?.name)) e.push("a team member has no name");
        if (!isNullableText(t?.designation)) e.push(`team member "${t?.name}" has an invalid designation`);
        if (!isUrl(t?.source_url)) e.push(`team member "${t?.name}" needs a source_url`);
      });
    }

    if (!Array.isArray(raw.sources) || raw.sources.length === 0) e.push("at least one source is required");
    else {
      const urls = raw.sources.map((s) => s?.source_url);
      if (new Set(urls).size !== urls.length) e.push("a source URL is listed twice");
      raw.sources.forEach((s) => {
        if (!isUrl(s?.source_url)) e.push("a source has no valid source_url");
        if (!SOURCE_TYPES.includes(s?.source_type)) e.push(`source "${s?.source_url}" has unknown source_type`);
        if (typeof s?.extracted_information !== "object" || s.extracted_information === null || Array.isArray(s.extracted_information)) {
          e.push(`source "${s?.source_url}" needs extracted_information as an object`);
        }
      });
    }

    // The rules say never guess or store emails in this phase.
    if (/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(JSON.stringify(raw))) e.push("contains an email address");

    errors.push(...e.map((message) => `${at}: ${message}`));
  });
  return errors;
}

async function main() {
  const validateOnly = process.argv.includes("--validate");
  const file = JSON.parse(readFileSync(DATA_FILE, "utf8")) as { funds: FundRecord[] };
  const funds = file.funds;

  const errors = validate(funds);
  if (errors.length > 0) {
    console.error(`${fileArg ? fileArg.slice("--file=".length) : "data/funds.json"} is not valid (${errors.length} problems):`);
    for (const error of errors) console.error(`  - ${error}`);
    process.exit(1);
  }
  console.log(`Validated data/funds.json: ${funds.length} funds, no problems.`);
  if (validateOnly) return;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secretKey) {
    console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY in .env.local");
    process.exit(1);
  }
  const supabase = createClient<Database>(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const countRows = async (table: "funds" | "team_members" | "sources") => {
    const { count, error } = await supabase.from(table).select("*", { count: "exact", head: true });
    if (error) throw new Error(`Could not count ${table}: ${error.message}`);
    return count ?? 0;
  };

  const before = {
    funds: await countRows("funds"),
    team_members: await countRows("team_members"),
    sources: await countRows("sources"),
  };

  // 1. Funds, upserted on slug
  const fundRows: Database["public"]["Tables"]["funds"]["Insert"][] = funds.map((f) => ({
    slug: f.slug,
    name: f.name,
    aliases: f.aliases,
    fund_type: f.fund_type,
    website: f.website,
    description: f.description,
    location: f.location,
    investment_thesis: f.investment_thesis,
    sectors: f.sectors,
    stages: f.stages,
    geography: f.geography,
    ticket_min: f.ticket_min,
    ticket_max: f.ticket_max,
    ticket_currency: f.ticket_currency,
    ticket_is_estimate: f.ticket_is_estimate,
    portfolio: f.portfolio,
    source_url: f.source_url,
    verified_at: f.verified_at,
  }));

  const { data: saved, error: fundError } = await supabase
    .from("funds")
    .upsert(fundRows, { onConflict: "slug" })
    .select("id, slug");
  if (fundError || !saved) throw new Error(`Saving funds failed: ${fundError?.message}`);
  const idBySlug = new Map(saved.map((row) => [row.slug, row.id]));

  // 2. Team members, upserted on (fund_id, name)
  const teamRows = funds.flatMap((f) =>
    f.team_members.map((t) => ({
      fund_id: idBySlug.get(f.slug)!,
      name: t.name,
      designation: t.designation,
      source_url: t.source_url,
    })),
  );
  const { error: teamError } = await supabase.from("team_members").upsert(teamRows, { onConflict: "fund_id,name" });
  if (teamError) throw new Error(`Saving team members failed: ${teamError.message}`);

  // 3. Sources, upserted on (fund_id, source_url). The ticket source is marked
  //    so every disclosed ticket size keeps its own source URL.
  const sourceRows = funds.flatMap((f) =>
    f.sources.map((s) => ({
      fund_id: idBySlug.get(f.slug)!,
      source_url: s.source_url,
      source_type: s.source_type,
      extracted_information:
        s.source_url === f.ticket_source_url ? { ...s.extracted_information, used_for_ticket: true } : s.extracted_information,
      last_checked_at: f.verified_at,
    })),
  );
  const { error: sourceError } = await supabase.from("sources").upsert(sourceRows, { onConflict: "fund_id,source_url" });
  if (sourceError) throw new Error(`Saving sources failed: ${sourceError.message}`);

  const after = {
    funds: await countRows("funds"),
    team_members: await countRows("team_members"),
    sources: await countRows("sources"),
  };

  console.log("\nRows in Supabase (before -> after):");
  for (const table of ["funds", "team_members", "sources"] as const) {
    console.log(`  ${table.padEnd(13)} ${String(before[table]).padStart(4)} -> ${String(after[table]).padStart(4)}`);
  }
  console.log(`\nIn data/funds.json: ${funds.length} funds, ${teamRows.length} team members, ${sourceRows.length} sources.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
