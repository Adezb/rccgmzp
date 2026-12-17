"use client";

import { Download, PlusSquare, Share, Smartphone, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { ModalDialog } from "@/components/ui/ModalDialog";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

const DISMISS_STORAGE_KEY = "mzp_pwa_install_dismissed_at";
const DISMISS_TTL_MS = 14 * 24 * 60 * 60 * 1000;

function isStandaloneMode(): boolean {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    nav.standalone === true
  );
}

function isIosSafariBrowser(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent;
  const isIos =
    /iPhone|iPad|iPod/i.test(ua) ||
    (window.navigator.platform === "MacIntel" &&
      window.navigator.maxTouchPoints > 1);
  if (!isIos) return false;
  const isSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
  return isSafari;
}

function wasRecentlyDismissed(): boolean {
  try {
    const raw = window.localStorage.getItem(DISMISS_STORAGE_KEY);
    if (!raw) return false;
    const timestamp = Number(raw);
    if (!Number.isFinite(timestamp)) return false;
    return Date.now() - timestamp < DISMISS_TTL_MS;
  } catch {
    return false;
  }
}

export function PwaInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [showIosOption, setShowIosOption] = useState(false);
  const [iosGuideOpen, setIosGuideOpen] = useState(false);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    if (isStandaloneMode() || wasRecentlyDismissed()) {
      return;
    }

    setDismissed(false);

    if (isIosSafariBrowser()) {
      setShowIosOption(true);
    }

    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
      setDismissed(false);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setShowIosOption(false);
      setDismissed(true);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  function handleDismiss() {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISS_STORAGE_KEY, String(Date.now()));
    } catch {
      // Ignore storage errors in private browsing.
    }
  }

  async function handleInstallClick() {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      setDeferredPrompt(null);
      if (choice.outcome === "accepted") {
        setDismissed(true);
      } else {
        handleDismiss();
      }
      return;
    }

    if (showIosOption) {
      setIosGuideOpen(true);
    }
  }

  if (dismissed || (!deferredPrompt && !showIosOption)) {
    return null;
  }

  return (
    <>
      <aside
        aria-label="Install RCCG Mount Zion Parish app"
        className="fixed inset-x-3 bottom-3 z-40 rounded-2xl border border-[#c59b27]/60 bg-[#0b1d3a] p-3.5 text-white shadow-2xl sm:inset-x-auto sm:right-5 sm:bottom-5 sm:max-w-sm"
      >
        <div className="flex items-start gap-3">
          <div className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#16325c] text-[#f3e4b2]">
            <Smartphone aria-hidden="true" className="size-5" />
          </div>

          <div className="min-w-0 flex-1 space-y-2">
            <div>
              <p className="text-sm font-bold text-white">Install MZP App</p>
              <p className="text-xs leading-snug text-white/80">
                Keep the English &amp; Yoruba Hymnal offline for Sunday worship.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="gold"
                size="md"
                onClick={() => void handleInstallClick()}
                className="min-h-9 px-3 py-1.5 text-xs"
              >
                <Download aria-hidden="true" className="size-3.5" />
                <span>Install MZP App</span>
              </Button>
              <button
                type="button"
                onClick={handleDismiss}
                className="inline-flex min-h-9 items-center rounded-lg px-2.5 py-1.5 text-xs font-medium text-white/80 hover:bg-white/10 hover:text-white"
              >
                Not now
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss install prompt"
            className="inline-flex min-h-9 min-w-9 shrink-0 items-center justify-center rounded-lg text-white/75 hover:bg-white/10 hover:text-white"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>
      </aside>

      <ModalDialog
        open={iosGuideOpen}
        onOpenChange={setIosGuideOpen}
        title="Install RCCG MZP on iPhone / iPad"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4 text-sm text-[#475569]">
          <p className="leading-relaxed text-[#0b1d3a]">
            Install the Mount Zion Parish web app in two quick taps so you can
            sing hymns offline with zero mobile data:
          </p>

          <ol className="space-y-3">
            <li className="flex items-start gap-3 rounded-xl border border-[#0b1d3a]/15 bg-[#faf9f6] p-3">
              <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-[#0b1d3a] text-xs font-bold text-[#f3e4b2]">
                1
              </span>
              <div className="space-y-1">
                <p className="font-semibold text-[#0b1d3a]">
                  Tap the Share icon in Safari
                </p>
                <p className="flex items-center gap-1.5 text-xs text-[#475569]">
                  <Share aria-hidden="true" className="size-4 text-[#16325c]" />
                  <span>Located at the bottom or top toolbar in Safari.</span>
                </p>
              </div>
            </li>

            <li className="flex items-start gap-3 rounded-xl border border-[#0b1d3a]/15 bg-[#faf9f6] p-3">
              <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-[#0b1d3a] text-xs font-bold text-[#f3e4b2]">
                2
              </span>
              <div className="space-y-1">
                <p className="font-semibold text-[#0b1d3a]">
                  Tap &ldquo;Add to Home Screen&rdquo;
                </p>
                <p className="flex items-center gap-1.5 text-xs text-[#475569]">
                  <PlusSquare
                    aria-hidden="true"
                    className="size-4 text-[#16325c]"
                  />
                  <span>Scroll down the share sheet and tap Add.</span>
                </p>
              </div>
            </li>
          </ol>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => {
                setIosGuideOpen(false);
                handleDismiss();
              }}
            >
              Done
            </Button>
          </div>
        </div>
      </ModalDialog>
    </>
  );
}
