import "server-only";

import { headers } from "next/headers";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSupabasePublicEnv } from "@/lib/supabase/env";
import { extractClientIpFromHeaders, hashClientIp } from "./rate-limit-helpers";

export interface RateLimitResult {
  allowed: boolean;
  skipped: boolean;
  misconfigured?: boolean;
}

const DEV_ONLY_REACTION_SALT = "mzp-dev-only-amen-voter-salt-local";

export function getConfiguredRateLimitSalt(): string | null {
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
 * Resolves the HMAC secret used to hash anonymous `mzp_vid` reaction voters.
 * Fails closed (`null`) in production if `RATE_LIMIT_SALT` is missing or placeholder;
 * uses a deterministic dev-only fallback in non-production environments.
 */
export function resolveReactionVoterSecret(): string | null {
  const configured = getConfiguredRateLimitSalt();
  if (configured) {
    return configured;
  }
  if (process.env.NODE_ENV === "production") {
    return null;
  }
  return DEV_ONLY_REACTION_SALT;
}

/**
 * Enforces sliding-window public submission rate limiting via PostgreSQL
 * `public.check_rate_limit(p_bucket, p_ip_hash, p_limit, p_window_seconds)`.
 * Fails closed in production if `RATE_LIMIT_SALT` is missing or placeholder;
 * gracefully skips in non-production environments when unconfigured.
 */
export async function enforcePublicRateLimit(
  bucket: string,
  limit = 5,
  windowSeconds = 900
): Promise<RateLimitResult> {
  const publicEnv = getSupabasePublicEnv();
  const salt = getConfiguredRateLimitSalt();

  if (!salt) {
    if (process.env.NODE_ENV === "production") {
      console.error(
        "[rate-limit] RATE_LIMIT_SALT is missing or invalid in production; blocking unthrottled submission."
      );
      return { allowed: false, skipped: false, misconfigured: true };
    }
    return { allowed: true, skipped: true };
  }

  if (!publicEnv) {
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
