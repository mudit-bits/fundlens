import "server-only";

import {
  extractContacts,
  findFollowLinks,
  looksJavaScriptRendered,
  looksLikeBotCheck,
  registeredDomain,
  type FoundContact,
  type RobotsRules,
} from "./extract";
import { fetchPage, fetchRobots, ScanError, type ScanReason } from "./fetch-page";

export const MAX_PAGES = 8;
export const PAGE_TIMEOUT_MS = 8_000;
export const SCAN_BUDGET_MS = 45_000;
const DELAY_MS = 500;

export type CrawlStatus = "success" | "partial" | "blocked" | "failed";
export type CrawlReason = ScanReason | "javascript" | "budget" | "page_errors" | "no_website";
export type CrawlResult = {
  status: CrawlStatus;
  reason: CrawlReason | null;
  pagesScanned: number;
  contacts: FoundContact[];
};

const BLOCKED_REASONS = new Set<CrawlReason>(["robots_disallowed", "robots_unavailable", "bot_check", "access_denied"]);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function fail(reason: CrawlReason, pagesScanned = 0, contacts: FoundContact[] = []): CrawlResult {
  return { status: BLOCKED_REASONS.has(reason) ? "blocked" : "failed", reason, pagesScanned, contacts };
}

/**
 * Crawls a fund's own website: the homepage, then contact/about/team pages,
 * one at a time, within the page and time limits. Never throws.
 */
export async function crawlWebsite(website: string | null): Promise<CrawlResult> {
  const deadline = Date.now() + SCAN_BUDGET_MS;
  const remaining = () => deadline - Date.now();
  const fundDomain = website ? registeredDomain(website) : null;
  if (!website || !fundDomain) return fail("no_website");

  const robotsByOrigin = new Map<string, RobotsRules>();
  const allowed = async (url: string) => {
    const origin = new URL(url).origin;
    let rules = robotsByOrigin.get(origin);
    if (!rules) {
      rules = await fetchRobots(origin, fundDomain, Math.min(PAGE_TIMEOUT_MS, remaining()));
      robotsByOrigin.set(origin, rules);
    }
    return rules.isAllowed(url);
  };

  const contacts = new Map<string, FoundContact>();
  const queue = [new URL(website).toString()];
  const seen = new Set<string>(queue);
  let pagesScanned = 0;
  let pageErrors = 0;
  let stoppedForTime = false;

  while (queue.length > 0 && pagesScanned < MAX_PAGES) {
    if (remaining() < 2_000) {
      stoppedForTime = true;
      break;
    }
    const url = queue.shift()!;
    const isHome = pagesScanned === 0 && pageErrors === 0;
    try {
      if (!(await allowed(url))) {
        if (isHome) return fail("robots_disallowed");
        continue;
      }
      if (!isHome) await sleep(DELAY_MS);
      const page = await fetchPage(url, fundDomain, Math.min(PAGE_TIMEOUT_MS, remaining()));
      if (page.url !== url && !(await allowed(page.url))) {
        if (isHome) return fail("robots_disallowed");
        continue;
      }
      if (looksLikeBotCheck(page.status, page.headers, page.html)) {
        if (isHome) return fail("bot_check");
        pageErrors++;
        continue;
      }
      if (page.status >= 400) {
        if (isHome) return fail("access_denied");
        pageErrors++;
        continue;
      }
      if (isHome && looksJavaScriptRendered(page.html)) return fail("javascript", 1);

      pagesScanned++;
      for (const contact of extractContacts(page.html, page.url, fundDomain)) {
        if (!contacts.has(contact.email)) contacts.set(contact.email, contact);
      }
      for (const link of findFollowLinks(page.html, page.url, fundDomain)) {
        if (!seen.has(link)) {
          seen.add(link);
          queue.push(link);
        }
      }
    } catch (error) {
      const reason = error instanceof ScanError ? error.reason : "unreachable";
      if (isHome) return fail(reason);
      pageErrors++;
    }
  }

  const found = [...contacts.values()];
  if (stoppedForTime) return { status: "partial", reason: "budget", pagesScanned, contacts: found };
  if (pageErrors > 0) return { status: "partial", reason: "page_errors", pagesScanned, contacts: found };
  return { status: "success", reason: null, pagesScanned, contacts: found };
}
