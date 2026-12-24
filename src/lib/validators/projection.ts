import { z } from "zod";
import { CHURCH_ANTHEM_SLIDE_COUNT } from "@/lib/projection/church-anthem";
import {
  MAX_CUSTOM_SLIDES,
  resolveCustomSlideImageBackdrop,
  resolveCustomSlideImageFit,
} from "@/lib/projection/slides";

export const PROJECTION_MEDIA_BUCKET = "projection-media";
export const SLIDE_IMAGE_MAX_BYTES = 5_242_880; // 5 MB
export const VIDEO_ANNOUNCEMENT_MAX_BYTES = 47_185_920; // 45 MB

export const SLIDE_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export const VIDEO_ANNOUNCEMENT_MIME_TYPES = [
  "video/mp4",
  "video/webm",
] as const;

export const SLIDE_STORAGE_PATH_REGEX = /^slides\/[a-zA-Z0-9._-]+$/;
export const VIDEO_STORAGE_PATH_REGEX = /^videos\/[a-zA-Z0-9._-]+$/;

export const PROJECTION_MODES = [
  "fullscreen",
  "lower_third",
  "logo",
  "blank",
] as const;

export const PROJECTION_LANGUAGES = ["en", "yo"] as const;
export const SLIDE_TYPES = [
  "title",
  "stanza",
  "chorus",
  "notice",
  "custom",
  "video",
  "anthem",
] as const;
export const QR_OVERLAYS = [
  "none",
  "hymns",
  "give",
  "testimonies",
  "welcome",
] as const;
export const FONT_SCALES = ["normal", "large", "xlarge", "xxlarge"] as const;

export const CUSTOM_SLIDE_CHROME_STYLES = [
  "branded_header",
  "clean_banner",
  "image_only",
] as const;

export const CUSTOM_SLIDE_BACKGROUND_PRESETS = [
  "navy_classic",
  "royal_gold",
  "worship_violet",
  "dawn_amber",
  "charcoal_dark",
] as const;

export const CUSTOM_SLIDE_IMAGE_FITS = ["contain", "cover"] as const;
export const CUSTOM_SLIDE_IMAGE_BACKDROPS = [
  "ambient_blur",
  "preset",
  "black",
] as const;

export const VIDEO_PLAYBACK_STATUSES = ["idle", "playing", "paused"] as const;

export const projectionModeSchema = z.enum(PROJECTION_MODES);
export const projectionLanguageSchema = z.enum(PROJECTION_LANGUAGES);
export const slideTypeSchema = z.enum(SLIDE_TYPES);
export const qrOverlaySchema = z.enum(QR_OVERLAYS);
export const fontScaleSchema = z.enum(FONT_SCALES);

/**
 * Validates that a persisted media public URL strictly points to this project's
 * `projection-media` public bucket for the exact declared storage path.
 */
export function isValidProjectionMediaPublicUrl(
  url: string,
  expectedStoragePath: string,
  supabaseBaseUrl?: string
): boolean {
  const configuredBase = (
    supabaseBaseUrl ?? process.env.NEXT_PUBLIC_SUPABASE_URL
  )
    ?.trim()
    .replace(/\/+$/, "");

  const expectedSuffix = `/storage/v1/object/public/${PROJECTION_MEDIA_BUCKET}/${expectedStoragePath}`;

  if (configuredBase) {
    return url === `${configuredBase}${expectedSuffix}`;
  }

  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "https:" &&
      parsed.hostname.endsWith(".supabase.co") &&
      parsed.pathname === expectedSuffix &&
      !parsed.search &&
      !parsed.hash
    );
  } catch {
    return false;
  }
}

function optionalTrimmedString(maxLen: number, label: string) {
  return z
    .union([z.string(), z.null(), z.undefined()])
    .transform((val) => {
      if (typeof val !== "string") return null;
      const trimmed = val.trim();
      return trimmed.length > 0 ? trimmed : null;
    })
    .pipe(
      z
        .string()
        .max(maxLen, `${label} must be ${maxLen} characters or fewer.`)
        .nullable()
    );
}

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

export const customSlideSchema = z
  .object({
    id: z.string().trim().min(1, "Slide ID is required.").max(64),
    kicker: optionalTrimmedString(80, "Kicker"),
    heading: optionalTrimmedString(140, "Heading"),
    body: optionalTrimmedString(800, "Body text"),
    footer_badge: optionalTrimmedString(80, "Footer badge"),
    chrome_style: z.enum(CUSTOM_SLIDE_CHROME_STYLES),
    background_preset: z.enum(CUSTOM_SLIDE_BACKGROUND_PRESETS),
    background_image_url: optionalTrimmedString(500, "Background URL"),
    background_storage_path: optionalTrimmedString(
      200,
      "Background storage path"
    ),
    scrim_opacity: z.number().int().min(0).max(85).default(55),
    image_fit: z.enum(CUSTOM_SLIDE_IMAGE_FITS).optional(),
    image_backdrop: z.enum(CUSTOM_SLIDE_IMAGE_BACKDROPS).optional(),
  })
  .superRefine((slide, ctx) => {
    const hasUrl = slide.background_image_url !== null;
    const hasPath = slide.background_storage_path !== null;

    if (hasUrl !== hasPath) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["background_image_url"],
        message:
          "Background image URL and storage path must both be provided together.",
      });
    }

    if (hasUrl && hasPath) {
      if (!SLIDE_STORAGE_PATH_REGEX.test(slide.background_storage_path!)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["background_storage_path"],
          message: "Background storage path must live under slides/.",
        });
      } else if (
        !isValidProjectionMediaPublicUrl(
          slide.background_image_url!,
          slide.background_storage_path!
        )
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["background_image_url"],
          message:
            "Background image URL must belong to this project's projection-media bucket.",
        });
      }
    }

    if (slide.chrome_style === "image_only") {
      if (!hasUrl || !hasPath) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["background_image_url"],
          message:
            "Image Only slides require an uploaded background graphic.",
        });
      }
    } else if (
      slide.kicker === null &&
      slide.heading === null &&
      slide.body === null &&
      !hasUrl
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["heading"],
        message:
          "Provide a heading, kicker, body text, or background image for this slide.",
      });
    }
  })
  .transform((slide) => ({
    ...slide,
    image_fit: resolveCustomSlideImageFit(slide),
    image_backdrop: resolveCustomSlideImageBackdrop(slide),
  }));

export const videoAnnouncementSchema = z
  .object({
    url: z.string().trim().min(1).max(500),
    storage_path: z
      .string()
      .trim()
      .regex(
        VIDEO_STORAGE_PATH_REGEX,
        "Video storage path must live under videos/."
      ),
    title: z.string().trim().min(1, "Video title is required.").max(140),
    size_bytes: z.number().int().min(1).max(VIDEO_ANNOUNCEMENT_MAX_BYTES),
    uploaded_at: z.string().trim().min(1).max(64),
    playback_status: z.enum(VIDEO_PLAYBACK_STATUSES),
    seek_time: z.number().finite().min(0).max(86_400),
    command_seq: z.number().int().nonnegative(),
    muted: z.boolean(),
  })
  .superRefine((video, ctx) => {
    if (!isValidProjectionMediaPublicUrl(video.url, video.storage_path)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["url"],
        message:
          "Video URL must belong to this project's projection-media bucket.",
      });
    }
  });

export const projectionStatePatchSchema = z
  .object({
    mode: projectionModeSchema,
    active_hymn_number: z.number().int().min(1).max(9999).nullable(),
    language: projectionLanguageSchema,
    slide_type: slideTypeSchema,
    stanza_index: z.number().int().min(0).max(99),
    custom_notice: customNoticeSchema.nullable(),
    custom_slides: z
      .array(customSlideSchema)
      .max(MAX_CUSTOM_SLIDES, `Maximum ${MAX_CUSTOM_SLIDES} service slides allowed.`)
      .default([]),
    active_custom_slide_id: z
      .union([z.string(), z.null(), z.undefined()])
      .transform((val) => {
        if (typeof val !== "string") return null;
        const trimmed = val.trim();
        return trimmed.length > 0 ? trimmed : null;
      })
      .pipe(z.string().max(64).nullable())
      .default(null),
    video_announcement: videoAnnouncementSchema.nullable().default(null),
    qr_overlay: qrOverlaySchema,
    font_scale: fontScaleSchema,
    queue: z.array(z.number().int().min(1).max(9999)).max(50),
    revision: z.number().int().nonnegative(),
  })
  .superRefine((val, ctx) => {
    if (
      val.slide_type === "anthem" &&
      val.stanza_index >= CHURCH_ANTHEM_SLIDE_COUNT
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["stanza_index"],
        message: `Church Anthem slide index must be between 0 and ${CHURCH_ANTHEM_SLIDE_COUNT - 1}.`,
      });
    }
  });

export type ProjectionStatePatch = z.infer<typeof projectionStatePatchSchema>;

export const presenterMediaSignSchema = z
  .object({
    kind: z.enum(["slide_image", "announcement_video"]),
    filename: z.string().trim().min(1, "Filename is required.").max(160),
    contentType: z.string().trim().min(1, "Content type is required.").max(80),
    sizeBytes: z.number().int().positive("File cannot be empty."),
  })
  .superRefine((val, ctx) => {
    const normalizedType = val.contentType.toLowerCase();
    if (val.kind === "slide_image") {
      if (
        !(SLIDE_IMAGE_MIME_TYPES as ReadonlyArray<string>).includes(
          normalizedType
        )
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["contentType"],
          message:
            "Slide backgrounds must be JPG, PNG, or WebP images.",
        });
      }
      if (val.sizeBytes > SLIDE_IMAGE_MAX_BYTES) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["sizeBytes"],
          message: "Slide background image must be 5 MB or smaller.",
        });
      }
    } else {
      if (
        !(VIDEO_ANNOUNCEMENT_MIME_TYPES as ReadonlyArray<string>).includes(
          normalizedType
        )
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["contentType"],
          message: "Video announcements must be MP4 or WebM videos.",
        });
      }
      if (val.sizeBytes > VIDEO_ANNOUNCEMENT_MAX_BYTES) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["sizeBytes"],
          message: "Video announcement must be 45 MB or smaller.",
        });
      }
    }
  });

export const presenterMediaDeleteSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("delete_video"),
  }),
  z.object({
    action: z.literal("delete_slide_image"),
    storagePath: z
      .string()
      .trim()
      .regex(
        SLIDE_STORAGE_PATH_REGEX,
        "Slide image storage path must live under slides/."
      ),
  }),
  z.object({
    action: z.literal("end_service_reset"),
  }),
]);
