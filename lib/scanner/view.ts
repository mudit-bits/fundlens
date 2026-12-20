/** What the scan API returns and the profile shows. Pure, shared by server and browser. */

export type ScanStatus = "running" | "success" | "partial" | "blocked" | "failed";

export type ScanContact = {
  email: string;
  contactType: "generic" | "professional";
  personName: string | null;
  sourceUrl: string;
};

export type ScanView = {
  status: ScanStatus;
  reason: string | null;
  message: string;
  pagesScanned: number;
  contactsFound: number;
  /** Public (generic) contacts from the fund's website. */
  contacts: ScanContact[];
  /** Named-person addresses found and saved privately, awaiting review. */
  heldForReview: number;
  scannedAt: string | null;
  /** True when this is a saved result from the last 24 hours. */
  cached: boolean;
};

const REASON_MESSAGES: Record<string, string> = {
  robots_disallowed: "The website's robots.txt asks crawlers not to visit these pages, so we did not scan it.",
  robots_unavailable: "We could not read the website's robots.txt, so we did not scan it.",
  bot_check: "The website showed a bot check, which we do not try to get past.",
  access_denied: "The website refused our request.",
  unreachable: "We could not reach the website.",
  timeout: "The website took too long to respond.",
  not_html: "The website did not return a normal web page.",
  off_domain: "The website redirected to a different domain, which we do not follow.",
  blocked_address: "The website's address points to a private network, which we do not scan.",
  http_error: "The website returned an error.",
  javascript: "The website builds its pages with JavaScript, which our scanner does not run, so we could not read it.",
  no_website: "No website is recorded for this fund.",
  stuck: "The previous scan did not finish.",
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : word.endsWith("s") ? "es" : "s"}`;

/** A plain sentence for the result. Never says "no contacts exist" when the scan could not read the site. */
export function scanMessage(status: ScanStatus, reason: string | null, pagesScanned: number, contactsFound: number): string {
  if (status === "running") return "A scan of this website is already running. Try again in a minute.";
  if (status === "blocked" || status === "failed") {
    const why = (reason && REASON_MESSAGES[reason]) ?? "The scan could not be completed.";
    return `${why} This does not mean the fund has no public contacts.`;
  }
  const found =
    contactsFound > 0
      ? `Found ${plural(contactsFound, "email address")} on ${plural(pagesScanned, "page")} of the fund's website.`
      : `No email addresses are listed on the ${plural(pagesScanned, "page")} we checked.`;
  if (status === "partial") {
    const why = reason === "budget" ? "We stopped at the time limit" : "Some pages could not be loaded";
    return `${found} ${why}, so the website may list more.`;
  }
  return found;
}

/** "20 Dec 2026, 14:05 IST": a fixed time zone, so server and browser agree. */
export function formatScanTime(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const text = date.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Kolkata",
  });
  return `${text} IST`;
}
