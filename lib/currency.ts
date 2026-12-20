import type { Currency } from "./taxonomy.ts";

/**
 * The one exchange rate used to compare INR and USD ticket sizes.
 *
 * Value: FBIL USD/INR reference rate (the rate RBI publishes) for 18 Dec 2026.
 * Source: https://www.nseindia.in/report-detail/rbi-reference-rate-statistics
 * Official archive: https://www.rbi.org.in/scripts/referenceratearchive.aspx
 *
 * Converted amounts are approximate and must be labelled "≈" in the UI.
 * Update the value and date together.
 */
export const INR_PER_USD = 92.3659;
export const INR_PER_USD_DATE = "2026-12-18";

export function convert(amount: number, from: Currency, to: Currency): number {
  if (from === to) return amount;
  return from === "USD" ? amount * INR_PER_USD : amount / INR_PER_USD;
}

const CRORE = 10_000_000;
const LAKH = 100_000;

/** Compact amount: "₹4 Cr", "₹50 L", "$1.5M", "$500K". */
export function formatAmount(amount: number, currency: Currency): string {
  const trim = (n: number) => String(Number(n.toFixed(n >= 10 ? 0 : n >= 1 ? 1 : 2)));
  if (currency === "INR") {
    if (amount >= CRORE) return `₹${trim(amount / CRORE)} Cr`;
    if (amount >= LAKH) return `₹${trim(amount / LAKH)} L`;
    return `₹${trim(amount)}`;
  }
  if (amount >= 1_000_000) return `$${trim(amount / 1_000_000)}M`;
  if (amount >= 1_000) return `$${trim(amount / 1_000)}K`;
  return `$${trim(amount)}`;
}

/** "₹4 Cr – ₹40 Cr", or one amount when min equals max or one side is unknown. */
export function formatRange(min: number | null, max: number | null, currency: Currency): string {
  if (min !== null && max !== null && min !== max) {
    return `${formatAmount(min, currency)} – ${formatAmount(max, currency)}`;
  }
  if (min !== null && max === null) return `from ${formatAmount(min, currency)}`;
  if (min === null && max !== null) return `up to ${formatAmount(max, currency)}`;
  const single = min ?? max;
  return single === null ? "Not disclosed" : formatAmount(single, currency);
}

/** Units the ticket inputs use: crore for INR, million for USD. */
export const INPUT_UNIT: Record<Currency, { label: string; size: number }> = {
  INR: { label: "₹ crore", size: CRORE },
  USD: { label: "US$ million", size: 1_000_000 },
};
