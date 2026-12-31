"use client";

import { Minus, Plus, Share2, WifiOff } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { AmenButton } from "@/components/engagement/AmenButton";
import { BookmarkButton } from "@/components/engagement/BookmarkButton";
import { PersonalSermonNotes } from "@/components/engagement/PersonalSermonNotes";
import {
  hasCachedSermonPage,
  RECENT_WORD_STORAGE_KEY,
} from "@/components/sermons/RecentOfflineReadings";
import { Badge } from "@/components/ui/Badge";
import { useOnlineStatus } from "@/lib/offline/use-online-status";
import { buildWordWhatsAppShareUrl } from "@/lib/word/rich-text";

const FONT_STEP_REMS = [1, 1.125, 1.25, 1.4375] as const;
const FONT_STEP_LABELS = ["Standard", "Medium", "Large", "Extra Large"] as const;
const FONT_STEP_KEY = "mzp_word_font_step_v1";

interface WordReaderShellProps {
  sermonId: string;
  slug: string;
  title: string;
  preacher: string;
  segmentName: string;
  sermonDate: string;
  initialAmenCount: number;
  memoryVerse?: string | null;
  scriptureReference?: string | null;
  children: ReactNode;
}

export function WordReaderShell({
  sermonId,
  slug,
  title,
  preacher,
  segmentName,
  sermonDate,
  initialAmenCount,
  memoryVerse,
  scriptureReference,
  children,
}: WordReaderShellProps) {
  const isOnline = useOnlineStatus();
  const [fontStep, setFontStep] = useState<number>(0);
  const [shareOrigin, setShareOrigin] = useState("https://rccgmzp.com");

  useEffect(() => {
    if (typeof window === "undefined") return;

    let cancelled = false;
    const activeTimers = new Set<number>();
    const activePorts = new Set<MessagePort>();

    function scheduleTimer(cb: () => void, ms: number): number {
      const id = window.setTimeout(() => {
        activeTimers.delete(id);
        cb();
      }, ms);
      activeTimers.add(id);
      return id;
    }

    function clearTrackedTimer(id: number) {
      if (activeTimers.has(id)) {
        window.clearTimeout(id);
        activeTimers.delete(id);
      }
    }

    setShareOrigin(window.location.origin);

    try {
      const saved = Number(window.localStorage.getItem(FONT_STEP_KEY));
      if (
        Number.isInteger(saved) &&
        saved >= 0 &&
        saved < FONT_STEP_REMS.length
      ) {
        setFontStep(saved);
      }
    } catch {
      // Ignore storage errors in private browsing modes.
    }

    async function recordHistoryIfCached(): Promise<boolean> {
      if (cancelled) return false;
      const isCached = await hasCachedSermonPage(slug);
      if (!isCached || cancelled) {
        return false;
      }
      try {
        const rawRecent = window.localStorage.getItem(RECENT_WORD_STORAGE_KEY);
        const parsed = rawRecent ? JSON.parse(rawRecent) : [];
        const existingList = Array.isArray(parsed)
          ? parsed.filter(
              (item) =>
                item &&
                typeof item === "object" &&
                typeof item.slug === "string" &&
                item.slug !== slug
            )
          : [];
        const updated = [
          { slug, title, segmentName, sermonDate },
          ...existingList,
        ].slice(0, 5);
        window.localStorage.setItem(
          RECENT_WORD_STORAGE_KEY,
          JSON.stringify(updated)
        );
        return true;
      } catch {
        // Ignore storage errors in private browsing modes.
        return false;
      }
    }

    async function requestSwPageWarm(
      path: string,
      onLateCompletion: () => void
    ): Promise<boolean> {
      if (!navigator.onLine || !("serviceWorker" in navigator)) {
        return false;
      }
      try {
        let worker = navigator.serviceWorker.controller;
        if (!worker) {
          let readyTimeoutId: number | null = null;
          const readyOrTimeout = await Promise.race<ServiceWorkerRegistration | null>([
            navigator.serviceWorker.ready,
            new Promise<null>((resolve) => {
              readyTimeoutId = scheduleTimer(() => resolve(null), 4000);
            }),
          ]);
          if (readyTimeoutId !== null) {
            clearTrackedTimer(readyTimeoutId);
          }
          if (cancelled || !readyOrTimeout) {
            return false;
          }
          worker =
            navigator.serviceWorker.controller ?? readyOrTimeout.active ?? null;
        }
        if (!worker || cancelled) {
          return false;
        }

        return await new Promise<boolean>((resolve) => {
          const channel = new MessageChannel();
          activePorts.add(channel.port1);
          let settled = false;

          const timer = scheduleTimer(() => {
            if (!settled) {
              settled = true;
              // Keep port1 open so a late WARM_PAGE_DONE reply can still trigger cache verification.
              resolve(false);
            }
          }, 6000);

          channel.port1.onmessage = (
            event: MessageEvent<{ type?: string; ok?: boolean }>
          ) => {
            clearTrackedTimer(timer);
            activePorts.delete(channel.port1);
            try {
              channel.port1.close();
            } catch {
              // Ignore port close errors.
            }
            if (!settled) {
              settled = true;
              resolve(Boolean(event.data?.ok));
            } else if (!cancelled) {
              onLateCompletion();
            }
          };

          worker.postMessage({ type: "WARM_PAGE", path }, [channel.port2]);
        });
      } catch {
        return false;
      }
    }

    async function ensureCachedAndRecordHistory() {
      if (await recordHistoryIfCached()) {
        return;
      }

      const pagePath = `/sermons/${slug}`;
      const warmed = await requestSwPageWarm(pagePath, () => {
        if (!cancelled) {
          void recordHistoryIfCached();
        }
      });
      if (cancelled) {
        return;
      }

      if (await recordHistoryIfCached()) {
        return;
      }

      if (!warmed) {
        scheduleTimer(() => {
          if (!cancelled) {
            void recordHistoryIfCached();
          }
        }, 4000);
      }
    }

    void ensureCachedAndRecordHistory();

    return () => {
      cancelled = true;
      for (const timerId of activeTimers) {
        window.clearTimeout(timerId);
      }
      activeTimers.clear();
      for (const port of activePorts) {
        try {
          port.close();
        } catch {
          // Ignore port close errors.
        }
      }
      activePorts.clear();
    };
  }, [slug, title, segmentName, sermonDate]);

  function handleFontStepChange(delta: -1 | 1) {
    setFontStep((prev) => {
      const next = Math.min(
        FONT_STEP_REMS.length - 1,
        Math.max(0, prev + delta)
      );
      try {
        window.localStorage.setItem(FONT_STEP_KEY, String(next));
      } catch {
        // Ignore storage errors.
      }
      return next;
    });
  }

  const bodyFontRem = FONT_STEP_REMS[fontStep];
  const whatsappUrl = buildWordWhatsAppShareUrl({
    segmentName,
    title,
    slug,
    memoryVerse,
    scriptureReference,
    siteUrl: shareOrigin,
  });

  return (
    <section
      id="sermon-devotional"
      aria-labelledby="devotional-heading"
      className="rounded-2xl border border-[#0b1d3a]/15 bg-white p-6 shadow-xs sm:p-10"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#0b1d3a]/10 pb-5">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2
            id="devotional-heading"
            className="font-display text-2xl font-bold text-[#0b1d3a]"
          >
            Message &amp; Devotional Notes
          </h2>
          {!isOnline ? (
            <Badge tone="gold" icon={<WifiOff className="size-3.5" />}>
              Reading Offline
            </Badge>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Text size"
            className="inline-flex items-center rounded-xl border border-[#0b1d3a]/20 bg-[#faf9f6] p-1"
          >
            <button
              type="button"
              onClick={() => handleFontStepChange(-1)}
              disabled={fontStep === 0}
              aria-label="Decrease text size"
              className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg px-2 text-sm font-bold text-[#0b1d3a] hover:bg-white disabled:opacity-40"
            >
              <Minus aria-hidden="true" className="size-3.5" />
              <span className="sr-only">A-</span>
            </button>
            <span className="px-2 text-xs font-semibold text-[#475569]">
              {FONT_STEP_LABELS[fontStep]}
            </span>
            <button
              type="button"
              onClick={() => handleFontStepChange(1)}
              disabled={fontStep === FONT_STEP_REMS.length - 1}
              aria-label="Increase text size"
              className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg px-2 text-sm font-bold text-[#0b1d3a] hover:bg-white disabled:opacity-40"
            >
              <Plus aria-hidden="true" className="size-3.5" />
              <span className="sr-only">A+</span>
            </button>
          </div>

          <AmenButton
            targetType="sermon"
            targetId={sermonId}
            initialCount={initialAmenCount}
            label="Amen"
            size="md"
          />

          <BookmarkButton
            kind="sermon"
            slugOrNumber={slug}
            title={title}
            subtitle={`${segmentName} · ${preacher}`}
            href={`/sermons/${slug}`}
            variant="toolbar"
          />

          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#15803d]/30 bg-[#15803d] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#166534]"
          >
            <Share2 aria-hidden="true" className="size-4" />
            <span>Share to WhatsApp</span>
          </a>
        </div>
      </div>

      <div
        data-testid="word-reader-body"
        style={{ fontSize: `${bodyFontRem}rem` }}
        className="prose-devotional mt-6 max-w-[65ch] text-[#0b1d3a]"
      >
        {children}
      </div>

      <PersonalSermonNotes
        key={slug}
        sermonId={sermonId}
        slug={slug}
        title={title}
        subtitle={`${segmentName} · ${preacher}`}
      />
    </section>
  );
}
