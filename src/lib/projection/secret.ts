import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { DEFAULT_PROJECTION_TOPIC } from "@/lib/projection/channel";

/**
 * Returns the configured optional OBS projection secret, or null if unset.
 */
export function getProjectionChannelSecret(): string | null {
  const raw = process.env.PROJECTION_CHANNEL_SECRET?.trim();
  return raw && raw.length > 0 ? raw : null;
}

/**
 * Derives an unguessable Realtime Broadcast topic when PROJECTION_CHANNEL_SECRET is set,
 * or returns the default topic when secret protection is not enabled.
 */
export function getServerProjectionTopic(): string {
  const secret = getProjectionChannelSecret();
  if (!secret) {
    return DEFAULT_PROJECTION_TOPIC;
  }
  const digest = createHmac("sha256", secret)
    .update("rccgmzp-live-projection-v1")
    .digest("hex")
    .slice(0, 16);
  return `${DEFAULT_PROJECTION_TOPIC}:${digest}`;
}

/**
 * Constant-time check validating the ?k=<secret> query parameter against PROJECTION_CHANNEL_SECRET.
 */
export function verifyProjectionAccessKey(providedKey: string | undefined): boolean {
  const secret = getProjectionChannelSecret();
  if (!secret) {
    return true;
  }
  if (!providedKey) {
    return false;
  }

  const expectedBuf = Buffer.from(secret, "utf8");
  const providedBuf = Buffer.from(providedKey.trim(), "utf8");
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return timingSafeEqual(expectedBuf, providedBuf);
}

/**
 * Builds the OBS Browser Source path, automatically appending ?k=<secret> when configured.
 */
export function getObsProjectionPath(): string {
  const secret = getProjectionChannelSecret();
  if (!secret) {
    return "/project/live";
  }
  return `/project/live?k=${encodeURIComponent(secret)}`;
}
