import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | undefined;

/**
 * Server-side Supabase client using the secret (service role) key.
 * Never import this from a Client Component: the key must stay on the server.
 */
export function getSupabase(): SupabaseClient {
  if (client) return client;

  // Accept the REST endpoint (".../rest/v1") too: supabase-js appends that path itself.
  const url = process.env.SUPABASE_URL?.trim().replace(/\/+$/, "").replace(/\/rest\/v1$/, "");
  const key = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!url || !key) {
    throw new Error("Missing SUPABASE_URL or SUPABASE_SECRET_KEY. Add them to .env.local (see .env.example).");
  }

  client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}
