import { describe, expect, it } from "vitest";
import { convert, formatAmount, formatRange, INR_PER_USD } from "../../lib/currency.ts";
import {
  discover,
  EMPTY_STATE,
  PAGE_SIZE,
  parseSearchParams,
  searchMatch,
  toQueryString,
  type DiscoverState,
  type FundSummary,
} from "../../lib/discover.ts";

// Made-up test funds (not investor data).
function fund(overrides: Partial<FundSummary> & { slug: string; name: string }): FundSummary {
  return {
    aliases: [],
    fund_type: "vc",
    website: null,
    description: null,
    location: null,
    sectors: ["saas"],
    stages: ["seed"],
    geography: ["india"],
    ticket_min: null,
    ticket_max: null,
    ticket_currency: null,
    ticket_is_estimate: false,
    portfolio_names: [],
    ...overrides,
  };
}

const ALPHA = fund({ slug: "alpha", name: "Alpha Ventures", sectors: ["fintech", "saas"], stages: ["seed", "series-a"], ticket_min: 1_000_000, ticket_max: 3_000_000, ticket_currency: "USD", portfolio_names: ["Zeta Pay"] });
const BETA = fund({ slug: "beta", name: "Beta Capital", aliases: ["Old Beta Partners"], sectors: ["healthtech"], stages: ["series-a"], ticket_min: 400_000_000, ticket_max: 800_000_000, ticket_currency: "INR" });
const GAMMA = fund({ slug: "gamma", name: "Gamma Fund", fund_type: "micro-vc", sectors: ["fintech"], stages: ["pre-seed", "seed"], geography: ["india", "us"] });
const DELTA = fund({ slug: "delta", name: "Delta Partners", sectors: null, stages: null, geography: null, fund_type: null });
const ALL = [GAMMA, DELTA, BETA, ALPHA];

const state = (patch: Partial<DiscoverState>): DiscoverState => ({ ...EMPTY_STATE, ...patch });
const slugs = (s: DiscoverState, funds = ALL) => discover(funds, s).funds.map((f) => f.slug);

describe("URL state", () => {
  it("parses valid values and drops invalid ones", () => {
    const s = parseSearchParams({ q: "  zeta ", sector: "saas,FINTECH,space", stage: ["seed", "nope"], cur: "usd", tmin: "100", tmax: "-5", sort: "name", page: "2", disclosed: "1" });
    expect(s).toMatchObject({ q: "zeta", sector: ["fintech", "saas"], stage: ["seed"], cur: "USD", tmin: 100, tmax: null, sort: "name", page: 2, disclosed: true });
  });

  it("uses defaults for an empty or garbage URL", () => {
    expect(parseSearchParams({})).toEqual(EMPTY_STATE);
    expect(parseSearchParams({ page: "abc", cur: "EUR", sort: "random", tmin: "x" })).toEqual(EMPTY_STATE);
  });

  it("swaps a reversed ticket range", () => {
    expect(parseSearchParams({ tmin: "10", tmax: "5" })).toMatchObject({ tmin: 5, tmax: 10 });
  });

  it("round-trips through the query string and omits defaults", () => {
    const s = state({ q: "zeta pay", sector: ["fintech", "saas"], tmin: 1_000_000, cur: "USD", page: 3 });
    const qs = toQueryString(s);
    expect(qs).toBe("?q=zeta+pay&sector=fintech,saas&tmin=1000000&cur=USD&page=3");
    expect(parseSearchParams(Object.fromEntries(new URLSearchParams(qs)))).toEqual(s);
    expect(toQueryString(EMPTY_STATE)).toBe("");
  });
});

describe("search", () => {
  it("matches name, former name and portfolio company, case-insensitively and partially", () => {
    expect(slugs(state({ q: "ALPHA" }))).toEqual(["alpha"]);
    expect(slugs(state({ q: "old beta" }))).toEqual(["beta"]);
    expect(slugs(state({ q: "zeta" }))).toEqual(["alpha"]);
    expect(searchMatch(ALPHA, "zeta")).toEqual({ kind: "portfolio", value: "Zeta Pay", score: 1 });
    expect(searchMatch(BETA, "old")).toEqual({ kind: "alias", value: "Old Beta Partners", score: 2 });
  });

  it("returns nothing for an unknown term", () => {
    expect(slugs(state({ q: "zzzz" }))).toEqual([]);
  });
});

describe("filters", () => {
  it("ORs values inside one filter", () => {
    expect(slugs(state({ sector: ["fintech", "healthtech"], sort: "name" }))).toEqual(["alpha", "beta", "gamma"]);
  });

  it("ANDs different filters", () => {
    expect(slugs(state({ sector: ["fintech"], stage: ["series-a"] }))).toEqual(["alpha"]);
    expect(slugs(state({ sector: ["fintech"], geo: ["us"], type: ["micro-vc"] }))).toEqual(["gamma"]);
    expect(slugs(state({ sector: ["healthtech"], stage: ["seed"] }))).toEqual([]);
  });

  it("combines search with filters", () => {
    expect(slugs(state({ q: "a", sector: ["fintech"], stage: ["pre-seed"] }))).toEqual(["gamma"]);
  });

  it("counts funds left out only because a filtered field is empty", () => {
    const r = discover(ALL, state({ sector: ["fintech"] }));
    expect(r.missingDataCount).toBe(1); // Delta has no sectors
    expect(discover(ALL, state({ sector: ["fintech"], q: "zzzz" })).missingDataCount).toBe(0);
  });
});

describe("ticket size", () => {
  it("keeps undisclosed funds by default and can hide them", () => {
    expect(slugs(state({ sort: "name" }))).toEqual(["alpha", "beta", "delta", "gamma"]);
    expect(slugs(state({ disclosed: true, sort: "name" }))).toEqual(["alpha", "beta"]);
  });

  it("matches overlapping ranges after converting currency", () => {
    // Beta: ₹40–80 Cr ≈ $4.3–8.7M. Alpha: $1–3M.
    expect(slugs(state({ tmin: 5_000_000, cur: "USD", disclosed: true }))).toEqual(["beta"]);
    expect(slugs(state({ tmax: 2_000_000, cur: "USD", disclosed: true }))).toEqual(["alpha"]);
    // ₹10–20 Cr ≈ $1.1–2.2M overlaps Alpha only.
    expect(slugs(state({ tmin: 100_000_000, tmax: 200_000_000, cur: "INR", disclosed: true }))).toEqual(["alpha"]);
  });

  it("still lists undisclosed funds under a ticket filter unless hidden", () => {
    expect(slugs(state({ tmin: 5_000_000, cur: "USD", sort: "name" }))).toEqual(["beta", "delta", "gamma"]);
  });

  it("converts and formats amounts", () => {
    expect(convert(1_000_000, "USD", "INR")).toBe(1_000_000 * INR_PER_USD);
    expect(convert(INR_PER_USD * 2, "INR", "USD")).toBeCloseTo(2);
    expect(formatAmount(400_000_000, "INR")).toBe("₹40 Cr");
    expect(formatAmount(500_000, "USD")).toBe("$500K");
    expect(formatRange(1_000_000, 25_000_000, "USD")).toBe("$1M – $25M");
    expect(formatRange(1_000_000, 1_000_000, "USD")).toBe("$1M");
  });
});

describe("sorting and paging", () => {
  it("sorts by name when nothing is selected, by relevance otherwise", () => {
    expect(discover(ALL, EMPTY_STATE).sort).toBe("name");
    expect(slugs(EMPTY_STATE)).toEqual(["alpha", "beta", "delta", "gamma"]);
    // Alpha matches two selected sectors, Gamma one.
    expect(slugs(state({ sector: ["fintech", "saas"] }))).toEqual(["alpha", "gamma"]);
    expect(slugs(state({ sector: ["fintech", "saas"], sort: "name" }))).toEqual(["alpha", "gamma"]);
    expect(slugs(state({ stage: ["seed", "pre-seed"] }))).toEqual(["gamma", "alpha"]);
    expect(slugs(state({ stage: ["seed", "pre-seed"], sort: "name" }))).toEqual(["alpha", "gamma"]);
  });

  it("ranks a name match above a portfolio match", () => {
    const zetaFund = fund({ slug: "zeta", name: "Zeta Capital" });
    expect(slugs(state({ q: "zeta" }), [ALPHA, zetaFund])).toEqual(["zeta", "alpha"]);
  });

  it("pages results and clamps out-of-range pages", () => {
    const many = Array.from({ length: PAGE_SIZE + 5 }, (_, i) => fund({ slug: `f${i}`, name: `Fund ${String(i).padStart(2, "0")}` }));
    const p2 = discover(many, state({ page: 2 }));
    expect(p2).toMatchObject({ total: PAGE_SIZE + 5, page: 2, pageCount: 2 });
    expect(p2.funds).toHaveLength(5);
    expect(discover(many, state({ page: 99 })).page).toBe(2);
  });
});
