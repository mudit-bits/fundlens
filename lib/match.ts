/**
 * Investor matching (docs/SPEC.md, Phase 7). Pure functions only.
 *
 * Rules:
 * - A fund is excluded only when its documented stage or geography clearly
 *   rules the startup out. Unknown is never a reason to exclude.
 * - A ticket is one fund's cheque, not the whole round: ticket size never
 *   excludes a fund.
 * - Every fact shown comes from the database and carries its source URLs.
 * - Claude's reply (when used) only reorders funds and adds wording; anything
 *   it names that is not in the database is dropped (applyAiRanking).
 */
import { z } from "zod";
import { convert, formatAmount, INPUT_UNIT } from "./currency.ts";
import type { MatchInput } from "./match-input.ts";
import { buildProfile, type FundProfileRow } from "./profile.ts";
import {
  CURRENCIES,
  GEOGRAPHIES,
  GEOGRAPHY_LABELS,
  SECTORS,
  SECTOR_LABELS,
  STAGES,
  STAGE_LABELS,
  type Currency,
  type Geography,
  type Sector,
  type Stage,
} from "./taxonomy.ts";

export const TOP_N = 15;
export const WEIGHTS = { sector: 30, stage: 25, portfolio: 20, thesis: 15, ticket: 10 } as const;
const UNKNOWN_POINTS = { sector: 12, stage: 10, ticket: 4 } as const;
const PORTFOLIO_POINTS_EACH = 5;
const THESIS_POINTS_EACH = 3;
const RELEVANT_PORTFOLIO_MAX = 5;

// ---------------------------------------------------------------------------
// Fund data used for matching
// ---------------------------------------------------------------------------

export type MatchFund = {
  slug: string;
  name: string;
  /** null = not recorded (unknown), never "invests in nothing". */
  sectors: Sector[] | null;
  stages: Stage[] | null;
  geography: Geography[] | null;
  /** Only when disclosed and sourced. */
  ticket: { min: number | null; max: number | null; currency: Currency; label: string; estimate: boolean; sourceUrl: string } | null;
  thesisText: string | null;
  /** Sources for the thesis, sectors, stages and geography. */
  thesisSources: string[];
  description: string | null;
  descriptionSources: string[];
  portfolio: { name: string; sector: string | null; sourceUrl: string }[];
};

function known<T extends string>(values: string[] | null, allowed: readonly T[]): T[] | null {
  const kept = (values ?? []).filter((v): v is T => (allowed as readonly string[]).includes(v));
  return kept.length > 0 ? kept : null;
}

export function toMatchFund(row: FundProfileRow): MatchFund {
  const profile = buildProfile(row);
  const ticket = profile.thesis?.ticket ?? null;
  const currency = (CURRENCIES as readonly string[]).includes(row.ticket_currency ?? "") ? (row.ticket_currency as Currency) : null;
  return {
    slug: row.slug,
    name: row.name,
    sectors: known(row.sectors, SECTORS),
    stages: known(row.stages, STAGES),
    geography: known(row.geography, GEOGRAPHIES),
    ticket:
      ticket && currency
        ? { min: row.ticket_min, max: row.ticket_max, currency, label: ticket.label, estimate: ticket.estimate, sourceUrl: ticket.sourceUrl }
        : null,
    thesisText: profile.thesis?.text ?? null,
    thesisSources: profile.thesis?.sources ?? [row.source_url],
    description: profile.overview.description,
    descriptionSources: profile.overview.sources,
    portfolio: profile.portfolio?.companies.map(({ name, sector, sourceUrl }) => ({ name, sector, sourceUrl })) ?? [],
  };
}

// ---------------------------------------------------------------------------
// Results
// ---------------------------------------------------------------------------

export type ReasonKind = "sector" | "stage" | "geography" | "portfolio" | "thesis" | "ticket";
export type Reason = { kind: ReasonKind; text: string; sources: string[] };

export type MatchResult = {
  slug: string;
  name: string;
  /** 0–100, from code. An approximate ranking, not a probability. */
  score: number;
  breakdown: Record<keyof typeof WEIGHTS, number>;
  summary: string;
  summaryBy: "template" | "ai";
  reasons: Reason[];
  relevantPortfolio: { name: string; sector: string | null; sourceUrl: string }[];
  thesisEvidence: { quote: string; sourceUrl: string } | null;
  /** Incompatibilities and warnings worked out in code from the database. */
  concerns: Reason[];
  /** Claude's own notes; shown labelled as such. */
  aiNotes: string[];
  missing: string[];
  sources: string[];
};

export type ExcludedFund = { slug: string; name: string; reasons: string[]; sources: string[] };

export type MatchResponse = {
  mode: "ai" | "rules";
  /** Why AI ranking was not used, when it was enabled but failed. */
  aiNote: string | null;
  compatibleCount: number;
  totalFunds: number;
  matches: MatchResult[];
  excluded: ExcludedFund[];
};

// ---------------------------------------------------------------------------
// Text helpers
// ---------------------------------------------------------------------------

const STOPWORDS = new Set(
  (
    "a an and are as at be been but by can for from has have in into is it its of on or our that the their them they this to was we were " +
    "which who will with without you your yours over under more most very also than then there these those such each other any all only " +
    "about across after before both between during through while where when what how why not no yes per via using use used make makes made " +
    "help helps helping build builds building built provide provides providing offer offers enable enables new best first one two three " +
    "company companies startup startups founder founders business businesses team teams product products platform platforms solution solutions " +
    "service services market markets customer customers user users people technology technologies tech invest invests investing investment " +
    "investments investor investors fund funds funding capital venture ventures stage stages early growth round rounds seed series india indian " +
    "global world based focus focused focuses sector sectors portfolio back backs backing partner partners partnering"
  ).split(" "),
);

function stem(word: string): string {
  if (word.length > 4 && word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

/** Meaningful words of a text, lowercased and lightly stemmed. */
export function keywords(text: string): Set<string> {
  const words = text.toLowerCase().normalize("NFKD").match(/[a-z0-9]+/g) ?? [];
  return new Set(
    words
      .filter((w) => (w.length >= 3 || w === "ai") && !/^\d+$/.test(w) && !STOPWORDS.has(w))
      .map(stem)
      .filter((w) => !STOPWORDS.has(w)),
  );
}

function sentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 20);
}

function unique<T>(values: T[]): T[] {
  return [...new Set(values)];
}

/** Collapse whitespace, for word-for-word comparisons. */
export function squash(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** Portfolio sectors are free text ("AI/SaaS", "FinTech, AgriTech"); this maps them to our list. */
const PORTFOLIO_SECTOR_PATTERNS: Record<Sector, RegExp> = {
  fintech: /fin\s?tech|financial services/i,
  saas: /saas|software/i,
  enterprise: /enterprise|smb|b2b services/i,
  consumer: /consumer/i,
  d2c: /brands|d2c/i,
  healthtech: /health|life sciences/i,
  edtech: /ed\s?tech/i,
  agritech: /agri/i,
  climate: /climate|sustainab/i,
  deeptech: /deep\s?tech|frontier|robotics|quantum|spacetech/i,
  ai: /\bai\b|artificial intelligence|\bml\b/i,
  mobility: /mobility/i,
  logistics: /logistics|supply chain/i,
  gaming: /gaming/i,
  media: /media/i,
  "b2b-commerce": /b2b commerce|b2b manufacturing|marketplaces/i,
  proptech: /prop\s?tech|real estate/i,
  web3: /web3|crypto|blockchain/i,
};

export function portfolioSectorMatches(sectorText: string | null, sector: Sector): boolean {
  return sectorText !== null && PORTFOLIO_SECTOR_PATTERNS[sector].test(sectorText);
}

function list(labels: string[]): string {
  return labels.length <= 1 ? (labels[0] ?? "") : `${labels.slice(0, -1).join(", ")} and ${labels.at(-1)}`;
}

// ---------------------------------------------------------------------------
// Matching
// ---------------------------------------------------------------------------

/** Why a fund is clearly incompatible, or [] if it is not. */
export function exclusionReasons(fund: MatchFund, input: MatchInput): string[] {
  const reasons: string[] = [];
  if (fund.stages && !fund.stages.includes(input.stage)) {
    reasons.push(
      `Invests only at ${list(fund.stages.map((s) => STAGE_LABELS[s]))}; you are raising ${STAGE_LABELS[input.stage]}.`,
    );
  }
  if (
    fund.geography &&
    input.geography !== "global" &&
    !fund.geography.includes(input.geography) &&
    !fund.geography.includes("global")
  ) {
    reasons.push(
      `Invests only in ${list(fund.geography.map((g) => GEOGRAPHY_LABELS[g]))}; you selected ${GEOGRAPHY_LABELS[input.geography]}.`,
    );
  }
  return reasons;
}

/** The round in the startup's own currency (whole units, e.g. rupees). */
export function roundSize(input: MatchInput): number {
  return input.amount * INPUT_UNIT[input.currency].size;
}

export function scoreFund(fund: MatchFund, input: MatchInput): MatchResult {
  const sectorLabel = SECTOR_LABELS[input.sector];
  const stageLabel = STAGE_LABELS[input.stage];
  const reasons: Reason[] = [];
  const concerns: Reason[] = [];
  const missing: string[] = [];
  const summaryParts: string[] = [];

  // Sector fit
  let sector: number;
  if (fund.sectors === null) {
    sector = UNKNOWN_POINTS.sector;
    missing.push("Sector focus not recorded.");
    summaryParts.push("sector focus not recorded");
  } else if (fund.sectors.includes(input.sector)) {
    sector = WEIGHTS.sector;
    reasons.push({ kind: "sector", text: `Invests in ${sectorLabel}.`, sources: fund.thesisSources });
    summaryParts.push(`invests in ${sectorLabel}`);
  } else {
    sector = 0;
    const labels = fund.sectors.map((s) => SECTOR_LABELS[s]);
    concerns.push({ kind: "sector", text: `${sectorLabel} is not among its recorded sectors (${list(labels)}).`, sources: fund.thesisSources });
    summaryParts.push(`focuses on other sectors`);
  }

  // Stage fit (a documented mismatch is already excluded)
  let stage: number;
  if (fund.stages === null) {
    stage = UNKNOWN_POINTS.stage;
    missing.push("Stage focus not recorded.");
    summaryParts.push("stage focus not recorded");
  } else {
    stage = WEIGHTS.stage;
    reasons.push({ kind: "stage", text: `Invests at ${stageLabel} stage.`, sources: fund.thesisSources });
    summaryParts.push(`backs ${stageLabel} rounds`);
  }

  // Geography (not scored; a documented mismatch is already excluded)
  if (fund.geography === null) {
    missing.push("Geography not recorded.");
  } else if (input.geography === "global") {
    if (!fund.geography.includes("global")) {
      concerns.push({
        kind: "geography",
        text: `Invests in ${list(fund.geography.map((g) => GEOGRAPHY_LABELS[g]))}; check that your startup qualifies.`,
        sources: fund.thesisSources,
      });
    }
  } else {
    const where = fund.geography.includes(input.geography) ? GEOGRAPHY_LABELS[input.geography] : GEOGRAPHY_LABELS.global;
    reasons.push({ kind: "geography", text: `Invests in ${where}.`, sources: fund.thesisSources });
  }

  // Portfolio similarity
  const sameSector = fund.portfolio.filter((p) => portfolioSectorMatches(p.sector, input.sector));
  const portfolio = Math.min(WEIGHTS.portfolio, sameSector.length * PORTFOLIO_POINTS_EACH);
  if (fund.portfolio.length === 0) {
    missing.push("No portfolio companies recorded.");
  } else if (fund.portfolio.every((p) => p.sector === null)) {
    missing.push("Sectors of its portfolio companies not recorded.");
  }
  if (sameSector.length > 0) {
    const noun = sameSector.length === 1 ? "company" : "companies";
    reasons.push({
      kind: "portfolio",
      text: `${sameSector.length} ${sectorLabel} ${noun} in its recorded portfolio.`,
      sources: unique(sameSector.map((p) => p.sourceUrl)),
    });
    summaryParts.push(`${sameSector.length} ${sectorLabel} ${noun} in its recorded portfolio`);
  }

  // Thesis alignment: shared meaningful words, with the best sentence as evidence
  const wanted = keywords(input.description);
  const texts = [
    { text: fund.thesisText, sources: fund.thesisSources },
    { text: fund.description, sources: fund.descriptionSources },
  ];
  const shared = new Set<string>();
  let best: { quote: string; sourceUrl: string; hits: number } | null = null;
  const thesisSources: string[] = [];
  for (const { text, sources } of texts) {
    if (!text) continue;
    const hits = [...keywords(text)].filter((w) => wanted.has(w));
    if (hits.length > 0) thesisSources.push(...sources);
    hits.forEach((w) => shared.add(w));
    for (const sentence of sentences(text)) {
      const count = [...keywords(sentence)].filter((w) => wanted.has(w)).length;
      if (count > 0 && (!best || count > best.hits) && sources[0]) best = { quote: sentence, sourceUrl: sources[0], hits: count };
    }
  }
  if (!fund.thesisText) missing.push("Investment thesis not recorded.");
  const thesis = Math.min(WEIGHTS.thesis, shared.size * THESIS_POINTS_EACH);
  if (shared.size > 0) {
    reasons.push({
      kind: "thesis",
      text: `Its stated focus shares words with your description: ${[...shared].slice(0, 6).join(", ")}.`,
      sources: unique(thesisSources),
    });
  }

  // Ticket: one cheque is part of a round; never a reason to exclude
  const round = roundSize(input);
  let ticket: number;
  if (!fund.ticket) {
    ticket = UNKNOWN_POINTS.ticket;
    missing.push("Cheque size not disclosed.");
  } else if (fund.ticket.min !== null && convert(fund.ticket.min, fund.ticket.currency, input.currency) > round) {
    ticket = 0;
    concerns.push({
      kind: "ticket",
      text: `Its smallest cheque (${formatAmount(fund.ticket.min, fund.ticket.currency)}) is larger than your whole round (${formatAmount(round, input.currency)}).`,
      sources: [fund.ticket.sourceUrl],
    });
  } else {
    ticket = WEIGHTS.ticket;
    reasons.push({
      kind: "ticket",
      text: `Typical cheque ${fund.ticket.label}${fund.ticket.estimate ? " (estimate)" : ""}, which can be part of your ${formatAmount(round, input.currency)} round.`,
      sources: [fund.ticket.sourceUrl],
    });
  }

  const breakdown = { sector, stage, portfolio, thesis, ticket };
  const summary = `${summaryParts.join("; ")}.`;
  const result: MatchResult = {
    slug: fund.slug,
    name: fund.name,
    score: sector + stage + portfolio + thesis + ticket,
    breakdown,
    summary: summary.charAt(0).toUpperCase() + summary.slice(1),
    summaryBy: "template",
    reasons,
    relevantPortfolio: sameSector.slice(0, RELEVANT_PORTFOLIO_MAX),
    thesisEvidence: best ? { quote: best.quote, sourceUrl: best.sourceUrl } : null,
    concerns,
    aiNotes: [],
    missing,
    sources: [],
  };
  return withSources(result);
}

/** All source URLs behind the facts shown for one match. */
function withSources(result: MatchResult): MatchResult {
  return {
    ...result,
    sources: unique([
      ...result.reasons.flatMap((r) => r.sources),
      ...result.concerns.flatMap((r) => r.sources),
      ...result.relevantPortfolio.map((p) => p.sourceUrl),
      ...(result.thesisEvidence ? [result.thesisEvidence.sourceUrl] : []),
    ]),
  };
}

/** Rule-based matching: exclude, score, rank. */
export function matchFunds(input: MatchInput, funds: MatchFund[]): MatchResponse {
  const excluded: ExcludedFund[] = [];
  const compatible: MatchResult[] = [];
  for (const fund of funds) {
    const reasons = exclusionReasons(fund, input);
    if (reasons.length > 0) {
      excluded.push({ slug: fund.slug, name: fund.name, reasons, sources: fund.thesisSources });
    } else {
      compatible.push(scoreFund(fund, input));
    }
  }
  compatible.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  excluded.sort((a, b) => a.name.localeCompare(b.name));
  return {
    mode: "rules",
    aiNote: null,
    compatibleCount: compatible.length,
    totalFunds: funds.length,
    matches: compatible.slice(0, TOP_N),
    excluded,
  };
}

// ---------------------------------------------------------------------------
// Claude's reply: schema and safeguards
// ---------------------------------------------------------------------------

/** What Claude must return. Limits are enforced again in applyAiRanking. */
export const AiRankingSchema = z.object({
  ranking: z.array(
    z.object({
      fund_id: z.string(),
      explanation: z.string(),
      relevant_portfolio: z.array(z.string()),
      evidence_quote: z.string().nullable(),
      concerns: z.array(z.string()),
    }),
  ),
});
export type AiRanking = z.infer<typeof AiRankingSchema>;

const AI_TEXT_MAX = 500;
const AI_NOTE_MAX = 200;
const AI_NOTES_MAX = 3;

const normalName = (name: string) => name.toLowerCase().replace(/\s+/g, " ").trim();
const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function mentions(text: string, name: string): boolean {
  return new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRegExp(name)}($|[^\\p{L}\\p{N}])`, "iu").test(text);
}

/**
 * Whether Claude's free text for one fund is safe to show: plain text with
 * no links, emails, numbers or amounts (those come only from the database),
 * and no names of other funds or of companies outside this fund's portfolio.
 */
export function aiTextIsSafe(text: string, fund: MatchFund, allFunds: MatchFund[]): boolean {
  if (!text || /https?:|www\.|@|[₹$€£]|\b(crore|lakh|lakhs|million|billion|cr)\b/i.test(text)) return false;
  if (/(^|[^\p{L}\p{N}])\d+([.,]\d+)?($|[^\p{L}\p{N}])/u.test(text)) return false;
  const own = new Set(fund.portfolio.map((p) => normalName(p.name)));
  for (const other of allFunds) {
    if (other.slug === fund.slug) continue;
    if (mentions(text, other.name)) return false;
    for (const company of other.portfolio) {
      if (company.name.length >= 4 && !own.has(normalName(company.name)) && mentions(text, company.name)) return false;
    }
  }
  return true;
}

function cleanText(text: string, max: number): string | null {
  const cleaned = squash(text.replace(/[\u0000-\u001f\u007f<>]/g, " "));
  return cleaned && cleaned.length <= max ? cleaned : null;
}

/**
 * Applies Claude's order and wording to the rule-based matches. Returns null
 * if the reply is unusable. Drops unknown fund IDs, portfolio companies that
 * are not that fund's, quotes that are not word for word from that fund's
 * stored text, and unsafe text. Source URLs always come from the database.
 * Funds Claude left out keep their rule-based order after the ones it ranked.
 */
export function applyAiRanking(raw: unknown, matches: MatchResult[], funds: MatchFund[]): MatchResult[] | null {
  const parsed = AiRankingSchema.safeParse(raw);
  if (!parsed.success) return null;

  const matchBySlug = new Map(matches.map((m) => [m.slug, m]));
  const fundBySlug = new Map(funds.map((f) => [f.slug, f]));
  const ranked: MatchResult[] = [];

  for (const item of parsed.data.ranking) {
    const base = matchBySlug.get(item.fund_id);
    const fund = fundBySlug.get(item.fund_id);
    if (!base || !fund) continue;
    matchBySlug.delete(item.fund_id);

    const explanation = cleanText(item.explanation, AI_TEXT_MAX);
    const useExplanation = explanation !== null && aiTextIsSafe(explanation, fund, funds);

    const companies = unique(item.relevant_portfolio.map(normalName))
      .map((name) => fund.portfolio.find((p) => normalName(p.name) === name))
      .filter((p): p is MatchFund["portfolio"][number] => p !== undefined)
      .slice(0, RELEVANT_PORTFOLIO_MAX);

    let evidence = base.thesisEvidence;
    const quote = item.evidence_quote ? squash(item.evidence_quote) : "";
    if (quote.length >= 20) {
      if (fund.thesisText && squash(fund.thesisText).includes(quote) && fund.thesisSources[0]) {
        evidence = { quote, sourceUrl: fund.thesisSources[0] };
      } else if (fund.description && squash(fund.description).includes(quote) && fund.descriptionSources[0]) {
        evidence = { quote, sourceUrl: fund.descriptionSources[0] };
      }
    }

    const notes = item.concerns
      .map((c) => cleanText(c, AI_NOTE_MAX))
      .filter((c): c is string => c !== null && aiTextIsSafe(c, fund, funds))
      .slice(0, AI_NOTES_MAX);

    ranked.push(
      withSources({
        ...base,
        summary: useExplanation ? explanation : base.summary,
        summaryBy: useExplanation ? "ai" : "template",
        relevantPortfolio: companies.length > 0 ? companies : base.relevantPortfolio,
        thesisEvidence: evidence,
        aiNotes: notes,
      }),
    );
  }

  if (ranked.length === 0) return null;
  return [...ranked, ...matches.filter((m) => matchBySlug.has(m.slug))];
}
