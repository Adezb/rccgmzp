"use client";

import { AlertCircle, Volume2 } from "lucide-react";
import { useState } from "react";
import { formatAudioDuration } from "@/lib/validators/testimony-audio";

interface PublicTestimonyAudioPlayerProps {
  signedUrl: string | null;
  durationSeconds: number | null;
  title: string;
}

export function PublicTestimonyAudioPlayer({
  signedUrl,
  durationSeconds,
  title,
}: PublicTestimonyAudioPlayerProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const hasError = Boolean(signedUrl && failedUrl === signedUrl);

  return (
    <div className="space-y-2.5 rounded-xl border border-[#c59b27]/45 bg-[#faf9f6] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wide text-[#5c4302] uppercase">
          <Volume2 className="size-3.5 text-[#9a7209]" aria-hidden="true" />
          <span>Voice Testimony</span>
        </span>
        {durationSeconds ? (
          <span className="rounded-full border border-[#0b1d3a]/15 bg-white px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[#0b1d3a]">
            {formatAudioDuration(durationSeconds)}
          </span>
        ) : null}
      </div>

      {!signedUrl || hasError ? (
        <p
          role="status"
          className="flex items-center gap-2 rounded-lg border border-[#0b1d3a]/15 bg-white px-3 py-2 text-xs text-[#475569]"
        >
          <AlertCircle className="size-4 shrink-0 text-[#9a7209]" aria-hidden="true" />
          <span>
            Audio unavailable — check your connection or refresh this page.
          </span>
        </p>
      ) : (
        <audio
          controls
          preload="none"
          src={signedUrl}
          onError={() => setFailedUrl(signedUrl)}
          aria-label={`Voice testimony: ${title}`}
          className="w-full"
        />
      )}
    </div>
  );
}
