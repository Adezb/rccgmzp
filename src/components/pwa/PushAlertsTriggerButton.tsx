"use client";

import { Bell } from "lucide-react";
import { usePushNotifications } from "@/components/pwa/OneSignalProvider";

interface PushAlertsTriggerButtonProps {
  variant: "footer" | "drawer";
  onBeforeOpen?: () => void;
}

export function PushAlertsTriggerButton({
  variant,
  onBeforeOpen,
}: PushAlertsTriggerButtonProps) {
  const { isConfigured, isSubscribed, openModal } = usePushNotifications();

  if (!isConfigured) {
    return null;
  }

  function handleClick() {
    onBeforeOpen?.();
    openModal();
  }

  if (variant === "drawer") {
    return (
      <button
        type="button"
        onClick={handleClick}
        className="flex min-h-11 w-full items-center justify-between rounded-lg border border-white/20 bg-[#16325c] px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1e4278]"
      >
        <span className="inline-flex items-center gap-2">
          <Bell aria-hidden="true" className="size-4 text-[#f3e4b2]" />
          <span>Parish Alerts</span>
        </span>
        {isSubscribed ? (
          <span className="rounded-full bg-[#c59b27] px-2 py-0.5 text-[11px] font-bold text-[#0b1d3a]">
            On
          </span>
        ) : null}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/25 px-3.5 py-2 text-xs font-semibold text-white/90 hover:bg-white/10 hover:text-white"
    >
      <Bell aria-hidden="true" className="size-4 text-[#f3e4b2]" />
      <span>Parish Alerts{isSubscribed ? " (On)" : ""}</span>
    </button>
  );
}
