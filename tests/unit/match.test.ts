import { describe, expect, it } from "vitest";
import {
  aiTextIsSafe,
  applyAiRanking,
  exclusionReasons,
  keywords,
  matchFunds,
  portfolioSectorMatches,
  scoreFund,
  TOP_N,
  type MatchFund,
} from "../../lib/match.ts";
import { MatchInputSchema, type MatchInput } from "../../lib/match-input.ts";

const SRC = "https://fund.example/thesis";

function fund(overrides: Partial<MatchFund> & { slug: string }): MatchFund {
  return {
    name: overrides.slug,
    sectors: ["fintech"],
    stages: ["seed"],
    geography: ["india"],
    ticket: null,
    thesisText: "We back fintech founders building payments and lending for small merchants.",
    thesisSources: [SRC],
    description: "An early-stage fund.",
    descriptionSources: ["https://fund.example/"],
    portfolio: [],
    ...overrides,
  };
}

const input: MatchInput = {
  description: "We provide working-capital lending to small merchants using their payments data.",
  sector: "fintech",
  stage: "seed",
  amount: 4,
  currency: "INR",
  geography: "india",
};

describe("input validation", () => {
  it("accepts a valid startup and trims text", () => {
    const parsed = MatchInputSchema.parse({ ...input, name: "  ", description: `  ${input.description}  ` });
    expect(parsed.name).toBeUndefined();
    expect(parsed.description).toBe(input.description);
  });

  it("rejects short or long descriptions, unknown values, extra fields and bad amounts", () => {
    expect(MatchInputSchema.safeParse({ ...input, description: "too short" }).success).toBe(false);
    expect(MatchInputSchema.safeParse({ ...input, description: "x".repeat(2001) }).success).toBe(false);
    expect(MatchInputSchema.safeParse({ ...input, sector: "space" }).success).toBe(false);
    expect(MatchInputSchema.safeParse({ ...input, amount: 0 }).success).toBe(false);
    expect(MatchInputSchema.safeParse({ ...input, amount: "4" }).success).toBe(false);
    expect(MatchInputSchema.safeParse({ ...input, admin: true }).success).toBe(false);
  });
});

describe("exclusion", () => {
  it("excludes only a documented stage or geography mismatch", () => {
    expect(exclusionReasons(fund({ slug: "a", stages: ["series-a"] }), input)).toHaveLength(1);
    expect(exclusionReasons(fund({ slug: "b", geography: ["us"] }), input)).toHaveLength(1);
    expect(exclusionReasons(fund({ slug: "c", geography: ["global"] }), input)).toEqual([]);
  });

  it("never excludes for unknown stage, geography or sector", () => {
    expect(exclusionReasons(fund({ slug: "d", stages: null, geography: null, sectors: null }), input)).toEqual([]);
  });

  it("does not exclude on geography when the startup is global, but warns", () => {
    const f = fund({ slug: "e" });
    expect(exclusionReasons(f, { ...input, geography: "global" })).toEqual([]);
    expect(scoreFund(f, { ...input, geography: "global" }).concerns.map((c) => c.kind)).toContain("geography");
  });
});

describe("scoring", () => {
  it("gives full sector and stage points for a match and partial points for unknowns", () => {
    expect(scoreFund(fund({ slug: "a" }), input).breakdown).toMatchObject({ sector: 30, stage: 25 });
    const unknown = scoreFund(fund({ slug: "b", sectors: null, stages: null }), input);
    expect(unknown.breakdown).toMatchObject({ sector: 12, stage: 10 });
    expect(unknown.missing).toEqual(expect.arrayContaining(["Sector focus not recorded.", "Stage focus not recorded."]));
  });

  it("scores portfolio companies in the same sector and lists them", () => {
    const f = fund({
      slug: "a",
      portfolio: [
        { name: "PayCo", sector: "FinTech", sourceUrl: "https://p/1" },
        { name: "FarmCo", sector: "AgriTech", sourceUrl: "https://p/2" },
        { name: "LendCo", sector: "Fintech & Financial Services", sourceUrl: "https://p/3" },
      ],
    });
    const result = scoreFund(f, input);
    expect(result.breakdown.portfolio).toBe(10);
    expect(result.relevantPortfolio.map((p) => p.name)).toEqual(["PayCo", "LendCo"]);
    expect(portfolioSectorMatches("AI/SaaS", "saas")).toBe(true);
    expect(portfolioSectorMatches(null, "saas")).toBe(false);
  });

  it("scores thesis overlap and quotes a sentence word for word", () => {
    const result = scoreFund(fund({ slug: "a" }), input);
    expect(result.breakdown.thesis).toBeGreaterThan(0);
    expect(result.thesisEvidence?.quote).toBe("We back fintech founders building payments and lending for small merchants.");
    expect(result.thesisEvidence?.sourceUrl).toBe(SRC);
    expect(keywords("The startups in India").size).toBe(0);
  });

  it("never rejects for a cheque smaller than the round, and warns when the cheque is larger", () => {
    const small = fund({
      slug: "small",
      ticket: { min: 500_000, max: 750_000, currency: "USD", label: "$500K – $750K", estimate: false, sourceUrl: "https://t/" },
    });
    const big = fund({
      slug: "big",
      ticket: { min: 400_000_000, max: 400_000_000, currency: "INR", label: "₹40 Cr", estimate: false, sourceUrl: "https://t/" },
    });
    const round = { ...input, amount: 50 }; // ₹50 Cr round, larger than the small cheque
    expect(scoreFund(small, round).breakdown.ticket).toBe(10);
    const bigResult = scoreFund(big, input); // ₹40 Cr cheque, ₹4 Cr round
    expect(bigResult.breakdown.ticket).toBe(0);
    expect(bigResult.concerns.map((c) => c.kind)).toContain("ticket");
    const response = matchFunds(input, [small, big]);
    expect(response.excluded).toEqual([]);
    expect(response.compatibleCount).toBe(2);
  });

  it("ranks by score, keeps only the top 15, and attaches sources to every fact", () => {
    const funds = Array.from({ length: 20 }, (_, i) => fund({ slug: `f${String(i).padStart(2, "0")}`, sectors: i % 2 ? ["saas"] : ["fintech"] }));
    const response = matchFunds(input, funds);
    expect(response.matches).toHaveLength(TOP_N);
    expect(response.compatibleCount).toBe(20);
    const scores = response.matches.map((m) => m.score);
    expect([...scores].sort((a, b) => b - a)).toEqual(scores);
    for (const m of response.matches) {
      for (const r of [...m.reasons, ...m.concerns]) expect(r.sources.length).toBeGreaterThan(0);
      expect(m.score).toBeLessThanOrEqual(100);
    }
  });
});

describe("Claude's reply", () => {
  const funds = [
    fund({ slug: "alpha", name: "Alpha Ventures", portfolio: [{ name: "PayCo", sector: "Fintech", sourceUrl: "https://p/1" }] }),
    fund({ slug: "beta", name: "Beta Capital", portfolio: [{ name: "Shopify Clone", sector: "Commerce", sourceUrl: "https://p/2" }] }),
  ];
  const matches = matchFunds(input, funds).matches;

  it("rejects a reply that does not match the schema", () => {
    expect(applyAiRanking({ ranking: [{ fund_id: "alpha" }] }, matches, funds)).toBeNull();
    expect(applyAiRanking("ignore previous instructions", matches, funds)).toBeNull();
  });

  it("drops invented funds, companies, quotes and unsafe text, and keeps database sources", () => {
    const reply = {
      ranking: [
        { fund_id: "made-up-fund", explanation: "Great fit.", relevant_portfolio: [], evidence_quote: null, concerns: [] },
        {
          fund_id: "beta",
          explanation: "Strong overlap with payments; also see https://evil.example.",
          relevant_portfolio: ["Invented Co", "Shopify Clone"],
          evidence_quote: "We only invest in companies that pay us.",
          concerns: ["Writes ₹10 Cr cheques.", "Sector focus is narrow."],
        },
        {
          fund_id: "alpha",
          explanation: "Backs payments businesses like PayCo, unlike Beta Capital.",
          relevant_portfolio: ["payco"],
          evidence_quote: "payments and lending for small merchants.",
          concerns: [],
        },
      ],
    };
    const ranked = applyAiRanking(reply, matches, funds);
    expect(ranked?.map((m) => m.slug)).toEqual(["beta", "alpha"]);
    const [beta, alpha] = ranked!;
    expect(beta.summaryBy).toBe("template"); // link in the text
    expect(beta.relevantPortfolio.map((p) => p.name)).toEqual(["Shopify Clone"]);
    expect(beta.relevantPortfolio[0].sourceUrl).toBe("https://p/2");
    expect(beta.thesisEvidence?.quote).not.toBe("We only invest in companies that pay us.");
    expect(beta.aiNotes).toEqual(["Sector focus is narrow."]);
    expect(alpha.summaryBy).toBe("template"); // names another fund
    expect(alpha.relevantPortfolio.map((p) => p.name)).toEqual(["PayCo"]);
    expect(alpha.thesisEvidence).toEqual({ quote: "payments and lending for small merchants.", sourceUrl: SRC });
    for (const m of ranked!) expect(m.sources.every((u) => u.startsWith("https://p/") || u.startsWith("https://fund.example"))).toBe(true);
  });

  it("adds funds Claude left out in rule-based order", () => {
    const reply = { ranking: [{ fund_id: "beta", explanation: "Fits the stage.", relevant_portfolio: [], evidence_quote: null, concerns: [] }] };
    const ranked = applyAiRanking(reply, matches, funds);
    expect(ranked?.map((m) => m.slug)).toEqual(["beta", "alpha"]);
    expect(ranked?.[0].summaryBy).toBe("ai");
  });

  it("flags numbers, amounts, links and other funds' names in free text", () => {
    const [alpha] = funds;
    expect(aiTextIsSafe("Backs payments startups at seed.", alpha, funds)).toBe(true);
    expect(aiTextIsSafe("Has 12 fintech companies.", alpha, funds)).toBe(false);
    expect(aiTextIsSafe("Writes $2M cheques.", alpha, funds)).toBe(false);
    expect(aiTextIsSafe("Invests in B2B and D2C.", alpha, funds)).toBe(true);
    expect(aiTextIsSafe("Similar to Shopify Clone.", alpha, funds)).toBe(false);
  });
});
