import { z } from "zod";
import { getSiteUrl } from "@/lib/metadata";
import {
  PUSH_BODY_MAX_LENGTH,
  PUSH_TITLE_MAX_LENGTH,
  type PushAudience,
} from "@/lib/push/topics";

const CANONICAL_VALIDATION_ORIGIN = "https://rccgmzp.com";

/**
 * Validates and normalizes a relative same-origin parish path (e.g. "/events", "/sermons/grace").
 * Rejects external URLs, protocol-relative URLs ("//..."), backslashes, schemes, and control chars.
 */
export function normalizeSafeParishPath(
  rawPath: string | null | undefined
): string | null {
  if (typeof rawPath !== "string") return null;
  const trimmed = rawPath.trim();
  if (!trimmed || trimmed.length > 240) return null;
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return null;
  if (trimmed.includes("\\")) return null;
  if (/[\u0000-\u001f\u007f\s]/.test(trimmed)) return null;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) return null;

  try {
    const parsed = new URL(trimmed, CANONICAL_VALIDATION_ORIGIN);
    if (parsed.origin !== CANONICAL_VALIDATION_ORIGIN) return null;
    if (parsed.username || parsed.password) return null;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return null;
  }
}

/**
 * Resolves a validated relative parish path to an absolute canonical same-origin URL.
 */
export function buildCanonicalPushUrl(
  rawPath: string | null | undefined
): string | null {
  const safePath = normalizeSafeParishPath(rawPath);
  if (!safePath) return null;

  const siteUrl = getSiteUrl();
  const resolved = new URL(safePath, siteUrl);
  if (resolved.origin !== siteUrl.origin) {
    return null;
  }
  return resolved.toString();
}

const audienceValues: [PushAudience, ...PushAudience[]] = [
  "all",
  "daily_devotional",
  "sermons",
  "events",
  "announcements",
];

export const broadcastNotificationSchema = z.object({
  topic: z.enum(audienceValues, {
    message: "Select a valid notification audience.",
  }),
  title: z
    .string()
    .trim()
    .min(3, "Notification title must be at least 3 characters.")
    .max(
      PUSH_TITLE_MAX_LENGTH,
      `Notification title cannot exceed ${PUSH_TITLE_MAX_LENGTH} characters.`
    ),
  body: z
    .string()
    .trim()
    .min(5, "Notification message must be at least 5 characters.")
    .max(
      PUSH_BODY_MAX_LENGTH,
      `Notification message cannot exceed ${PUSH_BODY_MAX_LENGTH} characters.`
    ),
  target_path: z
    .string()
    .trim()
    .transform((val, ctx) => {
      const normalized = normalizeSafeParishPath(val);
      if (!normalized) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            "Destination must be a safe parish path starting with / (e.g. /sermons or /events).",
        });
        return z.NEVER;
      }
      return normalized;
    }),
});

export type BroadcastNotificationInput = z.infer<
  typeof broadcastNotificationSchema
>;
