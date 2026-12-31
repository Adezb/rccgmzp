"use client";

import { Bookmark } from "lucide-react";
import { useToast } from "@/components/ui/ToastRegion";
import { syncHymnBookmarkWrite } from "@/lib/study/hymn-bookmark-bridge";
import type { BookmarkKind } from "@/lib/study/personal-library";
import { usePersonalLibrary } from "@/lib/study/use-personal-library";

interface BookmarkButtonProps {
  kind: BookmarkKind;
  slugOrNumber: string;
  title: string;
  subtitle: string;
  href: string;
  variant?: "toolbar" | "icon";
  className?: string;
}

function requestSwWarmSermonPage(path: string): void {
  if (
    typeof window === "undefined" ||
    !window.navigator.onLine ||
    !("serviceWorker" in window.navigator)
  ) {
    return;
  }

  try {
    const worker = window.navigator.serviceWorker.controller;
    if (worker) {
      worker.postMessage({ type: "WARM_PAGE", path });
    }
  } catch {
    // Non-fatal: bookmark remains saved even if SW warm cannot be dispatched.
  }
}

export function BookmarkButton({
  kind,
  slugOrNumber,
  title,
  subtitle,
  href,
  variant = "toolbar",
  className = "",
}: BookmarkButtonProps) {
  const { isBookmarked, toggleBookmark } = usePersonalLibrary();
  const { showToast } = useToast();
  const saved = isBookmarked(kind, slugOrNumber);

  function handleToggle() {
    const result = toggleBookmark({
      kind,
      slugOrNumber,
      title,
      subtitle,
      href,
    });

    if (!result.ok) {
      showToast({
        title: "Could not save item",
        description: result.message,
        tone: "error",
      });
      return;
    }

    const nextSaved = result.data.saved;

    if (kind === "hymn") {
      const hymnNum = Number.parseInt(slugOrNumber, 10);
      if (Number.isInteger(hymnNum) && hymnNum >= 1) {
        void syncHymnBookmarkWrite(hymnNum, nextSaved);
      }
    } else if (nextSaved) {
      requestSwWarmSermonPage(href);
    }

    showToast({
      title: nextSaved ? "Saved to this device" : "Removed from saved",
      description: nextSaved
        ? kind === "hymn"
          ? `Hymn #${slugOrNumber} added to My Saved.`
          : `"${title}" added to My Saved.`
        : kind === "hymn"
          ? `Hymn #${slugOrNumber} removed from My Saved.`
          : `"${title}" removed from My Saved.`,
      tone: nextSaved ? "success" : "info",
    });
  }

  const accessibleLabel =
    kind === "hymn"
      ? saved
        ? `Remove Hymn #${slugOrNumber} from saved`
        : `Save Hymn #${slugOrNumber} to this device`
      : saved
        ? `Remove "${title}" from saved`
        : `Save "${title}" to this device`;

  if (variant === "icon") {
    return (
      <button
        type="button"
        onClick={handleToggle}
        aria-pressed={saved}
        aria-label={accessibleLabel}
        data-testid="bookmark-button"
        data-saved={saved ? "true" : "false"}
        className={`inline-flex min-h-10 min-w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition-colors ${
          saved
            ? "border-[#c59b27] bg-[#f3e4b2]/60 text-[#5c4302] hover:bg-[#f3e4b2]"
            : "border-[#0b1d3a]/15 bg-white text-[#0b1d3a] hover:bg-[#f2eee6]"
        } ${className}`.trim()}
      >
        <Bookmark
          aria-hidden="true"
          className={`size-4 ${saved ? "fill-[#c59b27] text-[#9a7209]" : ""}`}
        />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-pressed={saved}
      aria-label={accessibleLabel}
      data-testid="bookmark-button"
      data-saved={saved ? "true" : "false"}
      className={`inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold transition-colors ${
        saved
          ? "border-[#9a7209]/45 bg-[#c59b27] font-bold text-[#0b1d3a] hover:bg-[#d4aa32]"
          : "border-[#0b1d3a]/30 bg-white text-[#0b1d3a] hover:border-[#0b1d3a]/50 hover:bg-[#f2eee6]"
      } ${className}`.trim()}
    >
      <Bookmark
        aria-hidden="true"
        className={`size-4 shrink-0 ${saved ? "fill-current" : ""}`}
      />
      <span>{saved ? "Saved" : "Save"}</span>
    </button>
  );
}
