import "server-only";

import { headers } from "next/headers";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSupabasePublicEnv } from "@/lib/supabase/env";
import { extractClientIpFromHeaders, hashClientIp } from "./rate-limit-helpers";

export interface RateLimitResult {
  allowed: boolean;
  skipped: boolean;
}

function getConfiguredRateLimitSalt(): string | null {
  const raw = process.env.RATE_LIMIT_SALT?.trim();
  if (
    !raw ||
    raw.length < 16 ||
    raw.startsWith("your-") ||
    raw.includes("replace-with-")
  ) {
    return null;
  }
  return raw;
}

/**
 * Enforces sliding-window public submission rate limiting via PostgreSQL
 * `public.check_rate_limit(p_bucket, p_ip_hash, p_limit, p_window_seconds)`.
 * Gracefully skips when Supabase or `RATE_LIMIT_SALT` env vars are unconfigured.
 */
export async function enforcePublicRateLimit(
  bucket: string,
  limit = 5,
  windowSeconds = 900
): Promise<RateLimitResult> {
  const publicEnv = getSupabasePublicEnv();
  const salt = getConfiguredRateLimitSalt();

  if (!publicEnv || !salt) {
    return { allowed: true, skipped: true };
  }

  let adminClient;
  try {
    adminClient = createSupabaseAdminClient();
  } catch {
    return { allowed: true, skipped: true };
  }

  const headerStore = await headers();
  const clientIp = extractClientIpFromHeaders(headerStore);
  const ipHash = hashClientIp(clientIp, salt);

  const { data, error } = await adminClient.rpc("check_rate_limit", {
    p_bucket: bucket,
    p_ip_hash: ipHash,
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });

  if (error) {
    console.error("[rate-limit] check_rate_limit RPC failed:", error.message);
    return { allowed: true, skipped: true };
  }

  return { allowed: Boolean(data), skipped: false };
}
