"use client";

import { Bookmark } from "lucide-react";
import Link from "next/link";
import { usePersonalLibrary } from "@/lib/study/use-personal-library";

interface SavedLibraryHubPillProps {
  variant?: "pill" | "drawer";
  onNavigate?: () => void;
  className?: string;
}

export function SavedLibraryHubPill({
  variant = "pill",
  onNavigate,
  className = "",
}: SavedLibraryHubPillProps) {
  const { totalCount } = usePersonalLibrary();

  if (variant === "drawer") {
    return (
      <Link
        href="/saved"
        onClick={onNavigate}
        className={`flex min-h-11 w-full items-center justify-between rounded-lg border border-white/20 bg-[#16325c] px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1e4278] ${className}`.trim()}
      >
        <span className="inline-flex items-center gap-2">
          <Bookmark aria-hidden="true" className="size-4 text-[#f3e4b2]" />
          <span>My Saved &amp; Notes</span>
        </span>
        {totalCount > 0 ? (
          <span className="rounded-full bg-[#c59b27] px-2 py-0.5 text-[11px] font-bold text-[#0b1d3a] tabular-nums">
            {totalCount}
          </span>
        ) : null}
      </Link>
    );
  }

  return (
    <Link
      href="/saved"
      onClick={onNavigate}
      data-testid="saved-hub-pill"
      className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border border-[#0b1d3a]/20 bg-white px-3.5 py-1.5 text-xs font-bold text-[#0b1d3a] transition-colors hover:border-[#9a7209]/50 hover:bg-[#f2eee6] ${className}`.trim()}
    >
      <Bookmark aria-hidden="true" className="size-3.5 text-[#9a7209]" />
      <span>My Saved</span>
      {totalCount > 0 ? (
        <span className="rounded-full bg-[#0b1d3a] px-1.5 py-0.5 text-[10px] font-bold leading-none text-[#f3e4b2] tabular-nums">
          {totalCount}
        </span>
      ) : null}
    </Link>
  );
}
