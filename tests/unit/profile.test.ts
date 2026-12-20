import { describe, expect, it } from "vitest";
import { buildProfile, type FundProfileRow } from "../../lib/profile.ts";

// Made-up test funds (not investor data).
const MAIN = "https://fund.example/";
const ABOUT = "https://fund.example/about";
const TICKET = "https://fund.example/apply";
const NEWS = "https://news.example/story";

const FULL: FundProfileRow = {
  slug: "test-fund",
  name: "Test Fund",
  aliases: ["Old Test Fund"],
  fund_type: "micro-vc",
  website: "https://www.fund.example",
  description: "We back early founders.",
  location: "Bengaluru, India",
  investment_thesis: "Software for Bharat.",
  sectors: ["saas", "fintech"],
  stages: ["seed"],
  geography: ["india"],
  ticket_min: 40_000_000,
  ticket_max: 400_000_000,
  ticket_currency: "INR",
  ticket_is_estimate: true,
  portfolio: [
    { name: "Acme", url: "https://acme.example", sector: "Fintech", source_url: "https://fund.example/portfolio" },
    { name: "No Source Co", url: null, sector: null, source_url: null },
    { name: "  ", url: null, sector: null, source_url: "https://fund.example/portfolio" },
  ],
  source_url: MAIN,
  verified_at: "2026-12-20",
  team_members: [
    { name: "Asha Rao", designation: "Partner", source_url: "https://fund.example/team" },
    { name: "Unsourced Person", designation: null, source_url: "" },
  ],
  sources: [
    { source_url: NEWS, source_type: "news", extracted_information: { aliases: "Formerly Old Test Fund." }, last_checked_at: "2026-12-20" },
    { source_url: ABOUT, source_type: "official_website", extracted_information: { description: "We back early founders.", sectors: "SaaS and fintech." }, last_checked_at: "2026-12-20" },
    { source_url: TICKET, source_type: "official_website", extracted_information: { ticket: "INR 4–40 crore.", used_for_ticket: true }, last_checked_at: null },
  ],
  fund_contacts: [
    { person_name: null, designation: null, email: "hello@fund.example", contact_type: "generic", source_url: "https://fund.example/contact", verification_status: "unverified" },
    { person_name: null, designation: null, email: "nosource@fund.example", contact_type: "generic", source_url: "", verification_status: "unverified" },
  ],
};

const SPARSE: FundProfileRow = {
  ...FULL,
  aliases: [],
  fund_type: null,
  website: null,
  description: null,
  location: null,
  investment_thesis: null,
  sectors: null,
  stages: null,
  geography: null,
  ticket_min: null,
  ticket_max: null,
  ticket_currency: null,
  ticket_is_estimate: false,
  portfolio: [],
  verified_at: null,
  team_members: [],
  sources: [],
  fund_contacts: [],
};

describe("buildProfile", () => {
  it("shows every section for a complete fund", () => {
    const p = buildProfile(FULL);
    expect(p).toMatchObject({
      name: "Test Fund",
      formerNames: ["Old Test Fund"],
      typeLabel: "Micro VC",
      website: { host: "fund.example" },
      location: "Bengaluru, India",
      verified: "20 Dec 2026",
    });
    expect(p.thesis).toMatchObject({
      text: "Software for Bharat.",
      sectors: ["SaaS", "Fintech"],
      stages: ["Seed"],
      geography: ["India"],
      ticket: { label: "₹4 Cr – ₹40 Cr", estimate: true, sourceUrl: TICKET },
    });
    expect(p.portfolio?.companies.map((c) => c.name)).toEqual(["Acme"]);
    expect(p.team?.map((t) => t.name)).toEqual(["Asha Rao"]);
    expect(p.contacts?.map((c) => c.email)).toEqual(["hello@fund.example"]);
    expect(p.contacts?.[0]).toMatchObject({ typeLabel: "General inbox", statusLabel: "Unverified" });
  });

  it("drops people, companies and contacts without a source", () => {
    const p = buildProfile(FULL);
    expect(p.portfolio?.companies).toHaveLength(1);
    expect(p.team).toHaveLength(1);
    expect(p.contacts).toHaveLength(1);
  });

  it("hides every empty section for a sparse fund", () => {
    const p = buildProfile(SPARSE);
    expect(p).toMatchObject({
      formerNames: [],
      typeLabel: null,
      website: null,
      location: null,
      verified: null,
      thesis: null,
      portfolio: null,
      team: null,
      contacts: null,
      sources: null,
    });
    expect(p.overview).toEqual({ description: null, sources: [MAIN] });
  });

  it("hides the ticket when it is not disclosed or has no source", () => {
    expect(buildProfile({ ...FULL, ticket_min: null, ticket_max: null }).thesis?.ticket).toBeNull();
    const noTicketSource = FULL.sources.filter((s) => s.source_url !== TICKET);
    expect(buildProfile({ ...FULL, sources: noTicketSource }).thesis?.ticket).toBeNull();
  });

  it("links each section to the sources its facts came from, else the main source", () => {
    const p = buildProfile(FULL);
    expect(p.overview.sources).toEqual([NEWS, ABOUT]);
    expect(p.thesis?.sources).toEqual([ABOUT]);
    expect(buildProfile({ ...FULL, sources: [] }).thesis?.sources).toEqual([MAIN]);
  });

  it("lists sources official first, with quotes and the ticket marker", () => {
    const p = buildProfile(FULL);
    expect(p.sources?.map((s) => s.url)).toEqual([ABOUT, TICKET, NEWS]);
    expect(p.sources?.[1]).toMatchObject({ usedForTicket: true, lastChecked: null, evidence: [{ label: "Ticket", text: "INR 4–40 crore." }] });
    expect(p.sources?.[0].evidence.map((e) => e.label)).toEqual(["Description", "Sectors"]);
  });

  it("notes when a portfolio reaches the recorded cap", () => {
    const thirty = Array.from({ length: 30 }, (_, i) => ({ name: `Co ${i}`, url: null, sector: null, source_url: "https://fund.example/p" }));
    expect(buildProfile({ ...FULL, portfolio: thirty }).portfolio?.mayBeIncomplete).toBe(true);
    expect(buildProfile(FULL).portfolio?.mayBeIncomplete).toBe(false);
  });
});
