"use client";

import { WifiOff } from "lucide-react";
import { useOnlineStatus } from "@/lib/offline/use-online-status";

export function OfflineStatusBanner() {
  const isOnline = useOnlineStatus();

  if (isOnline) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="offline-status-banner"
      className="border-b border-[#c59b27]/45 bg-[#081428] px-4 py-2 text-center text-xs font-medium text-[#f3e4b2]"
    >
      <div className="mx-auto flex max-w-7xl items-center justify-center gap-2">
        <WifiOff
          aria-hidden="true"
          className="size-3.5 shrink-0 text-[#c59b27]"
        />
        <span>
          <strong>Offline Mode</strong> — Browsing saved parish pages &amp;
          offline hymnal. Reconnect to submit forms or load live updates.
        </span>
      </div>
    </div>
  );
}
