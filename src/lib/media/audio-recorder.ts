import {
  normalizeAudioMimeType,
  type CanonicalAudioMime,
} from "@/lib/validators/testimony-audio";

export interface AudioRecorderCandidate {
  mimeType: string;
  normalizedMime: CanonicalAudioMime;
  extension: string;
}

/**
 * Cross-platform priority list ordered for optimal spoken-voice compression
 * across Chrome / Edge / Android Chrome (WebM Opus), iOS / macOS Safari (AAC MP4),
 * and Firefox fallback (Ogg Opus).
 */
export const AUDIO_RECORDER_CANDIDATES: readonly AudioRecorderCandidate[] = [
  {
    mimeType: "audio/webm;codecs=opus",
    normalizedMime: "audio/webm",
    extension: ".webm",
  },
  {
    mimeType: "audio/webm",
    normalizedMime: "audio/webm",
    extension: ".webm",
  },
  {
    mimeType: "audio/mp4;codecs=mp4a.40.2",
    normalizedMime: "audio/mp4",
    extension: ".m4a",
  },
  {
    mimeType: "audio/mp4",
    normalizedMime: "audio/mp4",
    extension: ".m4a",
  },
  {
    mimeType: "audio/ogg;codecs=opus",
    normalizedMime: "audio/ogg",
    extension: ".ogg",
  },
];

/**
 * Selects the best supported MediaRecorder MIME candidate using either an injected
 * tester (for unit tests) or the browser's `MediaRecorder.isTypeSupported`.
 */
export function pickSupportedAudioMimeType(
  isTypeSupported?: (mime: string) => boolean
): AudioRecorderCandidate | null {
  const tester =
    isTypeSupported ??
    (typeof MediaRecorder !== "undefined" &&
    typeof MediaRecorder.isTypeSupported === "function"
      ? (mime: string) => {
          try {
            return MediaRecorder.isTypeSupported(mime);
          } catch {
            return false;
          }
        }
      : null);

  if (!tester) {
    return null;
  }

  for (const candidate of AUDIO_RECORDER_CANDIDATES) {
    if (tester(candidate.mimeType)) {
      return candidate;
    }
  }

  return null;
}

/**
 * Resolves the canonical audio MIME for a finished `MediaRecorder` blob.
 * Handles iOS Safari quirks where `blob.type` is empty or reported as `video/mp4`
 * on audio-only recordings by falling back to the negotiated MIME type.
 */
export function resolveRecordedAudioMimeType(
  rawBlobType: string | null | undefined,
  negotiatedMimeType: string | null | undefined
): CanonicalAudioMime | null {
  const strippedBlobType =
    typeof rawBlobType === "string"
      ? (rawBlobType.split(";")[0]?.trim().toLowerCase() ?? "")
      : "";

  if (strippedBlobType === "video/mp4") {
    return "audio/mp4";
  }

  if (strippedBlobType === "video/webm") {
    return "audio/webm";
  }

  if (strippedBlobType) {
    const fromBlob = normalizeAudioMimeType(strippedBlobType);
    if (fromBlob) {
      return fromBlob;
    }
  }

  return normalizeAudioMimeType(negotiatedMimeType);
}

/**
 * Reads an audio file's real duration in seconds via an off-DOM `<audio preload="metadata">` element.
 * Handles Chromium's WebM `Infinity` duration quirk via a clamped seek fallback and always
 * revokes the temporary object URL and clears timers cleanly.
 */
export function probeAudioFileDuration(
  file: File | Blob,
  timeoutMs = 6000
): Promise<number | null> {
  if (typeof document === "undefined" || typeof URL === "undefined") {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const audio = document.createElement("audio");
    audio.preload = "metadata";

    let settled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let triedInfinitySeek = false;

    const finish = (value: number | null) => {
      if (settled) return;
      settled = true;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      audio.removeEventListener("loadedmetadata", handleLoadedMetadata);
      audio.removeEventListener("durationchange", handleDurationChange);
      audio.removeEventListener("error", handleError);
      try {
        audio.pause();
        audio.removeAttribute("src");
        audio.load();
      } catch {
        // Ignore teardown errors across browsers.
      }
      URL.revokeObjectURL(objectUrl);
      resolve(
        value !== null && Number.isFinite(value) && value > 0
          ? Math.round(value)
          : null
      );
    };

    const handleDurationChange = () => {
      if (
        triedInfinitySeek &&
        Number.isFinite(audio.duration) &&
        audio.duration > 0
      ) {
        finish(audio.duration);
      }
    };

    const handleLoadedMetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        finish(audio.duration);
        return;
      }

      if (audio.duration === Number.POSITIVE_INFINITY && !triedInfinitySeek) {
        triedInfinitySeek = true;
        try {
          audio.currentTime = 1e101;
          return;
        } catch {
          finish(null);
          return;
        }
      }

      finish(null);
    };

    const handleError = () => finish(null);

    audio.addEventListener("loadedmetadata", handleLoadedMetadata);
    audio.addEventListener("durationchange", handleDurationChange);
    audio.addEventListener("error", handleError);

    timer = setTimeout(() => finish(null), timeoutMs);
    audio.src = objectUrl;
  });
}
