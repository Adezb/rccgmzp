import { z } from "zod";
import {
  extractPlainTextFromRichText,
  parseSerializedRichTextJson,
  RICH_TEXT_MAX_BYTES,
  type RichTextDoc,
  validateAndNormalizeRichTextDoc,
} from "@/lib/word/rich-text";

const YOUTUBE_ID_REGEX = /^[A-Za-z0-9_-]{6,20}$/;

/**
 * Extracts a YouTube video ID from standard watch, short, embed, live, or shorts URLs.
 */
export function parseYouTubeVideoId(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
  if (host === "youtu.be") {
    const candidate = parsed.pathname.split("/").filter(Boolean)[0] ?? "";
    return YOUTUBE_ID_REGEX.test(candidate) ? candidate : null;
  }

  if (
    host === "youtube.com" ||
    host === "m.youtube.com" ||
    host === "youtube-nocookie.com"
  ) {
    const vParam = parsed.searchParams.get("v");
    if (vParam && YOUTUBE_ID_REGEX.test(vParam)) {
      return vParam;
    }

    const segments = parsed.pathname.split("/").filter(Boolean);
    const prefix = segments[0];
    const candidate = segments[1] ?? "";
    if (
      (prefix === "embed" || prefix === "live" || prefix === "shorts") &&
      YOUTUBE_ID_REGEX.test(candidate)
    ) {
      return candidate;
    }
  }

  return null;
}

/**
 * Converts a valid YouTube URL to a privacy-enhanced youtube-nocookie.com embed URL.
 */
export function toYouTubeNoCookieEmbedUrl(
  rawUrl: string | null | undefined
): string | null {
  if (!rawUrl) return null;
  const videoId = parseYouTubeVideoId(rawUrl);
  if (!videoId) return null;
  return `https://www.youtube-nocookie.com/embed/${videoId}`;
}

/**
 * Normalizes a string into a URL-safe kebab-case slug.
 */
export function slugifyText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
}

const optionalTrimmed = z.preprocess((val) => {
  if (typeof val !== "string") return null;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : null;
}, z.string().nullable());

const optionalUuid = z.preprocess((val) => {
  if (typeof val !== "string") return undefined;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}, z.string().uuid("Please select a valid content segment.").optional());

const optionalCoverUrl = optionalTrimmed.refine(
  (val) => {
    if (val === null) return true;
    if (val.startsWith("/images/")) return true;
    try {
      const u = new URL(val);
      return u.protocol === "https:";
    } catch {
      return false;
    }
  },
  { message: "Cover image URL must be an HTTPS URL." }
);

const optionalAudioUrl = optionalTrimmed.refine(
  (val) => {
    if (val === null) return true;
    try {
      const u = new URL(val);
      return u.protocol === "https:";
    } catch {
      return false;
    }
  },
  { message: "Audio MP3 URL must be an HTTPS URL." }
);

const optionalYouTubeUrl = optionalTrimmed.refine(
  (val) => val === null || parseYouTubeVideoId(val) !== null,
  {
    message:
      "Please provide a valid YouTube link (e.g. https://youtu.be/... or https://www.youtube.com/watch?v=...).",
  }
);

const optionalScriptureReference = optionalTrimmed.refine(
  (val) => val === null || val.length <= 140,
  { message: "Scripture reference cannot exceed 140 characters." }
);

const optionalMemoryVerse = optionalTrimmed.refine(
  (val) => val === null || val.length <= 500,
  { message: "Memory verse cannot exceed 500 characters." }
);

const optionalAttribution = optionalTrimmed.refine(
  (val) => val === null || val.length <= 160,
  { message: "Attribution cannot exceed 160 characters." }
);

const optionalLinkedHymnNumber = z.preprocess(
  (val) => {
    if (val === undefined || val === null) return null;
    if (typeof val === "string") {
      const trimmed = val.trim();
      if (trimmed.length === 0) return null;
      if (/^\d+$/.test(trimmed)) {
        return Number.parseInt(trimmed, 10);
      }
      return trimmed;
    }
    return val;
  },
  z
    .number({
      invalid_type_error: "Attached hymn must be a valid hymn number.",
    })
    .int("Attached hymn must be a whole hymn number.")
    .min(1, "Attached hymn number must be at least 1.")
    .max(9999, "Attached hymn number cannot exceed 9999.")
    .nullable()
);

const rawSermonFormSchema = z.object({
  segment_id: optionalUuid,
  title: z
    .string()
    .trim()
    .min(3, "Title must be at least 3 characters.")
    .max(180, "Title cannot exceed 180 characters."),
  slug: z
    .preprocess(
      (val) => (typeof val === "string" ? slugifyText(val) : ""),
      z.string().max(120)
    )
    .optional(),
  preacher: z
    .string()
    .trim()
    .min(2, "Preacher / Author name is required.")
    .max(120, "Preacher / Author name cannot exceed 120 characters."),
  scripture_reference: optionalScriptureReference,
  memory_verse: optionalMemoryVerse,
  attribution: optionalAttribution,
  linked_hymn_number: optionalLinkedHymnNumber,
  sermon_date: z
    .string()
    .trim()
    .regex(
      /^\d{4}-\d{2}-\d{2}$/,
      "Please choose a valid date (YYYY-MM-DD)."
    ),
  devotional_text: z.preprocess(
    (val) => (typeof val === "string" ? val.trim() : ""),
    z.string()
  ),
  content_json: z.unknown().optional(),
  youtube_url: optionalYouTubeUrl,
  cover_image_url: optionalCoverUrl,
  audio_mp3_url: optionalAudioUrl,
  is_published: z.boolean().default(false),
});

export interface ValidatedSermonFormValues {
  segment_id?: string;
  title: string;
  slug?: string;
  preacher: string;
  scripture_reference: string | null;
  memory_verse: string | null;
  attribution: string | null;
  linked_hymn_number: number | null;
  sermon_date: string;
  devotional_text: string;
  content_json: RichTextDoc | null;
  youtube_url: string | null;
  cover_image_url: string | null;
  audio_mp3_url: string | null;
  is_published: boolean;
}

export const sermonFormSchema = rawSermonFormSchema.transform(
  (data, ctx): ValidatedSermonFormValues => {
    let normalizedDoc: RichTextDoc | null = null;
    let hasContentInput = false;

    if (
      data.content_json !== undefined &&
      data.content_json !== null &&
      data.content_json !== ""
    ) {
      hasContentInput = true;
      if (typeof data.content_json === "string") {
        const trimmed = data.content_json.trim();
        if (trimmed.length > 0) {
          const parsed = parseSerializedRichTextJson(trimmed);
          if (!parsed.ok) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ["content_json"],
              message: parsed.error,
            });
            return z.NEVER;
          }
          normalizedDoc = parsed.doc;
        }
      } else {
        let serialized: string;
        try {
          serialized = JSON.stringify(data.content_json);
        } catch {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["content_json"],
            message: "Invalid rich-text JSON payload.",
          });
          return z.NEVER;
        }
        if (
          typeof serialized !== "string" ||
          new TextEncoder().encode(serialized).length > RICH_TEXT_MAX_BYTES
        ) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["content_json"],
            message: "Rich-text content exceeds the 200 KB maximum size.",
          });
          return z.NEVER;
        }
        const parsed = validateAndNormalizeRichTextDoc(data.content_json);
        if (!parsed.ok) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["content_json"],
            message: parsed.error,
          });
          return z.NEVER;
        }
        normalizedDoc = parsed.doc;
      }
    }

    const effectivePlainText = normalizedDoc
      ? extractPlainTextFromRichText(normalizedDoc)
      : data.devotional_text;

    if (effectivePlainText.length < 20) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["devotional_text"],
        message: "Devotional / sermon notes must be at least 20 characters.",
      });
      if (hasContentInput) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["content_json"],
          message: "Devotional / sermon notes must be at least 20 characters.",
        });
      }
      return z.NEVER;
    }

    return {
      segment_id: data.segment_id,
      title: data.title,
      slug: data.slug,
      preacher: data.preacher,
      scripture_reference: data.scripture_reference,
      memory_verse: data.memory_verse,
      attribution: data.attribution,
      linked_hymn_number: data.linked_hymn_number,
      sermon_date: data.sermon_date,
      devotional_text: effectivePlainText,
      content_json: normalizedDoc,
      youtube_url: data.youtube_url,
      cover_image_url: data.cover_image_url,
      audio_mp3_url: data.audio_mp3_url,
      is_published: data.is_published,
    };
  }
);

export type SermonFormValues = ValidatedSermonFormValues;
