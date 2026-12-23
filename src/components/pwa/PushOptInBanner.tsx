"use client";

import { Bell, CheckCircle2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { usePushNotifications } from "@/components/pwa/OneSignalProvider";
import { Button } from "@/components/ui/Button";

const BANNER_DISMISS_STORAGE_KEY = "mzp_push_banner_dismissed_at";
const BANNER_DISMISS_TTL_MS = 14 * 24 * 60 * 60 * 1000;

interface PushOptInBannerProps {
  context: "sermons" | "events";
}

function wasBannerDismissedRecently(): boolean {
  try {
    const raw = window.localStorage.getItem(BANNER_DISMISS_STORAGE_KEY);
    if (!raw) return false;
    const timestamp = Number(raw);
    if (!Number.isFinite(timestamp)) return false;
    return Date.now() - timestamp < BANNER_DISMISS_TTL_MS;
  } catch {
    return false;
  }
}

export function PushOptInBanner({ context }: PushOptInBannerProps) {
  const {
    clientReady,
    isConfigured,
    isSupported,
    isIosNeedsInstall,
    isSubscribed,
    openModal,
  } = usePushNotifications();

  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    setDismissed(wasBannerDismissedRecently());
  }, []);

  if (!clientReady || !isConfigured) {
    return null;
  }

  if (!isSupported && !isIosNeedsInstall) {
    return null;
  }

  if (isSubscribed) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#c59b27]/45 bg-[#faf9f6] px-4 py-3 text-sm">
        <div className="flex items-center gap-2.5 text-[#0b1d3a]">
          <CheckCircle2
            aria-hidden="true"
            className="size-4 shrink-0 text-[#9a7209]"
          />
          <span className="font-medium">
            Parish Alerts active on this device.
          </span>
        </div>
        <button
          type="button"
          onClick={openModal}
          className="inline-flex min-h-10 items-center rounded-lg px-3 py-1.5 text-xs font-bold text-[#16325c] underline decoration-[#9a7209]/60 underline-offset-4 hover:bg-[#0b1d3a]/5"
        >
          Manage Topics
        </button>
      </div>
    );
  }

  if (dismissed) {
    return null;
  }

  const copy =
    context === "sermons"
      ? {
          heading: "Get Daily Devotional & Sermon Alerts",
          detail:
            "Receive Open Heavens daily reminders and new Sunday teachings straight on your device.",
          cta: "Get Daily Alerts",
        }
      : {
          heading: "Stay Informed About Parish Programmes",
          detail:
            "Turn on alerts for monthly Thanksgiving, vigils, conventions, and service updates.",
          cta: "Turn On Event Alerts",
        };

  function handleDismiss() {
    setDismissed(true);
    try {
      window.localStorage.setItem(
        BANNER_DISMISS_STORAGE_KEY,
        String(Date.now())
      );
    } catch {
      // Ignore storage errors in private browsing.
    }
  }

  return (
    <aside
      aria-label="Parish notifications opt-in"
      className="flex flex-col justify-between gap-4 rounded-2xl border border-[#c59b27]/45 bg-[linear-gradient(135deg,#0b1d3a_0%,#16325c_100%)] p-4 text-white shadow-xs sm:flex-row sm:items-center sm:px-5"
    >
      <div className="flex items-start gap-3">
        <div className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-[#f3e4b2]">
          <Bell aria-hidden="true" className="size-5" />
        </div>
        <div className="space-y-0.5">
          <p className="text-sm font-bold text-white">{copy.heading}</p>
          <p className="text-xs leading-relaxed text-white/85">{copy.detail}</p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <Button
          variant="gold"
          onClick={openModal}
          className="min-h-10 px-3.5 py-2 text-xs"
        >
          <Bell aria-hidden="true" className="size-3.5" />
          <span>{copy.cta}</span>
        </Button>

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss notification prompt"
          className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg text-white/75 hover:bg-white/10 hover:text-white"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>
    </aside>
  );
}
