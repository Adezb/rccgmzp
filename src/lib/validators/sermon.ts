import { z } from "zod";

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

  if (host === "youtube.com" || host === "m.youtube.com" || host === "youtube-nocookie.com") {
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
  { message: "Please provide a valid YouTube link (e.g. https://youtu.be/... or https://www.youtube.com/watch?v=...)." }
);

export const sermonFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "Sermon title must be at least 3 characters.")
    .max(180, "Sermon title cannot exceed 180 characters."),
  slug: z
    .preprocess(
      (val) => (typeof val === "string" ? slugifyText(val) : ""),
      z.string().max(120)
    )
    .optional(),
  preacher: z
    .string()
    .trim()
    .min(2, "Preacher name is required.")
    .max(120, "Preacher name cannot exceed 120 characters."),
  scripture_reference: z
    .string()
    .trim()
    .min(2, "Scripture reference is required.")
    .max(120, "Scripture reference cannot exceed 120 characters."),
  sermon_date: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Please choose a valid sermon date (YYYY-MM-DD)."),
  devotional_text: z
    .string()
    .trim()
    .min(20, "Devotional text must be at least 20 characters."),
  youtube_url: optionalYouTubeUrl,
  cover_image_url: optionalCoverUrl,
  audio_mp3_url: optionalAudioUrl,
  is_published: z.boolean().default(false),
});

export type SermonFormValues = z.infer<typeof sermonFormSchema>;
