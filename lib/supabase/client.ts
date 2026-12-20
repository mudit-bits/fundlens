import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Supabase client for the browser and for public reads on the server.
 * Uses the publishable key, so Row Level Security decides what it can see.
 * There is no login yet, so no session is stored.
 */
export function createBrowserClient(): SupabaseClient {
  // These must be written out in full so Next.js can inline them at build time.
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !publishableKey) {
    throw new Error(
      "Supabase is not configured: set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.",
    );
  }

  return createClient(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
