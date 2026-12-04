import { createClient } from "@supabase/supabase-js";
import { getSupabasePublicEnv } from "@/lib/supabase/env";
import type { Database } from "@/types/database";

/**
 * Creates a cookie-free public anon Supabase client safe for ISR and static-friendly server reads.
 * Returns null if public Supabase environment variables are not yet configured.
 */
export function createSupabasePublicClient() {
  const env = getSupabasePublicEnv();
  if (!env) {
    return null;
  }

  return createClient<Database>(env.url, env.anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
