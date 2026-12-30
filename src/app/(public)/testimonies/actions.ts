"use server";

import { sendTestimonyNotificationEmail } from "@/lib/email/resend";
import { enforcePublicRateLimit } from "@/lib/security/rate-limit";
import { isHoneypotTriggered } from "@/lib/security/rate-limit-helpers";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { testimonyFormSchema } from "@/lib/validators/testimony";
import {
  AUDIO_STORAGE_PATH_REGEX,
  isAudioMimeCompatibleWithPath,
  normalizeAudioMimeType,
  TESTIMONY_AUDIO_BUCKET,
  TESTIMONY_AUDIO_MAX_BYTES,
  type CanonicalAudioMime,
  type TestimonySubmissionType,
} from "@/lib/validators/testimony-audio";

export type TestimonySubmissionStatus = "idle" | "success" | "error";

export interface TestimonyFormDraftValues {
  author_name: string;
  author_email: string;
  author_phone: string;
  category: string;
  title: string;
  body: string;
  submission_type: TestimonySubmissionType;
  audio_storage_path: string;
  audio_mime_type: string;
  audio_duration_seconds: string;
  audio_size_bytes: string;
  is_anonymous: boolean;
  consent_read_in_service: boolean;
  consent_publish_online: boolean;
  audio_public_consent: boolean;
}

export interface TestimonyActionState {
  status: TestimonySubmissionStatus;
  submissionCount?: number;
  message?: string;
  fieldErrors?: Partial<Record<string, string[]>>;
  values?: TestimonyFormDraftValues;
}

type VerifiedAudioObject =
  | { ok: true; sizeBytes: number; mimeType: CanonicalAudioMime }
  | { ok: false; error: string };

async function verifyUploadedTestimonyAudio(
  storagePath: string
): Promise<VerifiedAudioObject> {
  if (!AUDIO_STORAGE_PATH_REGEX.test(storagePath)) {
    return {
      ok: false,
      error: "Invalid audio upload path. Please re-record or upload again.",
    };
  }

  let adminClient: ReturnType<typeof createSupabaseAdminClient>;
  try {
    adminClient = createSupabaseAdminClient();
  } catch {
    return {
      ok: false,
      error:
        "Voice testimony verification is temporarily unavailable. Please try again shortly.",
    };
  }

  const { data: infoData, error: infoError } = await adminClient.storage
    .from(TESTIMONY_AUDIO_BUCKET)
    .info(storagePath);

  if (infoError || !infoData || infoData.isDeleteMarker) {
    return {
      ok: false,
      error:
        "We could not verify your uploaded audio recording. Please upload it again.",
    };
  }

  const rawSize =
    typeof infoData.size === "number"
      ? infoData.size
      : typeof infoData.metadata?.size === "number"
        ? infoData.metadata.size
        : 0;

  if (
    !Number.isFinite(rawSize) ||
    rawSize < 1 ||
    rawSize > TESTIMONY_AUDIO_MAX_BYTES
  ) {
    return {
      ok: false,
      error: "Uploaded audio file must be between 1 byte and 3 MB.",
    };
  }

  const rawMime =
    typeof infoData.contentType === "string" && infoData.contentType.trim()
      ? infoData.contentType
      : typeof infoData.metadata?.mimetype === "string"
        ? infoData.metadata.mimetype
        : null;

  const normalizedStoredMime = normalizeAudioMimeType(rawMime, storagePath);
  if (
    !normalizedStoredMime ||
    !isAudioMimeCompatibleWithPath(normalizedStoredMime, storagePath)
  ) {
    return {
      ok: false,
      error:
        "Uploaded audio file format could not be verified. Please upload MP3, M4A, MP4, WebM, OGG, WAV, or AAC.",
    };
  }

  return {
    ok: true,
    sizeBytes: Math.trunc(rawSize),
    mimeType: normalizedStoredMime,
  };
}

export async function submitTestimonyAction(
  prevState: TestimonyActionState,
  formData: FormData
): Promise<TestimonyActionState> {
  const nextCount = (prevState.submissionCount ?? 0) + 1;

  // Silent neutral success when AT-hidden honeypot is filled so bots cannot probe validation.
  if (isHoneypotTriggered(formData.get("website_hp"))) {
    return {
      status: "success",
      submissionCount: nextCount,
      message:
        "Thank you for sharing what the Lord has done. Your testimony has been received by the Parish Pastorate.",
    };
  }

  const rawSubmissionType = String(formData.get("submission_type") ?? "written")
    .trim()
    .toLowerCase();
  const rawBody = String(formData.get("body") ?? "");
  const effectiveSubmissionType: TestimonySubmissionType =
    rawSubmissionType === "audio" || rawSubmissionType === "both"
      ? rawBody.trim().length > 0
        ? "both"
        : "audio"
      : "written";

  const rawValues: TestimonyFormDraftValues = {
    author_name: String(formData.get("author_name") ?? ""),
    author_email: String(formData.get("author_email") ?? ""),
    author_phone: String(formData.get("author_phone") ?? ""),
    category: String(formData.get("category") ?? ""),
    title: String(formData.get("title") ?? ""),
    body: rawBody,
    submission_type: effectiveSubmissionType,
    audio_storage_path: String(formData.get("audio_storage_path") ?? ""),
    audio_mime_type: String(formData.get("audio_mime_type") ?? ""),
    audio_duration_seconds: String(
      formData.get("audio_duration_seconds") ?? ""
    ),
    audio_size_bytes: String(formData.get("audio_size_bytes") ?? ""),
    is_anonymous: formData.get("is_anonymous") === "on",
    consent_read_in_service: formData.get("consent_read_in_service") === "on",
    consent_publish_online: formData.get("consent_publish_online") === "on",
    audio_public_consent: formData.get("audio_public_consent") === "on",
  };

  const parsed = testimonyFormSchema.safeParse({
    ...rawValues,
    body:
      effectiveSubmissionType === "audio" && rawBody.trim().length === 0
        ? null
        : rawBody,
    audio_storage_path: rawValues.audio_storage_path || null,
    audio_mime_type: rawValues.audio_mime_type || null,
    audio_duration_seconds: rawValues.audio_duration_seconds || null,
    audio_size_bytes: rawValues.audio_size_bytes || null,
  });

  if (!parsed.success) {
    return {
      status: "error",
      submissionCount: nextCount,
      message: "Please review the highlighted fields before submitting.",
      fieldErrors: parsed.error.flatten().fieldErrors,
      values: rawValues,
    };
  }

  // Production fail-closed guard matching /api/testimonies/audio/sign and /welcome
  const rateLimit = await enforcePublicRateLimit("testimony", 5, 900);
  const rateLimitUnavailableInProd =
    process.env.NODE_ENV === "production" && Boolean(rateLimit.skipped);
  if (!rateLimit.allowed || rateLimitUnavailableInProd) {
    return {
      status: "error",
      submissionCount: nextCount,
      message:
        rateLimit.misconfigured || rateLimitUnavailableInProd
          ? "Testimony submissions are temporarily unavailable right now. Please try again shortly."
          : "Too many submissions were received from this network recently. Please wait a few minutes before trying again.",
      values: rawValues,
    };
  }

  let verifiedAudio: {
    storagePath: string;
    mimeType: CanonicalAudioMime;
    sizeBytes: number;
    durationSeconds: number;
  } | null = null;

  if (
    parsed.data.submission_type === "audio" ||
    parsed.data.submission_type === "both"
  ) {
    const storagePath = parsed.data.audio_storage_path;
    const durationSeconds = parsed.data.audio_duration_seconds;
    if (!storagePath || !durationSeconds) {
      return {
        status: "error",
        submissionCount: nextCount,
        message: "Please record or upload your voice testimony before submitting.",
        values: rawValues,
      };
    }

    const verification = await verifyUploadedTestimonyAudio(storagePath);
    if (!verification.ok) {
      return {
        status: "error",
        submissionCount: nextCount,
        message: verification.error,
        values: rawValues,
      };
    }

    verifiedAudio = {
      storagePath,
      mimeType: verification.mimeType,
      sizeBytes: verification.sizeBytes,
      durationSeconds,
    };
  }

  const supabase = createSupabasePublicClient();
  if (!supabase) {
    return {
      status: "error",
      submissionCount: nextCount,
      message:
        "Testimony submissions are temporarily unavailable until parish backend configuration is completed.",
      values: rawValues,
    };
  }

  // ADR-0002: `anon` has INSERT-only privileges on `testimonies`; never chain `.select()`.
  const { error } = await supabase.from("testimonies").insert({
    author_name: parsed.data.author_name,
    author_email: parsed.data.author_email,
    author_phone: parsed.data.author_phone,
    category: parsed.data.category,
    title: parsed.data.title,
    body: parsed.data.body,
    submission_type: parsed.data.submission_type,
    audio_storage_path: verifiedAudio ? verifiedAudio.storagePath : null,
    audio_mime_type: verifiedAudio ? verifiedAudio.mimeType : null,
    audio_duration_seconds: verifiedAudio
      ? verifiedAudio.durationSeconds
      : null,
    audio_size_bytes: verifiedAudio ? verifiedAudio.sizeBytes : null,
    audio_public_consent: verifiedAudio
      ? parsed.data.audio_public_consent
      : false,
    is_anonymous: parsed.data.is_anonymous,
    consent_read_in_service: parsed.data.consent_read_in_service,
    consent_publish_online: parsed.data.consent_publish_online,
    status: "pending",
    is_read_in_service: false,
  });

  if (error) {
    if (error.code === "23505") {
      return {
        status: "error",
        submissionCount: nextCount,
        message:
          "This voice recording was already submitted. Please record or upload a fresh file before submitting again.",
        values: {
          ...rawValues,
          audio_storage_path: "",
          audio_mime_type: "",
          audio_duration_seconds: "",
          audio_size_bytes: "",
        },
      };
    }
    console.error("[testimony] anon insert failed:", error.message);
    return {
      status: "error",
      submissionCount: nextCount,
      message:
        "We could not submit your testimony right now. Please try again in a moment.",
      values: rawValues,
    };
  }

  // Non-blocking Resend pastoral alert (never exposes signed audio URLs or rejects on error/timeout)
  await sendTestimonyNotificationEmail({
    author_name: parsed.data.author_name,
    author_email: parsed.data.author_email,
    author_phone: parsed.data.author_phone,
    category: parsed.data.category,
    title: parsed.data.title,
    body: parsed.data.body,
    submission_type: parsed.data.submission_type,
    audio_duration_seconds: verifiedAudio
      ? verifiedAudio.durationSeconds
      : null,
    audio_public_consent: verifiedAudio
      ? parsed.data.audio_public_consent
      : false,
    is_anonymous: parsed.data.is_anonymous,
    consent_read_in_service: parsed.data.consent_read_in_service,
    consent_publish_online: parsed.data.consent_publish_online,
  });

  return {
    status: "success",
    submissionCount: nextCount,
    message: parsed.data.consent_publish_online
      ? verifiedAudio
        ? parsed.data.audio_public_consent
          ? "Praise the Lord! Your voice testimony has been submitted for pastoral review before appearing online."
          : "Praise the Lord! Your voice testimony has been received. Your recording remains private to pastors while an approved summary may be shared online."
        : "Praise the Lord! Your testimony has been submitted and will appear online once reviewed by the Pastorate."
      : "Praise the Lord! Your testimony has been received confidentially for our Sunday Thanksgiving Service.",
  };
}
