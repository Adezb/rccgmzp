import { z } from "zod";
import {
  AUDIO_STORAGE_PATH_REGEX,
  isAudioMimeCompatibleWithPath,
  normalizeAudioMimeType,
  TESTIMONY_AUDIO_MAX_ALLOWED_SECONDS,
  TESTIMONY_AUDIO_MAX_BYTES,
  TESTIMONY_SUBMISSION_TYPES,
} from "@/lib/validators/testimony-audio";

/**
 * Canonical testimony categories enforced by Postgres CHECK constraint in 0001_initial_schema.sql.
 */
export const TESTIMONY_CATEGORIES = [
  "Healing",
  "Provision",
  "Deliverance",
  "Career & Academics",
  "Family & Marriage",
  "Salvation",
  "Thanksgiving",
] as const;

export type TestimonyCategory = (typeof TESTIMONY_CATEGORIES)[number];

export function isTestimonyCategory(value: string): value is TestimonyCategory {
  return (TESTIMONY_CATEGORIES as readonly string[]).includes(value);
}

const optionalTrimmedString = (maxLength: number) =>
  z
    .string()
    .trim()
    .max(maxLength, `Must not exceed ${maxLength} characters.`)
    .optional()
    .nullable()
    .transform((value) => (value && value.length > 0 ? value : null));

const optionalEmailField = z
  .string()
  .trim()
  .max(160, "Email address must not exceed 160 characters.")
  .optional()
  .nullable()
  .transform((value) => (value && value.length > 0 ? value : null))
  .refine(
    (value) => value === null || z.string().email().safeParse(value).success,
    { message: "Please provide a valid email address." }
  );

const optionalPositiveIntField = z
  .union([z.number(), z.string(), z.null(), z.undefined()])
  .transform((value) => {
    if (value === null || value === undefined) return null;
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (!trimmed) return null;
      const parsed = Number(trimmed);
      return Number.isFinite(parsed) ? parsed : Number.NaN;
    }
    return value;
  })
  .refine((value) => value === null || Number.isInteger(value), {
    message: "Must be a valid whole number.",
  });

export const testimonyFormSchema = z
  .object({
    author_name: z
      .string()
      .trim()
      .min(2, "Please provide your name (at least 2 characters).")
      .max(120, "Name must not exceed 120 characters."),
    author_email: optionalEmailField,
    author_phone: optionalTrimmedString(40),
    category: z.enum(TESTIMONY_CATEGORIES, {
      errorMap: () => ({ message: "Please choose a testimony category." }),
    }),
    title: z
      .string()
      .trim()
      .min(4, "Please add a short testimony headline (at least 4 characters).")
      .max(140, "Headline must not exceed 140 characters."),
    submission_type: z.enum(TESTIMONY_SUBMISSION_TYPES).default("written"),
    body: optionalTrimmedString(4000),
    audio_storage_path: optionalTrimmedString(200),
    audio_mime_type: optionalTrimmedString(160),
    audio_duration_seconds: optionalPositiveIntField,
    audio_size_bytes: optionalPositiveIntField,
    is_anonymous: z.boolean().default(false),
    consent_read_in_service: z.boolean().default(false),
    consent_publish_online: z.boolean().default(false),
    audio_public_consent: z.boolean().default(false),
  })
  .superRefine((data, ctx) => {
    if (!data.consent_read_in_service && !data.consent_publish_online) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["consent_read_in_service"],
        message:
          "Please select at least one permission (Sunday service reading or online publication).",
      });
    }

    if (data.submission_type === "written") {
      if (!data.body || data.body.length < 20) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["body"],
          message: "Please share a bit more detail (at least 20 characters).",
        });
      }

      if (
        data.audio_storage_path !== null ||
        data.audio_mime_type !== null ||
        data.audio_duration_seconds !== null ||
        data.audio_size_bytes !== null
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["audio_storage_path"],
          message:
            "Written testimonies cannot include an audio attachment. Switch to Record / Upload Voice Note.",
        });
      }

      if (data.audio_public_consent) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["audio_public_consent"],
          message: "Public voice consent applies only to voice testimonies.",
        });
      }
      return;
    }

    // Audio or Both submission
    if (
      !data.audio_storage_path ||
      !AUDIO_STORAGE_PATH_REGEX.test(data.audio_storage_path)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["audio_storage_path"],
        message: "Please record or upload a valid voice testimony before submitting.",
      });
    }

    const normalizedMime = normalizeAudioMimeType(data.audio_mime_type);
    if (!normalizedMime) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["audio_mime_type"],
        message:
          "Unsupported audio format. Please upload MP3, M4A, MP4, WebM, OGG, WAV, or AAC.",
      });
    } else if (
      data.audio_storage_path &&
      AUDIO_STORAGE_PATH_REGEX.test(data.audio_storage_path) &&
      !isAudioMimeCompatibleWithPath(normalizedMime, data.audio_storage_path)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["audio_mime_type"],
        message: "Audio file format does not match the uploaded file path.",
      });
    }

    if (
      data.audio_duration_seconds === null ||
      data.audio_duration_seconds < 1 ||
      data.audio_duration_seconds > TESTIMONY_AUDIO_MAX_ALLOWED_SECONDS
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["audio_duration_seconds"],
        message: "Audio testimony duration must be between 1 second and 3 minutes.",
      });
    }

    if (
      data.audio_size_bytes === null ||
      data.audio_size_bytes < 1 ||
      data.audio_size_bytes > TESTIMONY_AUDIO_MAX_BYTES
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["audio_size_bytes"],
        message: "Audio testimony file must be between 1 byte and 3 MB.",
      });
    }

    if (data.submission_type === "both" && (!data.body || data.body.length < 1)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["body"],
        message: "Please enter a short written note or clear the text field.",
      });
    }

    if (data.submission_type === "audio" && data.body !== null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["body"],
        message:
          "Audio-only testimonies must leave the written note empty, or submit as voice + written note.",
      });
    }

    if (data.audio_public_consent && !data.consent_publish_online) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["audio_public_consent"],
        message:
          "Enable 'Allow publishing on the parish website' before allowing public voice playback.",
      });
    }
  })
  .transform((data) => {
    const normalizedMime =
      data.submission_type === "written"
        ? null
        : normalizeAudioMimeType(data.audio_mime_type);
    return {
      ...data,
      audio_mime_type: normalizedMime,
      audio_duration_seconds:
        data.submission_type === "written"
          ? null
          : data.audio_duration_seconds,
      audio_size_bytes:
        data.submission_type === "written" ? null : data.audio_size_bytes,
      audio_storage_path:
        data.submission_type === "written" ? null : data.audio_storage_path,
      audio_public_consent:
        data.submission_type === "written" ? false : data.audio_public_consent,
      body: data.submission_type === "audio" ? null : data.body,
    };
  });

export type TestimonyFormValues = z.infer<typeof testimonyFormSchema>;

const lagosDateFormatter = new Intl.DateTimeFormat("en-NG", {
  dateStyle: "long",
  timeZone: "Africa/Lagos",
});

export function formatLagosTestimonyDate(isoString: string): string {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return isoString;
  }
  return lagosDateFormatter.format(parsed);
}
