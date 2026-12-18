"use client";

import {
  Film,
  Info,
  Pause,
  Play,
  RotateCcw,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatBytesAsMb } from "@/components/admin/presenter/EndOfServiceCleanupBanner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { uploadFileToSignedUrl } from "@/lib/media/upload-signed";
import {
  VIDEO_ANNOUNCEMENT_MAX_BYTES,
  VIDEO_ANNOUNCEMENT_MIME_TYPES,
} from "@/lib/validators/projection";
import type { VideoAnnouncement } from "@/types/database";

interface VideoAnnouncementTabProps {
  video: VideoAnnouncement | null;
  isVideoLive: boolean;
  busy: boolean;
  onCommitVideo: (nextVideo: VideoAnnouncement, goLive: boolean) => void;
  onDeleteVideo: () => Promise<void>;
}

function inferVideoMime(file: File): string {
  const mime = file.type.toLowerCase();
  if ((VIDEO_ANNOUNCEMENT_MIME_TYPES as ReadonlyArray<string>).includes(mime)) {
    return mime;
  }
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith(".mp4")) return "video/mp4";
  if (lowerName.endsWith(".webm")) return "video/webm";
  return mime;
}

export function VideoAnnouncementTab({
  video,
  isVideoLive,
  busy,
  onCommitVideo,
  onDeleteVideo,
}: VideoAnnouncementTabProps) {
  const [titleDraft, setTitleDraft] = useState("");
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  async function handleFileSelect(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    const resolvedMime = inferVideoMime(file);
    if (
      !(VIDEO_ANNOUNCEMENT_MIME_TYPES as ReadonlyArray<string>).includes(
        resolvedMime
      )
    ) {
      setUploadError(
        "Only MP4 (.mp4) and WebM (.webm) video files are supported."
      );
      return;
    }

    if (file.size <= 0 || file.size > VIDEO_ANNOUNCEMENT_MAX_BYTES) {
      setUploadError("Video announcement must be 45 MB or smaller.");
      return;
    }

    setUploadError(null);
    setUploading(true);
    setUploadProgress(0);

    const abortController = new AbortController();
    abortRef.current = abortController;

    try {
      const signRes = await fetch("/api/admin/presenter/media/sign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "announcement_video",
          filename: file.name,
          contentType: resolvedMime,
          sizeBytes: file.size,
        }),
        signal: abortController.signal,
      });

      const signJson = (await signRes.json().catch(() => ({}))) as {
        signedUrl?: string;
        storagePath?: string;
        publicUrl?: string;
        error?: string;
      };

      if (
        !signRes.ok ||
        !signJson.signedUrl ||
        !signJson.storagePath ||
        !signJson.publicUrl
      ) {
        throw new Error(
          signJson.error ?? "Could not initialize signed video upload."
        );
      }

      await uploadFileToSignedUrl({
        signedUrl: signJson.signedUrl,
        file,
        onProgress: setUploadProgress,
        signal: abortController.signal,
      });

      const derivedTitle =
        titleDraft.trim() ||
        file.name.replace(/\.[^.]+$/, "").slice(0, 120) ||
        "Sunday Video Announcement";

      const nextVideo: VideoAnnouncement = {
        url: signJson.publicUrl,
        storage_path: signJson.storagePath,
        title: derivedTitle,
        size_bytes: file.size,
        uploaded_at: new Date().toISOString(),
        playback_status: "idle",
        seek_time: 0,
        command_seq: (video?.command_seq ?? 0) + 1,
        muted: video?.muted ?? false,
      };

      setTitleDraft("");
      onCommitVideo(nextVideo, false);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Video upload failed."
      );
    } finally {
      abortRef.current = null;
      setUploading(false);
      setUploadProgress(null);
    }
  }

  function handleTransport(action: "go_live" | "play" | "pause" | "restart" | "toggle_mute") {
    if (!video) return;

    if (action === "go_live") {
      onCommitVideo(
        {
          ...video,
          playback_status: "playing",
          seek_time: 0,
          command_seq: video.command_seq + 1,
        },
        true
      );
      return;
    }

    if (action === "play") {
      onCommitVideo(
        {
          ...video,
          playback_status: "playing",
          command_seq: video.command_seq + 1,
        },
        true
      );
      return;
    }

    if (action === "pause") {
      onCommitVideo(
        {
          ...video,
          playback_status: "paused",
          command_seq: video.command_seq + 1,
        },
        false
      );
      return;
    }

    if (action === "restart") {
      onCommitVideo(
        {
          ...video,
          playback_status: "playing",
          seek_time: 0,
          command_seq: video.command_seq + 1,
        },
        true
      );
      return;
    }

    onCommitVideo(
      {
        ...video,
        muted: !video.muted,
        command_seq: video.command_seq + 1,
      },
      false
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="flex items-center gap-2 font-display text-2xl font-bold text-[#0b1d3a]">
          <Film aria-hidden="true" className="size-5 text-[#9a7209]" />
          <span>Video Announcements (Single Active Slot)</span>
        </h2>
        <p className="mt-0.5 text-xs text-[#475569]">
          Direct upload to Supabase Storage (MP4 / WebM up to 45 MB). Uploading
          a new video automatically replaces and deletes any prior video.
        </p>
      </div>

      {/* Inline OBS Audio Routing Note */}
      <div
        role="note"
        className="flex items-start gap-2.5 rounded-xl border border-[#c59b27]/45 bg-[#f3e4b2]/35 px-3.5 py-2.5 text-xs text-[#5c4302]"
      >
        <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        <p>
          <strong>OBS Audio Setup:</strong> In OBS Studio, right-click your
          Browser Source → <strong>Properties</strong> → enable{" "}
          <strong>Control audio via OBS</strong>. Your presenter preview mirror
          stays muted automatically to prevent echo.
        </p>
      </div>

      {/* Upload Box */}
      <div className="space-y-3 rounded-xl border border-[#0b1d3a]/15 bg-[#faf9f6] p-4">
        <div className="grid gap-3 sm:grid-cols-2 sm:items-end">
          <div className="space-y-1">
            <label
              htmlFor="video-title-input"
              className="block text-xs font-semibold text-[#0b1d3a]"
            >
              Announcement Title (Optional before upload)
            </label>
            <input
              id="video-title-input"
              type="text"
              maxLength={140}
              disabled={uploading}
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              placeholder="e.g. Monthly Shiloh Hour Promo"
              className="min-h-10 w-full rounded-lg border border-[#475569] bg-white px-3 py-1.5 text-sm text-[#0b1d3a]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label
              htmlFor="video-file-input"
              className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg bg-[#0b1d3a] px-4 py-2 text-xs font-bold text-[#f3e4b2] transition hover:bg-[#16325c] ${
                uploading || busy ? "pointer-events-none opacity-60" : ""
              }`}
            >
              <Upload aria-hidden="true" className="size-3.5" />
              <span>
                {uploading
                  ? `Uploading ${uploadProgress ?? 0}%...`
                  : video
                    ? "Replace Video (.mp4 / .webm)"
                    : "Upload Video (.mp4 / .webm)"}
              </span>
              <input
                id="video-file-input"
                type="file"
                accept="video/mp4,video/webm,.mp4,.webm"
                disabled={uploading || busy}
                onChange={(e) => void handleFileSelect(e)}
                className="sr-only"
              />
            </label>

            {uploading ? (
              <Button
                variant="secondary"
                size="md"
                onClick={() => abortRef.current?.abort()}
                className="min-h-10 px-3 py-1.5 text-xs"
              >
                Cancel
              </Button>
            ) : null}
          </div>
        </div>

        {uploading && uploadProgress !== null ? (
          <div className="space-y-1">
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#0b1d3a]/15">
              <div
                style={{ width: `${uploadProgress}%` }}
                className="h-full bg-[#c59b27] transition-all duration-150"
              />
            </div>
            <p className="text-[11px] font-semibold text-[#16325c]">
              Uploading directly to Supabase Storage: {uploadProgress}%
            </p>
          </div>
        ) : null}

        {uploadError ? (
          <p role="alert" className="text-xs font-semibold text-[#8b1e2d]">
            {uploadError}
          </p>
        ) : null}
      </div>

      {/* Active Video Slot & Remote Playback Controls */}
      {video ? (
        <div className="space-y-4 rounded-xl border border-[#c59b27]/55 bg-white p-4 shadow-xs">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                {isVideoLive ? (
                  <Badge tone="gold">ON AIR (FULL-SCREEN)</Badge>
                ) : (
                  <Badge tone="neutral">Ready in Slot</Badge>
                )}
                <Badge tone="navy">
                  {video.playback_status.toUpperCase()}
                </Badge>
                <Badge tone="neutral">
                  {formatBytesAsMb(video.size_bytes)} MB
                </Badge>
              </div>
              <h3 className="font-display text-xl font-bold text-[#0b1d3a]">
                {video.title}
              </h3>
            </div>

            <Button
              variant="danger"
              size="md"
              disabled={busy || uploading}
              onClick={() => void onDeleteVideo()}
              className="min-h-9 px-3 py-1.5 text-xs"
            >
              <Trash2 aria-hidden="true" className="size-3.5" />
              <span>Delete Video &amp; Free Storage</span>
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-[#0b1d3a]/10 pt-3">
            <Button
              variant="gold"
              size="md"
              disabled={busy || uploading}
              onClick={() => handleTransport("go_live")}
              className="min-h-10 px-4 py-1.5 text-xs"
            >
              <Play aria-hidden="true" className="size-3.5 fill-current" />
              <span>Go Live with Video</span>
            </Button>

            <Button
              variant="primary"
              size="md"
              disabled={busy || uploading}
              onClick={() => handleTransport("play")}
              className="min-h-10 px-3.5 py-1.5 text-xs"
            >
              <Play aria-hidden="true" className="size-3.5" />
              <span>Play</span>
            </Button>

            <Button
              variant="secondary"
              size="md"
              disabled={busy || uploading}
              onClick={() => handleTransport("pause")}
              className="min-h-10 px-3.5 py-1.5 text-xs"
            >
              <Pause aria-hidden="true" className="size-3.5" />
              <span>Pause</span>
            </Button>

            <Button
              variant="secondary"
              size="md"
              disabled={busy || uploading}
              onClick={() => handleTransport("restart")}
              className="min-h-10 px-3.5 py-1.5 text-xs"
            >
              <RotateCcw aria-hidden="true" className="size-3.5" />
              <span>Restart 0:00</span>
            </Button>

            <Button
              variant="secondary"
              size="md"
              disabled={busy || uploading}
              onClick={() => handleTransport("toggle_mute")}
              className="min-h-10 px-3.5 py-1.5 text-xs"
            >
              {video.muted ? (
                <VolumeX aria-hidden="true" className="size-3.5 text-[#8b1e2d]" />
              ) : (
                <Volume2 aria-hidden="true" className="size-3.5 text-[#15803d]" />
              )}
              <span>{video.muted ? "OBS Muted (Unmute)" : "Mute OBS Audio"}</span>
            </Button>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-[#0b1d3a]/25 bg-[#faf9f6] p-6 text-center text-xs text-[#475569]">
          No video announcement currently stored. Upload an MP4 or WebM clip
          above when ready for Sunday notices.
        </div>
      )}
    </div>
  );
}
