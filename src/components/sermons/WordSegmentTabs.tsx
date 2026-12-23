"use client";

import { LayoutGroup } from "motion/react";
import * as m from "motion/react-m";
import Link from "next/link";
import { useEffect, useState } from "react";

export interface WordSegmentTabItem {
  id: string;
  slug: string | null;
  label: string;
  href: string;
}

interface WordSegmentTabsProps {
  activeSegmentSlug: string | null;
  tabs: WordSegmentTabItem[];
}

export function WordSegmentTabs({
  activeSegmentSlug,
  tabs,
}: WordSegmentTabsProps) {
  // undefined means no optimistic click in flight; null explicitly represents "All"
  const [pendingSlug, setPendingSlug] = useState<string | null | undefined>(
    undefined
  );

  useEffect(() => {
    setPendingSlug(undefined);
  }, [activeSegmentSlug]);

  const currentSlug =
    pendingSlug !== undefined ? pendingSlug : activeSegmentSlug;

  return (
    <LayoutGroup id="word-segment-tabs">
      <div className="max-w-full overflow-x-auto pb-1">
        <nav
          aria-label="Word and devotional segments"
          className="inline-flex min-w-max items-center gap-1.5 rounded-xl border border-[#0b1d3a]/15 bg-white p-1.5 shadow-2xs"
        >
          {tabs.map((tab) => {
            const isActive = currentSlug === tab.slug;
            return (
              <Link
                key={tab.id}
                href={tab.href}
                onClick={(event) => {
                  if (
                    event.defaultPrevented ||
                    event.button !== 0 ||
                    event.metaKey ||
                    event.ctrlKey ||
                    event.shiftKey ||
                    event.altKey
                  ) {
                    return;
                  }
                  setPendingSlug(tab.slug);
                }}
                aria-current={isActive ? "page" : undefined}
                className={`relative inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
                  isActive
                    ? "mzp-nav-active text-white"
                    : "text-[#0b1d3a] hover:bg-[#f2eee6]"
                }`}
              >
                {isActive ? (
                  <m.span
                    layoutId="word-segment-active-tab"
                    aria-hidden="true"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-lg bg-[#0b1d3a] ring-2 ring-[#c59b27]"
                  />
                ) : null}
                <span className="relative z-10">{tab.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </LayoutGroup>
  );
}
