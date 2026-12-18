"use client";

import { AlertTriangle, HardDrive, Power, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import type { VideoAnnouncement } from "@/types/database";

interface EndOfServiceCleanupBannerProps {
  video: VideoAnnouncement;
  busy: boolean;
  onDeleteVideo: () => Promise<void>;
  onRequestEndService: () => void;
}

const SIX_HOURS_MS = 6 * 60 * 60 * 1000;

export function formatBytesAsMb(bytes: number): string {
  return (bytes / (1024 * 1024)).toFixed(1);
}

function formatLagosTimestamp(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return new Intl.DateTimeFormat("en-NG", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Lagos",
  }).format(parsed);
}

export function EndOfServiceCleanupBanner({
  video,
  busy,
  onDeleteVideo,
  onRequestEndService,
}: EndOfServiceCleanupBannerProps) {
  const uploadedMs = Date.parse(video.uploaded_at);
  const ageMs = Number.isFinite(uploadedMs) ? Date.now() - uploadedMs : 0;
  const isUrgent = ageMs >= SIX_HOURS_MS;

  return (
    <div
      role={isUrgent ? "alert" : "status"}
      data-testid="end-of-service-cleanup-banner"
      data-urgent={isUrgent ? "true" : "false"}
      className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl border px-4 py-3.5 shadow-xs ${
        isUrgent
          ? "border-[#8b1e2d]/45 bg-[#8b1e2d]/10 text-[#721623]"
          : "border-[#c59b27]/60 bg-[#f3e4b2]/45 text-[#5c4302]"
      }`}
    >
      <div className="flex min-w-0 items-start gap-3">
        <div
          className={`mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-xl ${
            isUrgent
              ? "bg-[#8b1e2d] text-white"
              : "bg-[#0b1d3a] text-[#f3e4b2]"
          }`}
        >
          {isUrgent ? (
            <AlertTriangle aria-hidden="true" className="size-4" />
          ) : (
            <HardDrive aria-hidden="true" className="size-4" />
          )}
        </div>

        <div className="min-w-0 space-y-0.5">
          <p className="text-sm font-bold">
            {isUrgent
              ? "Action Required: Past-Service Video Still Using Supabase Storage"
              : "End-of-Service Storage Reminder: Video Announcement Active"}
          </p>
          <p className="text-xs leading-relaxed">
            <strong>{video.title}</strong> · {formatBytesAsMb(video.size_bytes)}{" "}
            MB · Uploaded {formatLagosTimestamp(video.uploaded_at)} WAT. Delete
            after service to keep parish storage clean.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="danger"
          size="md"
          disabled={busy}
          onClick={() => void onDeleteVideo()}
          className="min-h-10 px-3.5 py-1.5 text-xs"
        >
          <Trash2 aria-hidden="true" className="size-3.5" />
          <span>Delete Video &amp; Free Storage</span>
        </Button>

        <Button
          variant="secondary"
          size="md"
          disabled={busy}
          onClick={onRequestEndService}
          className="min-h-10 px-3.5 py-1.5 text-xs"
        >
          <Power aria-hidden="true" className="size-3.5" />
          <span>End Service &amp; Clear Media</span>
        </Button>
      </div>
    </div>
  );
}
