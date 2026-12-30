"use client";

import {
  AlertCircle,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Square,
  Trash2,
  Upload,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import { Button } from "@/components/ui/Button";
import {
  pickSupportedAudioMimeType,
  probeAudioFileDuration,
  resolveRecordedAudioMimeType,
} from "@/lib/media/audio-recorder";
import {
  formatAudioBytes,
  formatAudioDuration,
  formatAudioMimeLabel,
  getExtensionForAudioMime,
  normalizeAudioMimeType,
  TESTIMONY_AUDIO_MAX_ALLOWED_SECONDS,
  TESTIMONY_AUDIO_MAX_BYTES,
  TESTIMONY_AUDIO_MAX_RECORD_SECONDS,
  TESTIMONY_AUDIO_SOFT_STOP_BYTES,
  type CanonicalAudioMime,
} from "@/lib/validators/testimony-audio";

export interface SelectedTestimonyAudio {
  id: string;
  blob: Blob;
  filename: string;
  mimeType: CanonicalAudioMime;
  durationSeconds: number;
  sizeBytes: number;
  source: "recorded" | "uploaded";
}

interface AudioRecorderFieldProps {
  value: SelectedTestimonyAudio | null;
  onChange: (audio: SelectedTestimonyAudio | null) => void;
  onBusyChange?: (busy: { isRecording: boolean; isProbing: boolean }) => void;
  disabled?: boolean;
  isOnline?: boolean;
  uploadProgress: number | null;
  externalError?: string | null;
}

type RecorderPhase = "idle" | "recording" | "paused";

const ACCEPT_ATTR =
  "audio/mpeg,audio/mp4,audio/x-m4a,audio/webm,audio/ogg,audio/wav,audio/aac,.mp3,.m4a,.mp4,.webm,.ogg,.wav,.aac";

export function AudioRecorderField({
  value,
  onChange,
  onBusyChange,
  disabled = false,
  isOnline = true,
  uploadProgress,
  externalError,
}: AudioRecorderFieldProps) {
  const inputId = useId();
  const helpId = useId();
  const errorId = useId();

  const [phase, setPhase] = useState<RecorderPhase>("idle");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [recordedBytes, setRecordedBytes] = useState(0);
  const [localError, setLocalError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [canPause, setCanPause] = useState(false);
  const [recorderSupported, setRecorderSupported] = useState(true);
  const [probingFile, setProbingFile] = useState(false);
  const [requestingMic, setRequestingMic] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const chunkBytesRef = useRef(0);
  const negotiatedMimeRef = useRef<string | null>(null);
  const activeStartMsRef = useRef<number | null>(null);
  const accumulatedMsRef = useRef(0);
  const tickIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const stoppingRef = useRef(false);
  const discardedOnStopRef = useRef(false);
  const selectionSeqRef = useRef(0);
  const micRequestPendingRef = useRef(false);
  const micRequestGenRef = useRef(0);
  const probeGenRef = useRef(0);
  const onBusyChangeRef = useRef(onBusyChange);
  onBusyChangeRef.current = onBusyChange;

  const stopTickInterval = useCallback(() => {
    if (tickIntervalRef.current) {
      clearInterval(tickIntervalRef.current);
      tickIntervalRef.current = null;
    }
  }, []);

  const stopAllTracks = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      for (const track of stream.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore track teardown errors.
        }
      }
      streamRef.current = null;
    }
  }, []);

  const cleanupRecorderHard = useCallback(() => {
    micRequestGenRef.current += 1;
    micRequestPendingRef.current = false;
    probeGenRef.current += 1;
    stopTickInterval();
    discardedOnStopRef.current = true;
    const rec = recorderRef.current;
    recorderRef.current = null;
    if (rec && rec.state !== "inactive") {
      try {
        rec.stop();
      } catch {
        // Ignore stop errors during unmount/cleanup.
      }
    }
    stopAllTracks();
    chunksRef.current = [];
    chunkBytesRef.current = 0;
    activeStartMsRef.current = null;
    accumulatedMsRef.current = 0;
  }, [stopAllTracks, stopTickInterval]);

  // Notify parent form when recording, mic permission request, or file probing is active
  useEffect(() => {
    onBusyChangeRef.current?.({
      isRecording: phase !== "idle" || requestingMic,
      isProbing: probingFile,
    });
  }, [phase, requestingMic, probingFile]);

  useEffect(() => {
    return () => {
      onBusyChangeRef.current?.({ isRecording: false, isProbing: false });
    };
  }, []);

  // Feature-detect MediaRecorder + getUserMedia + Pause support on client mount
  useEffect(() => {
    const supported =
      typeof window !== "undefined" &&
      typeof navigator !== "undefined" &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      typeof MediaRecorder !== "undefined";
    setRecorderSupported(supported);
    setCanPause(
      supported &&
        typeof MediaRecorder.prototype.pause === "function" &&
        typeof MediaRecorder.prototype.resume === "function"
    );
  }, []);

  // Manage preview Object URL cleanly and revoke on replace/unmount
  useEffect(() => {
    if (!value) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(value.blob);
    setPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [value]);

  // Guaranteed hardware mic release on unmount and pagehide
  useEffect(() => {
    const handlePageHide = () => {
      cleanupRecorderHard();
    };
    window.addEventListener("pagehide", handlePageHide);
    return () => {
      window.removeEventListener("pagehide", handlePageHide);
      cleanupRecorderHard();
    };
  }, [cleanupRecorderHard]);

  const computeElapsedMs = useCallback(() => {
    if (activeStartMsRef.current === null) {
      return accumulatedMsRef.current;
    }
    return accumulatedMsRef.current + (performance.now() - activeStartMsRef.current);
  }, []);

  const stopRecording = useCallback(
    (autoReason?: string) => {
      const rec = recorderRef.current;
      if (!rec || rec.state === "inactive" || stoppingRef.current) {
        return;
      }
      stoppingRef.current = true;
      stopTickInterval();
      if (activeStartMsRef.current !== null) {
        accumulatedMsRef.current += performance.now() - activeStartMsRef.current;
        activeStartMsRef.current = null;
      }
      if (autoReason) {
        setAnnouncement(autoReason);
      }
      try {
        rec.stop();
      } catch {
        stopAllTracks();
        stoppingRef.current = false;
        setPhase("idle");
      }
    },
    [stopAllTracks, stopTickInterval]
  );

  async function handleStartRecording() {
    if (disabled || phase !== "idle" || micRequestPendingRef.current) return;

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setRecorderSupported(false);
      setLocalError(
        "Voice recording is not supported in this browser. Please upload an audio file or switch to Write Testimony."
      );
      return;
    }

    // Invalidate any in-flight file probe & guard getUserMedia synchronously
    probeGenRef.current += 1;
    setProbingFile(false);
    const requestGen = ++micRequestGenRef.current;
    micRequestPendingRef.current = true;
    setRequestingMic(true);

    setLocalError(null);
    onChange(null);
    discardedOnStopRef.current = false;
    stoppingRef.current = false;
    chunksRef.current = [];
    chunkBytesRef.current = 0;
    accumulatedMsRef.current = 0;
    setElapsedSeconds(0);
    setRecordedBytes(0);

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      if (requestGen === micRequestGenRef.current) {
        micRequestPendingRef.current = false;
        setRequestingMic(false);
        const errorName = err instanceof Error ? err.name : "";
        if (errorName === "NotAllowedError" || errorName === "PermissionDeniedError") {
          setLocalError(
            "Microphone access was denied. Allow microphone access in your browser settings, or upload an audio file instead."
          );
        } else if (errorName === "NotFoundError" || errorName === "DevicesNotFoundError") {
          setLocalError(
            "No microphone was found on this device. Please upload an audio file or switch to Write Testimony."
          );
        } else {
          setLocalError(
            "Could not start your microphone. Please check device permissions or upload an audio file instead."
          );
        }
      }
      return;
    }

    // If invalidated while awaiting permission (remove / tab switch / unmount), release mic immediately.
    if (requestGen !== micRequestGenRef.current) {
      for (const track of stream.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore teardown errors on stale stream.
        }
      }
      return;
    }

    micRequestPendingRef.current = false;
    setRequestingMic(false);
    streamRef.current = stream;

    const candidate = pickSupportedAudioMimeType();
    negotiatedMimeRef.current = candidate?.mimeType ?? null;

    let recorder: MediaRecorder;
    try {
      recorder = candidate
        ? new MediaRecorder(stream, {
            mimeType: candidate.mimeType,
            audioBitsPerSecond: 64_000,
          })
        : new MediaRecorder(stream, { audioBitsPerSecond: 64_000 });
    } catch {
      try {
        recorder = candidate
          ? new MediaRecorder(stream, { mimeType: candidate.mimeType })
          : new MediaRecorder(stream);
      } catch {
        stopAllTracks();
        setLocalError(
          "This browser could not initialize voice recording. Please upload an audio file instead."
        );
        return;
      }
    }

    recorderRef.current = recorder;

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        chunksRef.current.push(event.data);
        chunkBytesRef.current += event.data.size;
        setRecordedBytes(chunkBytesRef.current);

        if (chunkBytesRef.current >= TESTIMONY_AUDIO_SOFT_STOP_BYTES) {
          stopRecording(
            "Recording stopped automatically after reaching the 3 MB file size limit."
          );
        }
      }
    };

    recorder.onerror = () => {
      stopTickInterval();
      stopAllTracks();
      recorderRef.current = null;
      stoppingRef.current = false;
      setPhase("idle");
      setLocalError(
        "Recording encountered an error. Please try again or upload an audio file."
      );
    };

    recorder.onstop = () => {
      stopTickInterval();
      stopAllTracks();
      recorderRef.current = null;
      stoppingRef.current = false;
      setPhase("idle");

      if (discardedOnStopRef.current) {
        chunksRef.current = [];
        chunkBytesRef.current = 0;
        return;
      }

      const elapsedMs = computeElapsedMs();
      const rawDurationSeconds = Math.max(1, Math.round(elapsedMs / 1000));

      const rawBlobType =
        chunksRef.current[0]?.type || recorder.mimeType || "";
      const resolvedMime =
        resolveRecordedAudioMimeType(
          rawBlobType,
          negotiatedMimeRef.current
        ) ?? "audio/webm";

      const combinedBlob = new Blob(chunksRef.current, { type: resolvedMime });
      chunksRef.current = [];
      chunkBytesRef.current = 0;

      if (combinedBlob.size === 0) {
        setLocalError(
          "No audio was captured. Please check your microphone and record again."
        );
        return;
      }

      if (elapsedMs < 750) {
        setLocalError(
          "Recording was too short. Please share at least 1 second of audio."
        );
        return;
      }

      if (rawDurationSeconds > TESTIMONY_AUDIO_MAX_ALLOWED_SECONDS) {
        setLocalError(
          `Recording lasted ${formatAudioDuration(rawDurationSeconds)}, which exceeds the 3-minute limit. Please record a shorter testimony.`
        );
        return;
      }

      if (combinedBlob.size > TESTIMONY_AUDIO_MAX_BYTES) {
        setLocalError(
          `Recording exceeded the 3 MB limit (${formatAudioBytes(combinedBlob.size)}). Please record a slightly shorter message.`
        );
        return;
      }

      const ext = getExtensionForAudioMime(resolvedMime);
      selectionSeqRef.current += 1;
      onChange({
        id: `rec-${selectionSeqRef.current}-${Date.now()}`,
        blob: combinedBlob,
        filename: `voice-testimony${ext}`,
        mimeType: resolvedMime,
        durationSeconds: rawDurationSeconds,
        sizeBytes: combinedBlob.size,
        source: "recorded",
      });
      setAnnouncement(
        `Recording ready. Duration ${formatAudioDuration(rawDurationSeconds)}, size ${formatAudioBytes(combinedBlob.size)}.`
      );
    };

    try {
      recorder.start(1000);
    } catch {
      stopAllTracks();
      recorderRef.current = null;
      setLocalError(
        "Could not start recording. Please try again or upload an audio file."
      );
      return;
    }

    activeStartMsRef.current = performance.now();
    setPhase("recording");
    setAnnouncement("Recording started. Maximum length is 3 minutes.");

    tickIntervalRef.current = setInterval(() => {
      const currentMs = computeElapsedMs();
      const wholeSeconds = Math.min(
        TESTIMONY_AUDIO_MAX_RECORD_SECONDS,
        Math.floor(currentMs / 1000)
      );
      setElapsedSeconds(wholeSeconds);

      if (currentMs >= TESTIMONY_AUDIO_MAX_RECORD_SECONDS * 1000) {
        stopRecording("Recording stopped automatically at 3 minutes.");
      }
    }, 250);
  }

  function handlePauseResume() {
    const rec = recorderRef.current;
    if (!rec || !canPause) return;

    if (phase === "recording" && rec.state === "recording") {
      try {
        rec.pause();
        stopTickInterval();
        if (activeStartMsRef.current !== null) {
          accumulatedMsRef.current +=
            performance.now() - activeStartMsRef.current;
          activeStartMsRef.current = null;
        }
        setPhase("paused");
        setAnnouncement("Recording paused.");
      } catch {
        // Ignore unsupported pause state errors.
      }
    } else if (phase === "paused" && rec.state === "paused") {
      try {
        rec.resume();
        activeStartMsRef.current = performance.now();
        setPhase("recording");
        setAnnouncement("Recording resumed.");
        tickIntervalRef.current = setInterval(() => {
          const currentMs = computeElapsedMs();
          setElapsedSeconds(
            Math.min(
              TESTIMONY_AUDIO_MAX_RECORD_SECONDS,
              Math.floor(currentMs / 1000)
            )
          );
          if (currentMs >= TESTIMONY_AUDIO_MAX_RECORD_SECONDS * 1000) {
            stopRecording("Recording stopped automatically at 3 minutes.");
          }
        }, 250);
      } catch {
        // Ignore unsupported resume errors.
      }
    }
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setLocalError(null);

    const normalizedMime = normalizeAudioMimeType(file.type, file.name);
    if (!normalizedMime) {
      setLocalError(
        "Unsupported audio format. Please upload MP3, M4A, MP4, WebM, OGG, WAV, or AAC."
      );
      return;
    }

    if (file.size <= 0) {
      setLocalError("The selected audio file appears to be empty.");
      return;
    }

    if (file.size > TESTIMONY_AUDIO_MAX_BYTES) {
      setLocalError(
        `This file is ${formatAudioBytes(file.size)}, which exceeds our 3 MB limit. Please trim or compress the recording.`
      );
      return;
    }

    const probeGen = ++probeGenRef.current;
    setProbingFile(true);
    try {
      const duration = await probeAudioFileDuration(file);
      if (probeGen !== probeGenRef.current) {
        return;
      }
      if (duration === null || duration < 1) {
        setLocalError(
          "Could not verify the audio file duration. Please choose a valid MP3, M4A, WAV, WebM, or OGG recording."
        );
        return;
      }

      if (duration > TESTIMONY_AUDIO_MAX_ALLOWED_SECONDS) {
        setLocalError(
          `This recording is ${formatAudioDuration(duration)} long. Please keep voice testimonies within 3 minutes (03:00).`
        );
        return;
      }

      // Supersede any pending microphone permission request so submit is unblocked;
      // if getUserMedia resolves later, the stale generation check tears down its tracks.
      micRequestGenRef.current += 1;
      micRequestPendingRef.current = false;
      setRequestingMic(false);

      const ext = getExtensionForAudioMime(normalizedMime);
      const normalizedBlob =
        file.type === normalizedMime
          ? file
          : new Blob([file], { type: normalizedMime });
      selectionSeqRef.current += 1;
      onChange({
        id: `file-${selectionSeqRef.current}-${Date.now()}`,
        blob: normalizedBlob,
        filename: file.name || `voice-testimony${ext}`,
        mimeType: normalizedMime,
        durationSeconds: duration,
        sizeBytes: normalizedBlob.size,
        source: "uploaded",
      });
      setAnnouncement(
        `Audio file selected. Duration ${formatAudioDuration(duration)}, size ${formatAudioBytes(normalizedBlob.size)}.`
      );
    } finally {
      if (probeGen === probeGenRef.current) {
        setProbingFile(false);
      }
    }
  }

  function handleRemove() {
    cleanupRecorderHard();
    setRequestingMic(false);
    setProbingFile(false);
    setPhase("idle");
    setElapsedSeconds(0);
    setRecordedBytes(0);
    setLocalError(null);
    onChange(null);
    setAnnouncement("Voice recording removed.");
  }

  const displayedError = externalError || localError;
  const progressPercent = Math.min(
    100,
    Math.round((elapsedSeconds / TESTIMONY_AUDIO_MAX_RECORD_SECONDS) * 100)
  );
  const isBusyRecording = phase !== "idle";

  return (
    <div className="space-y-3 rounded-xl border border-[#0b1d3a]/20 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-sm font-bold text-[#0b1d3a]">
            Voice Testimony <span className="text-[#8b1e2d]">*</span>
          </p>
          <p id={helpId} className="mt-0.5 text-xs text-[#475569]">
            Up to 3 minutes &bull; Max 3 MB &bull; Record live or upload MP3,
            M4A, MP4, WebM, OGG, WAV, or AAC.
          </p>
        </div>
        {isBusyRecording ? (
          <span
            className="inline-flex items-center gap-2 rounded-full border border-[#8b1e2d]/30 bg-[#8b1e2d]/10 px-3 py-1 text-xs font-bold tabular-nums text-[#721623]"
          >
            <span
              aria-hidden="true"
              className={`size-2.5 rounded-full bg-[#8b1e2d] ${
                phase === "recording" ? "motion-safe:animate-pulse" : "opacity-60"
              }`}
            />
            <span>
              {phase === "paused" ? "PAUSED" : "REC"}{" "}
              {formatAudioDuration(elapsedSeconds)} / 03:00
            </span>
          </span>
        ) : null}
      </div>

      {/* Screen-reader transition announcements only (never per-second ticks) */}
      <div aria-live="polite" role="status" className="visually-hidden">
        {announcement}
      </div>

      {/* Active Recording Panel */}
      {isBusyRecording ? (
        <div className="space-y-3 rounded-xl border border-[#8b1e2d]/30 bg-[#fff8f8] p-3.5">
          <div
            role="progressbar"
            aria-label="Recording progress"
            aria-valuemin={0}
            aria-valuemax={TESTIMONY_AUDIO_MAX_RECORD_SECONDS}
            aria-valuenow={elapsedSeconds}
            className="h-2.5 w-full overflow-hidden rounded-full bg-[#0b1d3a]/12"
          >
            <div
              style={{ width: `${progressPercent}%` }}
              className="h-full bg-[#8b1e2d] transition-all duration-200"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-[#475569] tabular-nums">
            <span>
              {formatAudioDuration(elapsedSeconds)} elapsed (auto-stops at 03:00)
            </span>
            <span>{formatAudioBytes(recordedBytes)} / 3.00 MB</span>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="danger"
              size="md"
              onClick={() => stopRecording("Recording stopped. Preview ready.")}
              className="min-h-12 flex-1 sm:flex-none"
            >
              <Square className="size-4 fill-current" aria-hidden="true" />
              <span>Stop Recording</span>
            </Button>

            {canPause ? (
              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={handlePauseResume}
                className="min-h-12"
              >
                {phase === "paused" ? (
                  <>
                    <Play className="size-4" aria-hidden="true" />
                    <span>Resume</span>
                  </>
                ) : (
                  <>
                    <Pause className="size-4" aria-hidden="true" />
                    <span>Pause</span>
                  </>
                )}
              </Button>
            ) : null}

            <Button
              type="button"
              variant="ghost"
              size="md"
              onClick={handleRemove}
              className="min-h-12"
            >
              <span>Cancel</span>
            </Button>
          </div>
        </div>
      ) : null}

      {/* Idle: Record or Upload Picker */}
      {!isBusyRecording && !value ? (
        <div className="space-y-3">
          {!recorderSupported ? (
            <div className="flex items-start gap-2 rounded-lg border border-[#c59b27]/45 bg-[#f3e4b2]/35 px-3 py-2.5 text-xs text-[#5c4302]">
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>
                In-browser recording is unavailable on this browser. Please{" "}
                <strong>Upload an Audio File</strong> below or switch to{" "}
                <strong>Write Testimony</strong>.
              </span>
            </div>
          ) : null}

          <div className="grid gap-2.5 sm:grid-cols-2">
            {recorderSupported ? (
              <Button
                type="button"
                variant="primary"
                size="lg"
                disabled={disabled || probingFile || requestingMic}
                onClick={() => void handleStartRecording()}
                aria-describedby={helpId}
                className="w-full"
              >
                <Mic className="size-4" aria-hidden="true" />
                <span>
                  {requestingMic ? "Requesting Mic..." : "Start Recording"}
                </span>
              </Button>
            ) : null}

            <button
              type="button"
              disabled={disabled || probingFile}
              onClick={() => fileInputRef.current?.click()}
              aria-describedby={helpId}
              className="inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#0b1d3a]/30 bg-[#faf9f6] px-4 py-3 text-sm font-semibold text-[#0b1d3a] transition-colors hover:bg-[#f2eee6] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Upload className="size-4" aria-hidden="true" />
              <span>{probingFile ? "Checking audio..." : "Upload Audio File"}</span>
            </button>
          </div>

          <input
            ref={fileInputRef}
            id={inputId}
            type="file"
            accept={ACCEPT_ATTR}
            disabled={disabled || probingFile}
            onChange={(e) => void handleFileChange(e)}
            className="visually-hidden"
            tabIndex={-1}
            aria-hidden="true"
          />
        </div>
      ) : null}

      {/* Preview Ready Panel */}
      {!isBusyRecording && value ? (
        <div className="space-y-3 rounded-xl border border-[#0b1d3a]/15 bg-[#faf9f6] p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-[#0b1d3a]/20 bg-white px-2.5 py-0.5 font-bold text-[#0b1d3a]">
                {value.source === "recorded" ? "Recorded Clip" : "Uploaded File"}
              </span>
              <span className="rounded-full border border-[#9a7209]/35 bg-[#f3e4b2]/55 px-2.5 py-0.5 font-semibold text-[#5c4302]">
                {formatAudioMimeLabel(value.mimeType)}
              </span>
              <span className="font-semibold tabular-nums text-[#16325c]">
                {formatAudioDuration(value.durationSeconds)} &bull;{" "}
                {formatAudioBytes(value.sizeBytes)}
              </span>
            </div>
          </div>

          {previewUrl ? (
            <audio
              controls
              preload="metadata"
              src={previewUrl}
              className="w-full"
              aria-label="Preview your voice testimony"
            />
          ) : null}

          <div className="flex flex-wrap gap-2">
            {recorderSupported ? (
              <Button
                type="button"
                variant="secondary"
                size="md"
                disabled={disabled || probingFile || requestingMic}
                onClick={() => void handleStartRecording()}
                className="min-h-11"
              >
                <RotateCcw className="size-4" aria-hidden="true" />
                <span>{requestingMic ? "Requesting Mic..." : "Re-record"}</span>
              </Button>
            ) : null}

            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={disabled || probingFile}
              onClick={() => fileInputRef.current?.click()}
              className="min-h-11"
            >
              <Upload className="size-4" aria-hidden="true" />
              <span>Replace File</span>
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="md"
              disabled={disabled}
              onClick={handleRemove}
              className="min-h-11 text-[#8b1e2d] hover:bg-[#8b1e2d]/10"
            >
              <Trash2 className="size-4" aria-hidden="true" />
              <span>Remove</span>
            </Button>
          </div>

          <input
            ref={fileInputRef}
            id={inputId}
            type="file"
            accept={ACCEPT_ATTR}
            disabled={disabled || probingFile}
            onChange={(e) => void handleFileChange(e)}
            className="visually-hidden"
            tabIndex={-1}
            aria-hidden="true"
          />

          {!isOnline ? (
            <p className="text-xs font-medium text-[#5c4302]">
              Your recording is saved on this page. Reconnect to upload and
              submit.
            </p>
          ) : null}
        </div>
      ) : null}

      {/* Upload Progress */}
      {uploadProgress !== null ? (
        <div className="space-y-1.5" aria-live="polite" role="status">
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#0b1d3a]/12">
            <div
              style={{ width: `${uploadProgress}%` }}
              className="h-full bg-[#9a7209] transition-all duration-150"
            />
          </div>
          <p className="text-xs font-semibold text-[#16325c] tabular-nums">
            Uploading voice testimony securely: {uploadProgress}%
          </p>
        </div>
      ) : null}

      {displayedError ? (
        <p
          id={errorId}
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-[#8b1e2d]/30 bg-[#8b1e2d]/10 px-3 py-2 text-xs font-medium text-[#721623]"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{displayedError}</span>
        </p>
      ) : null}
    </div>
  );
}
