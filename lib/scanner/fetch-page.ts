import "server-only";

import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import type { LookupFunction } from "node:net";
import { Agent, fetch } from "undici";
import { isBlockedIp, isOnFundDomain, parseRobots, type RobotsRules } from "./extract";

export const USER_AGENT = "FundLensBot/1.0 (+https://fundlens-nu.vercel.app/about)";
const MAX_HTML_BYTES = 1_500_000;
const MAX_ROBOTS_BYTES = 500_000;
const MAX_REDIRECTS = 3;

export class ScanError extends Error {
  constructor(public readonly reason: ScanReason, message?: string) {
    super(message ?? reason);
  }
}

export type ScanReason =
  | "robots_disallowed"
  | "robots_unavailable"
  | "bot_check"
  | "access_denied"
  | "unreachable"
  | "timeout"
  | "not_html"
  | "off_domain"
  | "blocked_address"
  | "http_error";

/**
 * DNS lookup that refuses private and internal addresses. It runs when the
 * connection is made, so a redirect or a DNS answer cannot reach them.
 */
const safeLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (error, addresses: LookupAddress[]) => {
    if (error) return callback(error, "", 0);
    const allowed = addresses.filter((a) => !isBlockedIp(a.address));
    if (allowed.length === 0 || allowed.length !== addresses.length) {
      const blocked = Object.assign(new Error(`Blocked address for ${hostname}`), { code: "EBLOCKEDADDRESS" });
      return callback(blocked, "", 0);
    }
    if (options.all) return callback(null, allowed);
    return callback(null, allowed[0].address, allowed[0].family);
  });
};

const agent = new Agent({ connect: { lookup: safeLookup, timeout: 8_000 } });

function causeCode(error: unknown): string | undefined {
  let current: unknown = error;
  for (let i = 0; i < 5 && current && typeof current === "object"; i++) {
    if ("code" in current && typeof current.code === "string") return current.code;
    current = "cause" in current ? current.cause : undefined;
  }
  return undefined;
}

function toScanError(error: unknown): ScanError {
  if (error instanceof ScanError) return error;
  if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) return new ScanError("timeout");
  const code = causeCode(error);
  if (code === "EBLOCKEDADDRESS") return new ScanError("blocked_address");
  if (code === "UND_ERR_CONNECT_TIMEOUT" || code === "UND_ERR_HEADERS_TIMEOUT" || code === "UND_ERR_BODY_TIMEOUT") return new ScanError("timeout");
  return new ScanError("unreachable");
}

async function readLimited(body: ReadableStream<Uint8Array> | null, limit: number): Promise<string> {
  if (!body) return "";
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (size < limit) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.byteLength;
  }
  await reader.cancel().catch(() => {});
  return new TextDecoder("utf-8", { fatal: false }).decode(Buffer.concat(chunks).subarray(0, limit));
}

type Raw = { url: string; status: number; headers: Headers; text: string };

/** GET with redirects followed by hand, re-checking the domain at every hop. */
async function get(url: string, fundDomain: string, accept: string, limit: number, timeoutMs: number): Promise<Raw> {
  const signal = AbortSignal.timeout(Math.max(1_000, timeoutMs));
  let current = url;
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (!isOnFundDomain(current, fundDomain)) throw new ScanError("off_domain");
      const response = await fetch(current, {
        redirect: "manual",
        signal,
        dispatcher: agent,
        headers: { "User-Agent": USER_AGENT, Accept: accept, "Accept-Language": "en" },
      });
      const location = response.headers.get("location");
      if (response.status >= 300 && response.status < 400 && location) {
        await response.body?.cancel().catch(() => {});
        current = new URL(location, current).toString();
        continue;
      }
      const text = await readLimited(response.body as ReadableStream<Uint8Array> | null, limit);
      return { url: current, status: response.status, headers: response.headers as unknown as Headers, text };
    }
    throw new ScanError("unreachable", "Too many redirects");
  } catch (error) {
    throw toScanError(error);
  }
}

/**
 * robots.txt for an origin. Missing (4xx) means everything is allowed;
 * a server error or no answer means we do not crawl (RFC 9309).
 */
export async function fetchRobots(origin: string, fundDomain: string, timeoutMs: number): Promise<RobotsRules> {
  const robotsUrl = `${origin}/robots.txt`;
  let raw: Raw;
  try {
    raw = await get(robotsUrl, fundDomain, "text/plain", MAX_ROBOTS_BYTES, timeoutMs);
  } catch (error) {
    const scanError = toScanError(error);
    // A robots.txt that redirects off the domain is treated like a missing one.
    if (scanError.reason === "off_domain") return { isAllowed: () => true };
    throw new ScanError(scanError.reason === "blocked_address" ? "blocked_address" : "robots_unavailable");
  }
  if (raw.status >= 500) throw new ScanError("robots_unavailable");
  if (raw.status >= 400) return { isAllowed: () => true };
  return parseRobots(robotsUrl, raw.text);
}

export type Page = { url: string; html: string };

/** One HTML page from the fund's site, or a ScanError saying why not. */
export async function fetchPage(url: string, fundDomain: string, timeoutMs: number): Promise<Page & { status: number; headers: Headers }> {
  const raw = await get(url, fundDomain, "text/html,application/xhtml+xml", MAX_HTML_BYTES, timeoutMs);
  if (raw.status === 401 || raw.status === 403 || raw.status === 429 || raw.status === 503) {
    return { url: raw.url, html: raw.text, status: raw.status, headers: raw.headers };
  }
  if (raw.status >= 400) throw new ScanError("http_error", `HTTP ${raw.status}`);
  const type = raw.headers.get("content-type") ?? "";
  if (!/text\/html|application\/xhtml\+xml/i.test(type)) throw new ScanError("not_html");
  return { url: raw.url, html: raw.text, status: raw.status, headers: raw.headers };
}
