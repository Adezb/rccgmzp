import { z } from "zod";
import { slugifyText } from "@/lib/validators/sermon";

const SEGMENT_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const optionalDescription = z.preprocess((val) => {
  if (typeof val !== "string") return null;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : null;
}, z.string().max(240, "Description cannot exceed 240 characters.").nullable());

export const wordSegmentBaseSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Segment name must be at least 2 characters.")
    .max(80, "Segment name cannot exceed 80 characters."),
  slug: z.preprocess(
    (val) => (typeof val === "string" ? slugifyText(val) : ""),
    z.string().max(60, "Slug cannot exceed 60 characters.")
  ),
  short_label: z
    .string()
    .trim()
    .min(2, "Tab label must be at least 2 characters.")
    .max(32, "Tab label cannot exceed 32 characters."),
  description: optionalDescription,
  sort_order: z.coerce
    .number()
    .int("Sort order must be a whole number.")
    .min(0, "Sort order cannot be negative.")
    .max(9999, "Sort order cannot exceed 9999."),
  is_active: z.boolean().default(true),
});

export function normalizeAndValidateSegmentSlug(
  name: string,
  rawSlug: string
): { ok: true; slug: string } | { ok: false; error: string } {
  const candidate = (rawSlug || slugifyText(name)).slice(0, 60).replace(/^-+|-+$/g, "");
  if (candidate.length < 2 || !SEGMENT_SLUG_REGEX.test(candidate)) {
    return {
      ok: false,
      error:
        "Slug must be at least 2 lowercase letters, numbers, or hyphens.",
    };
  }
  return { ok: true, slug: candidate };
}
