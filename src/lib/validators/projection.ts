import { z } from "zod";

export const PROJECTION_MODES = [
  "fullscreen",
  "lower_third",
  "logo",
  "blank",
] as const;

export const PROJECTION_LANGUAGES = ["en", "yo"] as const;
export const SLIDE_TYPES = ["title", "stanza", "chorus", "notice"] as const;
export const QR_OVERLAYS = ["none", "hymns", "give", "testimonies"] as const;
export const FONT_SCALES = ["normal", "large", "xlarge"] as const;

export const projectionModeSchema = z.enum(PROJECTION_MODES);
export const projectionLanguageSchema = z.enum(PROJECTION_LANGUAGES);
export const slideTypeSchema = z.enum(SLIDE_TYPES);
export const qrOverlaySchema = z.enum(QR_OVERLAYS);
export const fontScaleSchema = z.enum(FONT_SCALES);

export const customNoticeSchema = z.object({
  heading: z
    .string()
    .trim()
    .min(1, "Notice heading is required.")
    .max(120, "Heading must be 120 characters or fewer."),
  body: z
    .string()
    .trim()
    .min(1, "Notice body is required.")
    .max(500, "Notice text must be 500 characters or fewer."),
  reference: z
    .union([z.string(), z.null(), z.undefined()])
    .transform((val) => {
      if (typeof val !== "string") return null;
      const trimmed = val.trim();
      return trimmed.length > 0 ? trimmed : null;
    })
    .pipe(z.string().max(120).nullable())
    .optional(),
});

export const projectionStatePatchSchema = z.object({
  mode: projectionModeSchema,
  active_hymn_number: z.number().int().min(1).max(9999).nullable(),
  language: projectionLanguageSchema,
  slide_type: slideTypeSchema,
  stanza_index: z.number().int().min(0).max(99),
  custom_notice: customNoticeSchema.nullable(),
  qr_overlay: qrOverlaySchema,
  font_scale: fontScaleSchema,
  queue: z.array(z.number().int().min(1).max(9999)).max(50),
  revision: z.number().int().nonnegative(),
});

export type ProjectionStatePatch = z.infer<typeof projectionStatePatchSchema>;
