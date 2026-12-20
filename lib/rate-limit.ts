import "server-only";

import { createHmac } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Counts requests per hashed IP in the database (in-memory counters do not
 * work on Vercel, where each request may hit a different instance).
 * Only an HMAC-SHA256 of the IP is stored, never the address itself.
 * Throws if the database or secret key is unavailable; callers fail closed.
 */
export async function checkRateLimit(
  ip: string,
  action: string,
  limit: number,
  windowSeconds: number,
): Promise<{ ok: true } | { ok: false; retryAfterSeconds: number }> {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("SUPABASE_SECRET_KEY is not set.");

  // A key used only for hashing IPs, derived from the server secret.
  const hashKey = createHmac("sha256", secret).update("fundlens:rate-limit:v1").digest();
  const ipHash = createHmac("sha256", hashKey).update(ip).digest("hex");

  const { data, error } = await createAdminClient().rpc("increment_rate_limit", {
    p_ip_hash: ipHash,
    p_action: action,
    p_window_seconds: windowSeconds,
  });
  if (error) throw new Error(`Rate limit check failed: ${error.message}`);

  if (data > limit) {
    const elapsed = Math.floor(Date.now() / 1000) % windowSeconds;
    return { ok: false, retryAfterSeconds: windowSeconds - elapsed };
  }
  return { ok: true };
}

/** The caller's IP. On Vercel the platform sets x-forwarded-for, so clients cannot spoof it. */
export function clientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip")?.trim() || "unknown";
}
