import { z } from "zod";

export const MZP_VISITOR_COOKIE_NAME = "mzp_vid";
export const MZP_VISITOR_COOKIE_MAX_AGE = 60 * 60 * 24 * 365; // 1 year

export const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const amenReactionSchema = z.object({
  targetType: z.enum(["sermon", "testimony"]),
  targetId: z.string().uuid("Invalid item identifier."),
});

export type AmenReactionInput = z.infer<typeof amenReactionSchema>;
export type AmenTargetType = AmenReactionInput["targetType"];

export function isValidVisitorId(
  value: string | null | undefined
): value is string {
  return typeof value === "string" && UUID_V4_REGEX.test(value.trim());
}

export interface SecureCookieContext {
  vercelEnv?: string;
  nodeEnv?: string;
  protocol?: string;
  forwardedProto?: string | null;
  host?: string | null;
}

function normalizeHostname(rawHost: string | null | undefined): string {
  const trimmed = rawHost?.trim().toLowerCase() ?? "";
  if (!trimmed) return "";

  // Handle bracketed IPv6 literal, e.g. "[::1]:3070" -> "::1"
  if (trimmed.startsWith("[")) {
    const closeIdx = trimmed.indexOf("]");
    if (closeIdx > 1) {
      return trimmed.slice(1, closeIdx);
    }
    return trimmed.slice(1);
  }

  // Handle bare IPv6 literal "::1" (more than one colon, no brackets)
  const colonCount = (trimmed.match(/:/g) ?? []).length;
  if (colonCount > 1) {
    return trimmed;
  }

  // Handle hostname:port, e.g. "localhost:3070" -> "localhost"
  return trimmed.split(":")[0] ?? "";
}

/**
 * Deterministic `Secure` flag rule for the anonymous `mzp_vid` cookie:
 * - Always `true` on Vercel (`VERCEL=1`).
 * - Always `false` outside production (local `next dev`).
 * - In non-Vercel production, `true` whenever HTTPS is detected OR the host
 *   is not a local loopback address (`localhost`, `127.0.0.1`, `::1`), ensuring
 *   production always enforces `Secure` while local HTTP Playwright runs keep `mzp_vid`.
 */
export function shouldUseSecureVisitorCookie({
  vercelEnv,
  nodeEnv,
  protocol,
  forwardedProto,
  host,
}: SecureCookieContext): boolean {
  if (vercelEnv === "1") {
    return true;
  }

  if (nodeEnv !== "production") {
    return false;
  }

  const firstForwardedProto =
    forwardedProto?.split(",")[0]?.trim().toLowerCase() ?? "";
  const isHttps =
    firstForwardedProto === "https" ||
    protocol?.trim().toLowerCase() === "https:";

  const hostname = normalizeHostname(host);
  const isLoopback =
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "::1";

  return isHttps || !isLoopback;
}
