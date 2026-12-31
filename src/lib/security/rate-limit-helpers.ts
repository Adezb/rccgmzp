import { createHmac } from "node:crypto";

export interface HeaderLookup {
  get(name: string): string | null;
}

/**
 * Computes a deterministic, salted HMAC-SHA256 digest of a client IP address
 * so raw visitor IP addresses are never stored in `private.rate_limits`.
 */
export function hashClientIp(ip: string, salt: string): string {
  const cleanSalt = salt.trim();
  if (!cleanSalt) {
    throw new Error("RATE_LIMIT_SALT must be non-empty when hashing client IPs.");
  }

  const normalizedIp = ip.trim().toLowerCase() || "unknown";
  return createHmac("sha256", cleanSalt).update(normalizedIp).digest("hex");
}

/**
 * Computes a domain-separated HMAC-SHA256 digest of an anonymous visitor cookie ID
 * so raw visitor IDs are never stored in `public.amen_reactions` and voter hashes
 * never collide with rate-limit IP hashes.
 */
export function hashVoterIdentity(visitorId: string, salt: string): string {
  const cleanSalt = salt.trim();
  if (!cleanSalt) {
    throw new Error("Salt must be non-empty when hashing voter identities.");
  }

  const normalizedVisitorId = visitorId.trim().toLowerCase();
  if (!normalizedVisitorId) {
    throw new Error("Visitor ID must be non-empty when hashing voter identities.");
  }

  return createHmac("sha256", cleanSalt)
    .update(`amen:${normalizedVisitorId}`)
    .digest("hex");
}

/**
 * Extracts the originating client IP address from reverse-proxy request headers.
 */
export function extractClientIpFromHeaders(headersList: HeaderLookup): string {
  const realIp = headersList.get("x-real-ip")?.trim();
  if (realIp) {
    return realIp;
  }

  const forwardedFor = headersList.get("x-forwarded-for");
  if (forwardedFor) {
    const firstHop = forwardedFor
      .split(",")
      .map((part) => part.trim())
      .find(Boolean);
    if (firstHop) {
      return firstHop;
    }
  }

  const cfIp = headersList.get("cf-connecting-ip")?.trim();
  if (cfIp) {
    return cfIp;
  }

  return "unknown";
}

/**
 * Detects whether an assistive-technology-hidden honeypot field (`website_hp`)
 * was populated by an automated submission bot.
 */
export function isHoneypotTriggered(
  value: FormDataEntryValue | string | null | undefined
): boolean {
  if (value == null) {
    return false;
  }

  if (typeof value === "string") {
    return value.trim().length > 0;
  }

  // Non-string values (e.g., unexpected uploaded File in a text honeypot) indicate automation.
  return true;
}
