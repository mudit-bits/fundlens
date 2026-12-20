import { getMatchFunds } from "@/lib/funds";
import { matchFunds, type MatchResponse } from "@/lib/match";
import { aiEnabled, rankWithClaude } from "@/lib/match-ai";
import { BODY_MAX, fieldErrorsOf, MatchInputSchema } from "@/lib/match-input";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";

/**
 * POST /api/match: rule-based matching, re-ranked by Claude when
 * ANTHROPIC_API_KEY is set. The startup description is used for this
 * request only: it is never stored or logged.
 */
const NO_STORE = { "Cache-Control": "no-store" };

function positiveInt(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

function error(status: number, message: string, extra: Record<string, unknown> = {}, headers: Record<string, string> = {}) {
  return Response.json({ error: message, ...extra }, { status, headers: { ...NO_STORE, ...headers } });
}

export async function POST(request: Request) {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > BODY_MAX * 4) return error(413, "Your request is too large.");
  const text = await request.text();
  if (text.length > BODY_MAX) return error(413, "Your request is too large.");

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return error(400, "Your request could not be read.");
  }
  const parsed = MatchInputSchema.safeParse(body);
  if (!parsed.success) {
    return error(400, "Please check the highlighted fields.", { fieldErrors: fieldErrorsOf(parsed.error) });
  }
  const input = parsed.data;

  const limit = positiveInt(process.env.MATCH_RATE_LIMIT, 10);
  const windowSeconds = positiveInt(process.env.MATCH_RATE_WINDOW_SECONDS, 600);
  try {
    const check = await checkRateLimit(clientIp(request.headers), "match", limit, windowSeconds);
    if (!check.ok) {
      const minutes = Math.max(1, Math.ceil(check.retryAfterSeconds / 60));
      return error(
        429,
        `You have reached the limit of ${limit} searches. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`,
        { retryAfterSeconds: check.retryAfterSeconds },
        { "Retry-After": String(check.retryAfterSeconds) },
      );
    }
  } catch (cause) {
    console.error("[match] rate limit unavailable:", cause instanceof Error ? cause.message : cause);
    return error(503, "Matching is temporarily unavailable. Please try again later.");
  }

  let result: MatchResponse;
  try {
    result = matchFunds(input, await getMatchFunds());
  } catch (cause) {
    console.error("[match] could not load funds:", cause instanceof Error ? cause.message : cause);
    return error(503, "Could not load the investor database. Please try again later.");
  }

  if (aiEnabled() && result.matches.length > 0) {
    const ai = await rankWithClaude(input, result.matches, await getMatchFunds());
    result = ai.ok
      ? { ...result, mode: "ai", matches: ai.matches }
      : { ...result, aiNote: "AI ranking was unavailable for this search, so these are the rule-based results." };
  }

  return Response.json(result, { headers: NO_STORE });
}
