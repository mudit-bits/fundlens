/**
 * Website contact scanner: pure functions (no network), so they can be unit tested.
 * Rules (docs/SPEC.md, Phase 8):
 * - Read mailto: links and visible text only. Never decode deliberately hidden
 *   addresses (such as Cloudflare email protection) or guess patterns.
 * - Keep only addresses on the fund's own registered domain.
 * - Attach a name only when the page links it to the address.
 */
import { load, type CheerioAPI } from "cheerio";
import { BlockList, isIP } from "node:net";
import robotsParser from "robots-parser";
import { getDomain, parse } from "tldts";

export type ContactType = "generic" | "professional";
export type FoundContact = { email: string; contactType: ContactType; personName: string | null; sourceUrl: string };

// ---------------------------------------------------------------------------
// Domains and addresses
// ---------------------------------------------------------------------------

/** The registered domain of a URL or host ("www.kalaari.com" -> "kalaari.com"), or null. */
export function registeredDomain(urlOrHost: string): string | null {
  return getDomain(urlOrHost, { allowPrivateDomains: false });
}

/** True only for http(s) URLs on the given registered domain (any subdomain). Rejects IP literals. */
export function isOnFundDomain(url: string, fundDomain: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
  if (parsed.username || parsed.password) return false;
  const host = parsed.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host)) return false;
  return registeredDomain(host) === fundDomain;
}

const BLOCKED = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16],
  ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) BLOCKED.addSubnet(net, prefix, "ipv4");
for (const [net, prefix] of [
  ["::", 128], ["::1", 128], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8], ["2001:db8::", 32], ["64:ff9b::", 96], ["100::", 64],
] as const) BLOCKED.addSubnet(net, prefix, "ipv6");

/** True for private, loopback, link-local, reserved and other non-public addresses. */
export function isBlockedIp(address: string): boolean {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
  if (mapped) return isBlockedIp(mapped[1]);
  const family = isIP(address);
  if (family === 4) return BLOCKED.check(address, "ipv4");
  if (family === 6) return BLOCKED.check(address, "ipv6");
  return true; // not an IP at all: refuse
}

const PLACEHOLDER_DOMAINS = new Set([
  "example.com", "example.org", "example.net", "domain.com", "email.com", "yourdomain.com", "yourcompany.com",
  "company.com", "website.com", "mysite.com", "sentry.io", "wixpress.com", "sentry-next.wixpress.com",
]);
const PLACEHOLDER_LOCALS = new Set([
  "email", "e-mail", "name", "yourname", "your.name", "you", "user", "username", "firstname", "first.last",
  "firstname.lastname", "john.doe", "jane.doe", "johndoe", "test", "abc", "xyz", "someone", "address", "mail",
]);
const FILE_ENDING = /\.(png|jpe?g|gif|webp|svg|avif|ico|css|js|mjs|json|pdf|woff2?|ttf|mp4|webm)$/i;

/** Normalises an address, or returns null for false matches and placeholders. */
export function cleanEmail(raw: string): string | null {
  const email = raw.trim().replace(/^mailto:/i, "").replace(/[.,;:]+$/, "").toLowerCase();
  const match = /^([a-z0-9._%+-]+)@([a-z0-9-]+(\.[a-z0-9-]+)+)$/.exec(email);
  if (!match) return null;
  const [, local, domain] = match;
  if (local.length > 64 || email.length > 254 || local.startsWith(".") || local.endsWith(".") || local.includes("..")) return null;
  if (FILE_ENDING.test(email) || /@\d+x\./.test(email)) return null; // logo@2x.png
  const info = parse(domain);
  if (!info.isIcann || !info.domain) return null;
  if (PLACEHOLDER_DOMAINS.has(domain) || PLACEHOLDER_DOMAINS.has(info.domain)) return null;
  if (PLACEHOLDER_LOCALS.has(local)) return null;
  return email;
}

const GENERIC_WORDS = new Set([
  "info", "contact", "contactus", "contacts", "hello", "hi", "hey", "enquiry", "enquiries", "inquiry", "inquiries",
  "invest", "investment", "investments", "investor", "investors", "ir", "relations", "pitch", "pitches", "pitchdeck",
  "deal", "deals", "dealflow", "startup", "startups", "founder", "founders", "submission", "submissions", "apply",
  "application", "applications", "careers", "career", "jobs", "hr", "talent", "recruitment", "press", "media", "pr",
  "news", "marketing", "partnership", "partnerships", "team", "admin", "office", "support", "help", "general",
  "connect", "fund", "funds", "ventures", "portfolio", "legal", "compliance", "grievance", "grievances", "privacy",
  "accounts", "finance", "events", "community", "newsletter", "reception", "operations", "ops", "query", "queries",
  "mailbox", "us", "india", "fundraise", "fundraising", "capital", "lp", "lps", "platform",
]);

/** Generic mailbox (info@, investments@ ...) or a named individual's address. */
export function classifyEmail(email: string): ContactType {
  const local = email.split("@")[0];
  const tokens = local.split(/[._+-]+/).filter(Boolean);
  return tokens.length > 0 && tokens.every((t) => GENERIC_WORDS.has(t)) ? "generic" : "professional";
}

// ---------------------------------------------------------------------------
// Page reading
// ---------------------------------------------------------------------------

const NOT_A_NAME = /\b(email|e-mail|mail|contact|write|reach|us|here|click|send|get|touch|team|apply|pitch|linkedin|twitter|view|more|read|profile)\b/i;

/** "Vani Kola" -> true; "Email us" / "info@x.com" -> false. */
export function looksLikeName(text: string): boolean {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length < 3 || t.length > 60 || NOT_A_NAME.test(t) || /[@\d:/|]/.test(t)) return false;
  const words = t.split(" ");
  return words.length >= 2 && words.length <= 4 && words.every((w) => /^[\p{Lu}][\p{L}'’.-]*$/u.test(w));
}

function nameMatchesEmail(name: string, email: string): boolean {
  const local = email.split("@")[0].toLowerCase();
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z\s]/g, "")
    .split(/\s+/)
    .some((part) => part.length >= 3 && local.includes(part));
}

/** A name that the page shows next to this address in the same small card, if any. */
function nameInCard($: CheerioAPI, start: ReturnType<CheerioAPI>, email: string): string | null {
  let node = start;
  for (let depth = 0; depth < 4 && node.length > 0; depth++) {
    const text = node.text().replace(/\s+/g, " ").trim();
    if (text.length > 400) return null; // too big to be one person's card
    const candidates = node.find("h1,h2,h3,h4,h5,h6,strong,b,[class*=name]").toArray();
    for (const el of candidates) {
      const candidate = $(el).text().replace(/\s+/g, " ").trim();
      if (looksLikeName(candidate) && nameMatchesEmail(candidate, email)) return candidate;
    }
    node = node.parent();
  }
  return null;
}

const STRIP = "script,style,noscript,template,svg,iframe,head";
const EMAIL_IN_TEXT = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g;

/** Contacts on one page: mailto: links and visible text, on the fund's domain only. */
export function extractContacts(html: string, pageUrl: string, fundDomain: string): FoundContact[] {
  // Space before every tag, so text from neighbouring elements does not run together.
  const $ = load(html.replace(/</g, " <"));
  $(STRIP).remove();
  // Deliberately hidden addresses are left alone, not decoded.
  $("[data-cfemail], .__cf_email__, a[href*='/cdn-cgi/l/email-protection']").remove();

  const found = new Map<string, FoundContact>();
  const add = (raw: string, personName: string | null) => {
    const email = cleanEmail(raw);
    if (!email || registeredDomain(email.split("@")[1]) !== fundDomain) return;
    const contactType = classifyEmail(email);
    const name = contactType === "professional" ? personName : null;
    const existing = found.get(email);
    if (!existing) found.set(email, { email, contactType, personName: name, sourceUrl: pageUrl });
    else if (!existing.personName && name) existing.personName = name;
  };

  $("a[href]").each((_, el) => {
    const href = $(el).attr("href") ?? "";
    if (!/^mailto:/i.test(href.trim())) return;
    let target: string;
    try {
      target = decodeURIComponent(href.trim().slice(7));
    } catch {
      return;
    }
    const linkText = $(el).text().replace(/\s+/g, " ").trim();
    for (const address of target.split("?")[0].split(",")) {
      const email = cleanEmail(address);
      if (!email) continue;
      const name = looksLikeName(linkText) ? linkText : nameInCard($, $(el).parent(), email);
      add(email, name);
    }
  });

  const body = $.root(); // <head> is already removed
  for (const raw of body.text().match(EMAIL_IN_TEXT) ?? []) {
    const email = cleanEmail(raw);
    if (!email || found.has(email)) continue;
    const holder = body
      .find("*")
      .filter((_, el) => $(el).children().length === 0 && $(el).text().toLowerCase().includes(email))
      .first();
    add(email, holder.length ? nameInCard($, holder.parent(), email) : null);
  }
  return [...found.values()];
}

const FOLLOW = /contact|about|team|people|leadership|partners|our-?firm|who-?we-?are|reach|get-?in-?touch|connect/i;
const SKIP = /\.(pdf|jpe?g|png|gif|svg|webp|zip|docx?|xlsx?|pptx?|mp4|mp3)(\?|$)|\/(wp-admin|login|signin|cart|feed)\b/i;

/** Links worth following (contact, about, team ...), best first, on the fund's domain only. */
export function findFollowLinks(html: string, pageUrl: string, fundDomain: string): string[] {
  const $ = load(html);
  const scored = new Map<string, number>();
  $("a[href]").each((_, el) => {
    const href = ($(el).attr("href") ?? "").trim();
    if (!href || /^(mailto|tel|javascript|data):/i.test(href) || href.startsWith("#")) return;
    let url: URL;
    try {
      url = new URL(href, pageUrl);
    } catch {
      return;
    }
    url.hash = "";
    const target = url.toString();
    if (!isOnFundDomain(target, fundDomain) || SKIP.test(url.pathname)) return;
    const text = $(el).text().replace(/\s+/g, " ").trim().slice(0, 80);
    const haystack = `${url.pathname} ${text}`;
    if (!FOLLOW.test(haystack)) return;
    const score = /contact|reach|get-?in-?touch/i.test(haystack) ? 3 : /team|people|leadership|partners/i.test(haystack) ? 2 : 1;
    scored.set(target, Math.max(scored.get(target) ?? 0, score));
  });
  return [...scored.entries()].sort((a, b) => b[1] - a[1]).map(([url]) => url);
}

/** True when a page has almost no readable text but does have scripts: it is built in the browser. */
export function looksJavaScriptRendered(html: string): boolean {
  const $ = load(html.replace(/</g, " <"));
  const scripts = $("script").length;
  $(STRIP).remove();
  const text = ($("body").text() || "").replace(/\s+/g, " ").trim();
  return scripts > 0 && text.length < 200;
}

/** True when the response is a bot-check page (such as a Cloudflare challenge). */
export function looksLikeBotCheck(status: number, headers: Headers, html: string): boolean {
  if (headers.get("cf-mitigated") === "challenge") return true;
  if (status !== 403 && status !== 429 && status !== 503) return false;
  return /just a moment|attention required|captcha|verify you are human|checking your browser/i.test(html.slice(0, 20_000));
}

export const ROBOTS_AGENT = "FundLensBot";
export type RobotsRules = { isAllowed: (url: string) => boolean };

/** Rules from a robots.txt body. Anything not disallowed for FundLensBot (or *) is allowed. */
export function parseRobots(robotsUrl: string, text: string): RobotsRules {
  const robots = robotsParser(robotsUrl, text);
  return { isAllowed: (url) => robots.isAllowed(url, ROBOTS_AGENT) !== false };
}
