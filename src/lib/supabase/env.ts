export interface SupabasePublicEnv {
  url: string;
  anonKey: string;
}

function isConfiguredValue(value: string | undefined): value is string {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("your-supabase-") || trimmed.includes("replace-with-")) {
    return false;
  }
  return true;
}

/**
 * Returns public Supabase URL and anon/publishable key when configured, or null if absent.
 */
export function getSupabasePublicEnv(): SupabasePublicEnv | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!isConfiguredValue(url) || !isConfiguredValue(anonKey)) {
    return null;
  }

  return { url: url.trim(), anonKey: anonKey.trim() };
}

/**
 * Returns public Supabase configuration or throws an explicit error when required at runtime.
 */
export function requireSupabasePublicEnv(): SupabasePublicEnv {
  const env = getSupabasePublicEnv();
  if (!env) {
    throw new Error(
      "Missing Supabase public environment variables (NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY)."
    );
  }
  return env;
}

/**
 * Returns the server-only Supabase service role key when configured.
 */
export function getSupabaseServiceRoleKey(): string {
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!isConfiguredValue(serviceRoleKey)) {
    throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY environment variable.");
  }
  return serviceRoleKey.trim();
}
