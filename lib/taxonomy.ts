/**
 * The one list of allowed values for funds.
 *
 * KEEP IN SYNC with the CHECK constraints in
 * supabase/migrations/20261220113444_initial_schema.sql.
 * Changing a list here needs a new migration that updates the constraint.
 */

export const SECTORS = [
  "fintech",
  "saas",
  "enterprise",
  "consumer",
  "d2c",
  "healthtech",
  "edtech",
  "agritech",
  "climate",
  "deeptech",
  "ai",
  "mobility",
  "logistics",
  "gaming",
  "media",
  "b2b-commerce",
  "proptech",
  "web3",
] as const;

export const STAGES = ["pre-seed", "seed", "series-a", "series-b", "growth"] as const;

export const GEOGRAPHIES = ["india", "south-east-asia", "us", "global"] as const;

export const FUND_TYPES = [
  "vc",
  "micro-vc",
  "cvc",
  "accelerator",
  "angel-network",
  "family-office",
  "private-equity",
] as const;

export const CURRENCIES = ["INR", "USD"] as const;

export type Sector = (typeof SECTORS)[number];
export type Stage = (typeof STAGES)[number];
export type Geography = (typeof GEOGRAPHIES)[number];
export type FundType = (typeof FUND_TYPES)[number];
export type Currency = (typeof CURRENCIES)[number];

export const SECTOR_LABELS: Record<Sector, string> = {
  fintech: "Fintech",
  saas: "SaaS",
  enterprise: "Enterprise",
  consumer: "Consumer",
  d2c: "D2C brands",
  healthtech: "Healthtech",
  edtech: "Edtech",
  agritech: "Agritech",
  climate: "Climate",
  deeptech: "Deep tech",
  ai: "AI",
  mobility: "Mobility",
  logistics: "Logistics",
  gaming: "Gaming",
  media: "Media",
  "b2b-commerce": "B2B commerce",
  proptech: "Proptech",
  web3: "Web3",
};

export const STAGE_LABELS: Record<Stage, string> = {
  "pre-seed": "Pre-seed",
  seed: "Seed",
  "series-a": "Series A",
  "series-b": "Series B",
  growth: "Growth",
};

export const GEOGRAPHY_LABELS: Record<Geography, string> = {
  india: "India",
  "south-east-asia": "South-East Asia",
  us: "United States",
  global: "Global",
};

export const FUND_TYPE_LABELS: Record<FundType, string> = {
  vc: "Venture capital",
  "micro-vc": "Micro VC",
  cvc: "Corporate VC",
  accelerator: "Accelerator",
  "angel-network": "Angel network",
  "family-office": "Family office",
  "private-equity": "Private equity",
};
