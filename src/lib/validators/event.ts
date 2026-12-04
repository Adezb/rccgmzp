import { z } from "zod";
import { slugifyText } from "@/lib/validators/sermon";

const LOCAL_DT_REGEX = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;
const TZ_OFFSET_REGEX = /(?:Z|[+-]\d{2}:\d{2})$/i;

/**
 * Normalizes a datetime-local value (assumed Africa/Lagos UTC+1) or ISO timestamp
 * into an explicit-offset ISO 8601 string, or null if empty/invalid.
 */
export function normalizeLagosDateTimeToIso(
  raw: string | null | undefined
): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const localMatch = LOCAL_DT_REGEX.exec(trimmed);
  if (localMatch) {
    const [, yearStr, monthStr, dayStr, hourStr, minStr, secStr] = localMatch;
    if (!yearStr || !monthStr || !dayStr || !hourStr || !minStr) return null;

    const year = Number(yearStr);
    const month = Number(monthStr);
    const day = Number(dayStr);
    const hour = Number(hourStr);
    const minute = Number(minStr);
    const second = Number(secStr ?? "0");

    if (
      month < 1 ||
      month > 12 ||
      day < 1 ||
      day > 31 ||
      hour > 23 ||
      minute > 59 ||
      second > 59
    ) {
      return null;
    }

    const iso = `${yearStr}-${monthStr}-${dayStr}T${hourStr}:${minStr}:${secStr ?? "00"}+01:00`;
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return null;

    // Ensure calendar date didn't roll over (e.g. Feb 30 -> Mar 2).
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Lagos",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(parsed);
    const y = Number(parts.find((p) => p.type === "year")?.value);
    const m = Number(parts.find((p) => p.type === "month")?.value);
    const d = Number(parts.find((p) => p.type === "day")?.value);
    if (y !== year || m !== month || d !== day) return null;

    return iso;
  }

  if (TZ_OFFSET_REGEX.test(trimmed)) {
    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
  }

  return null;
}

/**
 * Formats an ISO timestamp into YYYY-MM-DDTHH:mm in Africa/Lagos for <input type="datetime-local">.
 */
export function toLagosDateTimeLocalInput(
  iso: string | null | undefined
): string {
  if (!iso) return "";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "";

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(parsed);

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

/**
 * Formats an event timestamp clearly in West Africa Time (Africa/Lagos).
 */
export function formatLagosEventDateTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;

  const formatted = new Intl.DateTimeFormat("en-NG", {
    timeZone: "Africa/Lagos",
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(parsed);

  return `${formatted} WAT`;
}

const optionalTrimmed = z.preprocess((val) => {
  if (typeof val !== "string") return null;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : null;
}, z.string().nullable());

const optionalFlyerUrl = optionalTrimmed.refine(
  (val) => {
    if (val === null) return true;
    try {
      const u = new URL(val);
      return u.protocol === "https:";
    } catch {
      return false;
    }
  },
  { message: "Flyer image URL must be a valid HTTPS URL." }
);

export const eventFormSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, "Event title must be at least 3 characters.")
      .max(180, "Event title cannot exceed 180 characters."),
    slug: z
      .preprocess(
        (val) => (typeof val === "string" ? slugifyText(val) : ""),
        z.string().max(120)
      )
      .optional(),
    theme: optionalTrimmed.refine(
      (val) => val === null || val.length <= 180,
      { message: "Program theme cannot exceed 180 characters." }
    ),
    description: z
      .string()
      .trim()
      .min(10, "Event description must be at least 10 characters.")
      .max(5000, "Event description cannot exceed 5000 characters."),
    start_at: z.string().trim().min(1, "Start date and time are required."),
    end_at: optionalTrimmed,
    location: z
      .string()
      .trim()
      .min(2, "Event location is required.")
      .max(180, "Location cannot exceed 180 characters."),
    flyer_image_url: optionalFlyerUrl,
    is_featured: z.boolean().default(false),
    is_published: z.boolean().default(false),
  })
  .transform((data, ctx) => {
    const normalizedStart = normalizeLagosDateTimeToIso(data.start_at);
    if (!normalizedStart) {
      ctx.addIssue({
        code: "custom",
        path: ["start_at"],
        message: "Please provide a valid start date and time.",
      });
      return z.NEVER;
    }

    let normalizedEnd: string | null = null;
    if (data.end_at !== null) {
      normalizedEnd = normalizeLagosDateTimeToIso(data.end_at);
      if (!normalizedEnd) {
        ctx.addIssue({
          code: "custom",
          path: ["end_at"],
          message: "Please provide a valid end date and time.",
        });
        return z.NEVER;
      }
      if (Date.parse(normalizedEnd) < Date.parse(normalizedStart)) {
        ctx.addIssue({
          code: "custom",
          path: ["end_at"],
          message: "End date/time must be after start date/time.",
        });
        return z.NEVER;
      }
    }

    return {
      ...data,
      start_at: normalizedStart,
      end_at: normalizedEnd,
    };
  });

export type EventFormValues = z.infer<typeof eventFormSchema>;
