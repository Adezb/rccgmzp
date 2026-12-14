"use client";

import { LayoutGroup } from "motion/react";
import * as m from "motion/react-m";
import Link from "next/link";

export interface EventsViewTabsProps {
  view: "upcoming" | "past";
  upcomingHref: string;
  pastHref: string;
}

export function EventsViewTabs({
  view,
  upcomingHref,
  pastHref,
}: EventsViewTabsProps) {
  const tabs: ReadonlyArray<{
    id: "upcoming" | "past";
    label: string;
    href: string;
  }> = [
    { id: "upcoming", label: "Upcoming Events", href: upcomingHref },
    { id: "past", label: "Past Events", href: pastHref },
  ];

  return (
    <LayoutGroup id="events-view-tabs">
      <nav
        aria-label="Event timeframe"
        className="inline-flex flex-wrap gap-2 rounded-xl border border-[#0b1d3a]/15 bg-white p-1.5 shadow-2xs"
      >
        {tabs.map((tab) => {
          const isActive = view === tab.id;
          return (
            <Link
              key={tab.id}
              href={tab.href}
              aria-current={isActive ? "page" : undefined}
              className={`relative inline-flex min-h-11 items-center rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
                isActive
                  ? "mzp-nav-active text-white"
                  : "text-[#0b1d3a] hover:bg-[#f2eee6]"
              }`}
            >
              {isActive ? (
                <m.span
                  layoutId="events-active-tab"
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
    </LayoutGroup>
  );
}
