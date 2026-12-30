import { z } from "zod";

export const TESTIMONY_AUDIO_BUCKET = "testimony-audio";
export const TESTIMONY_AUDIO_MAX_BYTES = 3_145_728; // 3 MB ceiling
export const TESTIMONY_AUDIO_SOFT_STOP_BYTES = 3_093_299; // ~2.95 MB live recorder guard
export const TESTIMONY_AUDIO_MAX_RECORD_SECONDS = 180;
export const TESTIMONY_AUDIO_MAX_ALLOWED_SECONDS = 185; // 5s encoder rounding buffer
export const TESTIMONY_PULPIT_SUMMARY_MAX_LENGTH = 1500;

export const TESTIMONY_SUBMISSION_TYPES = [
  "written",
  "audio",
  "both",
] as const;

export type TestimonySubmissionType =
  (typeof TESTIMONY_SUBMISSION_TYPES)[number];

export const AUDIO_STORAGE_PATH_REGEX =
  /^audio\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webm|m4a|mp4|mp3|ogg|wav|aac)$/;

export const CANONICAL_AUDIO_MIME_TYPES = [
  "audio/webm",
  "audio/mp4",
  "audio/mpeg",
  "audio/ogg",
  "audio/x-m4a",
  "audio/aac",
  "audio/wav",
] as const;

export type CanonicalAudioMime = (typeof CANONICAL_AUDIO_MIME_TYPES)[number];

const MIME_ALIASES: ReadonlyMap<string, CanonicalAudioMime> = new Map([
  ["audio/webm", "audio/webm"],
  ["video/webm", "audio/webm"],
  ["audio/mp4", "audio/mp4"],
  ["video/mp4", "audio/mp4"],
  ["audio/m4a", "audio/mp4"],
  ["audio/x-m4a", "audio/mp4"],
  ["audio/mpeg", "audio/mpeg"],
  ["audio/mp3", "audio/mpeg"],
  ["audio/x-mp3", "audio/mpeg"],
  ["audio/ogg", "audio/ogg"],
  ["audio/x-ogg", "audio/ogg"],
  ["application/ogg", "audio/ogg"],
  ["audio/aac", "audio/aac"],
  ["audio/x-aac", "audio/aac"],
  ["audio/wav", "audio/wav"],
  ["audio/wave", "audio/wav"],
  ["audio/x-wav", "audio/wav"],
]);

const EXTENSION_TO_MIME: ReadonlyMap<string, CanonicalAudioMime> = new Map([
  [".webm", "audio/webm"],
  [".m4a", "audio/mp4"],
  [".mp4", "audio/mp4"],
  [".mp3", "audio/mpeg"],
  [".ogg", "audio/ogg"],
  [".oga", "audio/ogg"],
  [".wav", "audio/wav"],
  [".aac", "audio/aac"],
]);

const MIME_TO_EXTENSION: Record<CanonicalAudioMime, string> = {
  "audio/webm": ".webm",
  "audio/mp4": ".m4a",
  "audio/x-m4a": ".m4a",
  "audio/mpeg": ".mp3",
  "audio/ogg": ".ogg",
  "audio/aac": ".aac",
  "audio/wav": ".wav",
};

const MIME_COMPATIBLE_EXTENSIONS: Record<
  CanonicalAudioMime,
  readonly string[]
> = {
  "audio/webm": [".webm"],
  "audio/mp4": [".m4a", ".mp4"],
  "audio/x-m4a": [".m4a", ".mp4"],
  "audio/mpeg": [".mp3"],
  "audio/ogg": [".ogg"],
  "audio/aac": [".aac"],
  "audio/wav": [".wav"],
};

const MIME_DISPLAY_LABELS: Record<CanonicalAudioMime, string> = {
  "audio/webm": "WEBM",
  "audio/mp4": "M4A",
  "audio/x-m4a": "M4A",
  "audio/mpeg": "MP3",
  "audio/ogg": "OGG",
  "audio/aac": "AAC",
  "audio/wav": "WAV",
};

function extractLowerExtension(filename: string | null | undefined): string {
  if (!filename) return "";
  const base = filename.split(/[\\/]/).pop() ?? "";
  const dotIdx = base.lastIndexOf(".");
  if (dotIdx <= 0) return "";
  return base.slice(dotIdx).trim().toLowerCase();
}

/**
 * Strips codec parameters (e.g. `audio/webm;codecs=opus` -> `audio/webm`),
 * maps common browser/OS aliases (including Safari's `video/mp4` on audio-only
 * captures), and falls back to filename extension when the OS leaves MIME empty.
 */
export function normalizeAudioMimeType(
  rawMime: string | null | undefined,
  filename?: string | null
): CanonicalAudioMime | null {
  const baseMime =
    typeof rawMime === "string"
      ? (rawMime.split(";")[0]?.trim().toLowerCase() ?? "")
      : "";

  if (baseMime) {
    const mapped = MIME_ALIASES.get(baseMime);
    if (mapped) {
      return mapped;
    }
    if (baseMime !== "application/octet-stream") {
      return null;
    }
  }

  const ext = extractLowerExtension(filename);
  const fromExt = ext ? EXTENSION_TO_MIME.get(ext) : undefined;
  if (fromExt) {
    return fromExt;
  }

  return null;
}

export function getExtensionForAudioMime(mime: CanonicalAudioMime): string {
  return MIME_TO_EXTENSION[mime];
}

/**
 * Verifies that a normalized audio MIME matches the file extension in a
 * validated `testimony-audio` storage path (accepting both `.m4a` and `.mp4` for `audio/mp4`).
 */
export function isAudioMimeCompatibleWithPath(
  normalizedMime: CanonicalAudioMime,
  storagePath: string
): boolean {
  if (!AUDIO_STORAGE_PATH_REGEX.test(storagePath)) {
    return false;
  }
  const ext = extractLowerExtension(storagePath);
  return MIME_COMPATIBLE_EXTENSIONS[normalizedMime].includes(ext);
}

export function formatAudioDuration(seconds: number | null | undefined): string {
  if (
    typeof seconds !== "number" ||
    !Number.isFinite(seconds) ||
    seconds < 0
  ) {
    return "00:00";
  }
  const clamped = Math.floor(seconds);
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function formatAudioBytes(bytes: number | null | undefined): string {
  if (typeof bytes !== "number" || !Number.isFinite(bytes) || bytes <= 0) {
    return "0 KB";
  }
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatAudioMimeLabel(mime: string | null | undefined): string {
  const normalized = normalizeAudioMimeType(mime);
  if (!normalized) {
    return "AUDIO";
  }
  return MIME_DISPLAY_LABELS[normalized];
}

export const audioTestimonySignSchema = z
  .object({
    contentType: z
      .string()
      .trim()
      .max(160, "Audio format header is invalid."),
    filename: z.string().trim().max(200).optional(),
    sizeBytes: z
      .number()
      .int("File size must be a whole number of bytes.")
      .min(1, "Audio recording cannot be empty.")
      .max(
        TESTIMONY_AUDIO_MAX_BYTES,
        "Audio file must be 3 MB or smaller. Please record a shorter clip or choose a smaller file."
      ),
    durationSeconds: z
      .number()
      .int("Duration must be a whole number of seconds.")
      .min(1, "Audio recording must be at least 1 second long.")
      .max(
        TESTIMONY_AUDIO_MAX_ALLOWED_SECONDS,
        "Audio testimony must be 3 minutes (180 seconds) or shorter."
      ),
    website_hp: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    const normalized = normalizeAudioMimeType(data.contentType, data.filename);
    if (!normalized) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["contentType"],
        message:
          "Unsupported audio format. Please upload MP3, M4A, MP4, WebM, OGG, WAV, or AAC.",
      });
    }
  })
  .transform((data) => {
    const normalizedMimeType = normalizeAudioMimeType(
      data.contentType,
      data.filename
    )!;
    return {
      normalizedMimeType,
      extension: getExtensionForAudioMime(normalizedMimeType),
      sizeBytes: data.sizeBytes,
      durationSeconds: data.durationSeconds,
      website_hp: data.website_hp ?? "",
    };
  });

export type AudioTestimonySignInput = z.infer<typeof audioTestimonySignSchema>;

export const pulpitSummarySchema = z
  .string()
  .trim()
  .max(
    TESTIMONY_PULPIT_SUMMARY_MAX_LENGTH,
    `Pulpit summary must not exceed ${TESTIMONY_PULPIT_SUMMARY_MAX_LENGTH.toLocaleString()} characters.`
  )
  .transform((value) => (value.length > 0 ? value : null));
