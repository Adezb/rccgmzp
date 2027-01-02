"use client";

import { ArrowRight, Music } from "lucide-react";
import Link from "next/link";
import type { MouseEvent } from "react";
import { normalizeSearchText, normalizeYorubaDisplay } from "@/lib/hymns/text";
import type { LinkedHymnSummary } from "@/types/database";

interface LinkedHymnCardProps {
  hymn: LinkedHymnSummary;
  onOpenOfflineHymn?: (hymnNumber: number) => void;
}

export function LinkedHymnCard({
  hymn,
  onOpenOfflineHymn,
}: LinkedHymnCardProps) {
  const showFirstLine =
    Boolean(hymn.first_line?.trim()) &&
    normalizeSearchText(hymn.first_line ?? "") !==
      normalizeSearchText(hymn.title_en);

  function handleHymnClick(event: MouseEvent<HTMLAnchorElement>) {
    if (
      event.defaultPrevented ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      event.button !== 0
    ) {
      return;
    }
    if (typeof window === "undefined" || window.navigator.onLine) {
      return;
    }

    event.preventDefault();
    if (onOpenOfflineHymn) {
      onOpenOfflineHymn(hymn.hymn_number);
      return;
    }
    window.location.assign(`/hymns/${hymn.hymn_number}`);
  }

  return (
    <aside
      aria-labelledby="linked-hymn-heading"
      data-testid="linked-hymn-card"
      className="mt-8 rounded-2xl border border-[#c59b27]/45 bg-[linear-gradient(135deg,#faf9f6_0%,rgba(243,228,178,0.35)_100%)] p-5 shadow-xs sm:p-6"
    >
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex min-w-0 items-start gap-3.5">
          <div className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl border border-[#c59b27]/40 bg-white text-[#9a7209] shadow-2xs">
            <Music aria-hidden="true" className="size-5" />
          </div>

          <div className="min-w-0 space-y-1">
            <p className="text-xs font-bold tracking-[0.14em] text-[#9a7209] uppercase">
              Hymn for This Message · Sing Along
            </p>
            <h3
              id="linked-hymn-heading"
              className="font-display text-2xl font-bold leading-snug text-[#0b1d3a]"
            >
              Hymn {hymn.hymn_number} · {hymn.title_en}
            </h3>
            {hymn.title_yo ? (
              <p className="text-sm font-medium text-[#16325c]">
                {normalizeYorubaDisplay(hymn.title_yo)}
              </p>
            ) : null}
            {showFirstLine ? (
              <p className="text-sm italic text-[#475569]">
                &ldquo;{hymn.first_line}&rdquo;
              </p>
            ) : null}
            {hymn.author ? (
              <p className="text-xs font-medium text-[#475569]">
                Words: {hymn.author}
              </p>
            ) : null}
          </div>
        </div>

        <Link
          href={`/hymns/${hymn.hymn_number}`}
          onClick={handleHymnClick}
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#0b1d3a] px-5 py-2.5 text-sm font-semibold text-[#f3e4b2] shadow-xs transition-colors hover:bg-[#16325c]"
        >
          <span>Open Hymn {hymn.hymn_number}</span>
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
    </aside>
  );
}
