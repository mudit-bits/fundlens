/**
 * Discover page logic: URL state, filtering, search, sorting and paging.
 * Pure functions only, so they run on the server and in unit tests.
 *
 * Rules (docs/SPEC.md, Phase 4):
 * - Options within one filter are OR; different filters are AND.
 * - A fund with no value for a filtered field does not match that filter,
 *   but the page reports how many funds were left out for that reason.
 * - Funds without a disclosed ticket are kept and labelled "Not disclosed",
 *   unless the user turns on "Hide not disclosed".
 * - INR and USD are compared only after converting with INR_PER_USD.
 */
import { convert } from "./currency.ts";
import {
  CURRENCIES,
  FUND_TYPES,
  GEOGRAPHIES,
  SECTORS,
  STAGES,
  type Currency,
  type FundType,
  type Geography,
  type Sector,
  type Stage,
} from "./taxonomy.ts";

export const PAGE_SIZE = 25;

/** The columns the Discover page reads from the funds table. */
export type FundSummary = {
  slug: string;
  name: string;
  aliases: string[];
  fund_type: string | null;
  website: string | null;
  description: string | null;
  location: string | null;
  sectors: string[] | null;
  stages: string[] | null;
  geography: string[] | null;
  ticket_min: number | null;
  ticket_max: number | null;
  ticket_currency: string | null;
  ticket_is_estimate: boolean;
  portfolio_names: string[];
};

export type SortOrder = "relevance" | "name";

export type DiscoverState = {
  q: string;
  sector: Sector[];
  stage: Stage[];
  geo: Geography[];
  type: FundType[];
  /** Ticket bounds in whole units of `cur` (e.g. rupees, dollars). */
  tmin: number | null;
  tmax: number | null;
  cur: Currency;
  /** true = hide funds whose ticket size is not disclosed. */
  disclosed: boolean;
  /** null = default: relevance when a search or filter is active, else name. */
  sort: SortOrder | null;
  page: number;
};

export const EMPTY_STATE: DiscoverState = {
  q: "",
  sector: [],
  stage: [],
  geo: [],
  type: [],
  tmin: null,
  tmax: null,
  cur: "INR",
  disclosed: false,
  sort: null,
  page: 1,
};

export type RawSearchParams = { [key: string]: string | string[] | undefined };

// ---------------------------------------------------------------------------
// URL <-> state
// ---------------------------------------------------------------------------

function first(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
}

function list<T extends string>(value: string | string[] | undefined, allowed: readonly T[]): T[] {
  const parts = (Array.isArray(value) ? value : [value ?? ""]).flatMap((v) => v.split(","));
  const picked = new Set<T>();
  for (const part of parts) {
    const v = part.trim().toLowerCase();
    if ((allowed as readonly string[]).includes(v)) picked.add(v as T);
  }
  // Keep the taxonomy order so equal filters give equal URLs.
  return allowed.filter((v) => picked.has(v));
}

function amount(value: string | string[] | undefined): number | null {
  const text = first(value);
  if (text === "") return null;
  const n = Number(text);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export function parseSearchParams(params: RawSearchParams): DiscoverState {
  const cur = first(params.cur).toUpperCase();
  const sort = first(params.sort);
  const page = Number.parseInt(first(params.page), 10);
  let tmin = amount(params.tmin);
  let tmax = amount(params.tmax);
  if (tmin !== null && tmax !== null && tmin > tmax) [tmin, tmax] = [tmax, tmin];

  return {
    q: first(params.q).slice(0, 100),
    sector: list(params.sector, SECTORS),
    stage: list(params.stage, STAGES),
    geo: list(params.geo, GEOGRAPHIES),
    type: list(params.type, FUND_TYPES),
    tmin,
    tmax,
    cur: (CURRENCIES as readonly string[]).includes(cur) ? (cur as Currency) : "INR",
    disclosed: first(params.disclosed) === "1",
    sort: sort === "name" || sort === "relevance" ? sort : null,
    page: Number.isInteger(page) && page > 1 ? page : 1,
  };
}

/** The query string for a state, leaving out defaults. Starts with "?" or is "". */
export function toQueryString(state: DiscoverState): string {
  const p = new URLSearchParams();
  if (state.q) p.set("q", state.q);
  if (state.sector.length) p.set("sector", state.sector.join(","));
  if (state.stage.length) p.set("stage", state.stage.join(","));
  if (state.geo.length) p.set("geo", state.geo.join(","));
  if (state.type.length) p.set("type", state.type.join(","));
  if (state.tmin !== null) p.set("tmin", String(state.tmin));
  if (state.tmax !== null) p.set("tmax", String(state.tmax));
  if (state.tmin !== null || state.tmax !== null) p.set("cur", state.cur);
  if (state.disclosed) p.set("disclosed", "1");
  if (state.sort) p.set("sort", state.sort);
  if (state.page > 1) p.set("page", String(state.page));
  const text = p.toString().replaceAll("%2C", ",");
  return text ? `?${text}` : "";
}

export function hasTicketFilter(state: DiscoverState): boolean {
  return state.tmin !== null || state.tmax !== null;
}

/** Number of active filters, not counting search or sort. */
export function activeFilterCount(state: DiscoverState): number {
  return (
    state.sector.length +
    state.stage.length +
    state.geo.length +
    state.type.length +
    (hasTicketFilter(state) ? 1 : 0) +
    (state.disclosed ? 1 : 0)
  );
}

export function effectiveSort(state: DiscoverState): SortOrder {
  if (state.sort) return state.sort;
  return state.q || activeFilterCount(state) > 0 ? "relevance" : "name";
}

// ---------------------------------------------------------------------------
// Matching
// ---------------------------------------------------------------------------

export function isTicketDisclosed(fund: FundSummary): boolean {
  return (fund.ticket_min !== null || fund.ticket_max !== null) && isCurrency(fund.ticket_currency);
}

function isCurrency(value: string | null): value is Currency {
  return value !== null && (CURRENCIES as readonly string[]).includes(value);
}

/** The fund's ticket range converted into `to`, or null if not disclosed. */
export function ticketIn(fund: FundSummary, to: Currency): { min: number; max: number } | null {
  if (!isTicketDisclosed(fund)) return null;
  const from = fund.ticket_currency as Currency;
  const min = fund.ticket_min ?? fund.ticket_max!;
  const max = fund.ticket_max ?? fund.ticket_min!;
  return { min: convert(min, from, to), max: convert(max, from, to) };
}

export type SearchMatch =
  | { kind: "name"; score: 4 | 3 }
  | { kind: "alias"; value: string; score: 2 }
  | { kind: "portfolio"; value: string; score: 1 };

/** Where the search text matched, case-insensitive and partial. Name beats former name beats portfolio. */
export function searchMatch(fund: FundSummary, query: string): SearchMatch | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  const name = fund.name.toLowerCase();
  if (name.startsWith(q)) return { kind: "name", score: 4 };
  if (name.includes(q)) return { kind: "name", score: 3 };
  const alias = fund.aliases.find((a) => a.toLowerCase().includes(q));
  if (alias) return { kind: "alias", value: alias, score: 2 };
  const company = fund.portfolio_names.find((p) => p.toLowerCase().includes(q));
  if (company) return { kind: "portfolio", value: company, score: 1 };
  return null;
}

/** 0 = no match; higher = stronger. */
export function searchScore(fund: FundSummary, query: string): number {
  return searchMatch(fund, query)?.score ?? 0;
}

type FieldResult = "match" | "no-match" | "missing";

function overlap(values: string[] | null, wanted: readonly string[]): FieldResult {
  if (wanted.length === 0) return "match";
  if (values === null || values.length === 0) return "missing";
  return values.some((v) => wanted.includes(v)) ? "match" : "no-match";
}

function fieldResults(fund: FundSummary, state: DiscoverState): FieldResult[] {
  const results: FieldResult[] = [
    state.q && searchScore(fund, state.q) === 0 ? "no-match" : "match",
    overlap(fund.sectors, state.sector),
    overlap(fund.stages, state.stage),
    overlap(fund.geography, state.geo),
    overlap(fund.fund_type ? [fund.fund_type] : null, state.type),
  ];

  const ticket = ticketIn(fund, state.cur);
  if (ticket === null) {
    // Not disclosed: kept (and labelled) unless the user hides them.
    results.push(state.disclosed ? "no-match" : "match");
  } else if (hasTicketFilter(state)) {
    const aboveMin = state.tmin === null || ticket.max >= state.tmin;
    const belowMax = state.tmax === null || ticket.min <= state.tmax;
    results.push(aboveMin && belowMax ? "match" : "no-match");
  }
  return results;
}

function relevance(fund: FundSummary, state: DiscoverState): number {
  const hits = (values: string[] | null, wanted: readonly string[]) =>
    values ? values.filter((v) => wanted.includes(v)).length : 0;
  return (
    searchScore(fund, state.q) * 10 +
    hits(fund.sectors, state.sector) +
    hits(fund.stages, state.stage) +
    hits(fund.geography, state.geo) +
    hits(fund.fund_type ? [fund.fund_type] : null, state.type) +
    (hasTicketFilter(state) && isTicketDisclosed(fund) ? 1 : 0)
  );
}

export type DiscoverResult = {
  /** Funds on the requested page, in order. */
  funds: FundSummary[];
  /** Matching funds across all pages. */
  total: number;
  /** Funds in the database. */
  allCount: number;
  /** Funds left out only because a filtered field has no data. */
  missingDataCount: number;
  page: number;
  pageCount: number;
  sort: SortOrder;
};

const byName = (a: FundSummary, b: FundSummary) =>
  a.name.localeCompare(b.name, "en", { sensitivity: "base" });

export function discover(all: FundSummary[], state: DiscoverState): DiscoverResult {
  const matches: FundSummary[] = [];
  let missingDataCount = 0;

  for (const fund of all) {
    const results = fieldResults(fund, state);
    if (results.every((r) => r === "match")) matches.push(fund);
    else if (!results.includes("no-match")) missingDataCount += 1;
  }

  const sort = effectiveSort(state);
  if (sort === "relevance") {
    const score = new Map(matches.map((f) => [f.slug, relevance(f, state)]));
    matches.sort((a, b) => score.get(b.slug)! - score.get(a.slug)! || byName(a, b));
  } else {
    matches.sort(byName);
  }

  const pageCount = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const page = Math.min(state.page, pageCount);
  return {
    funds: matches.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    total: matches.length,
    allCount: all.length,
    missingDataCount,
    page,
    pageCount,
    sort,
  };
}
