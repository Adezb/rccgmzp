"use client";

import { ArrowRight, BookOpen, WifiOff } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { useOnlineStatus } from "@/lib/offline/use-online-status";

export const RECENT_WORD_STORAGE_KEY = "mzp_recent_word_v1";
export const PAGES_CACHE_NAME = "mzp-pages-v3";
export const STATIC_CACHE_NAME = "mzp-static-v3";

export interface RecentWordReadingItem {
  slug: string;
  title: string;
  segmentName: string;
  sermonDate: string;
}

function extractNextStaticAssetUrls(htmlText: string): string[] {
  const urls = new Set<string>();
  const normalized = htmlText.replace(/\\+\//g, "/");
  const pattern =
    /\/_next\/static\/(?:chunks|css)\/[^\s"'<>\\,;]+?\.(?:js|css)(?:\?[^\s"'<>\\,;]+)?/g;
  let match = pattern.exec(normalized);
  while (match !== null) {
    const candidate = match[0];
    if (
      !candidate.endsWith(".map") &&
      !candidate.includes("/(admin)") &&
      !candidate.includes("/admin/")
    ) {
      urls.add(candidate);
    }
    match = pattern.exec(normalized);
  }
  return Array.from(urls);
}

export async function hasCachedSermonPage(slug: string): Promise<boolean> {
  if (typeof window === "undefined" || !("caches" in window)) {
    return false;
  }
  try {
    const [pagesCache, staticCache] = await Promise.all([
      window.caches.open(PAGES_CACHE_NAME),
      window.caches.open(STATIC_CACHE_NAME),
    ]);
    const match = await pagesCache.match(`/sermons/${slug}`);
    if (!match) {
      return false;
    }
    const htmlText = await match.clone().text();
    const requiredAssets = extractNextStaticAssetUrls(htmlText);
    if (requiredAssets.length === 0) {
      return true;
    }
    const assetMatches = await Promise.all(
      requiredAssets.map((assetUrl) => staticCache.match(assetUrl))
    );
    return assetMatches.every(Boolean);
  } catch {
    return false;
  }
}

export function RecentOfflineReadings() {
  const isOnline = useOnlineStatus();
  const [recentItems, setRecentItems] = useState<RecentWordReadingItem[]>([]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let cancelled = false;

    async function loadVerifiedOfflineReadings() {
      try {
        const raw = window.localStorage.getItem(RECENT_WORD_STORAGE_KEY);
        if (!raw) {
          if (!cancelled) setRecentItems([]);
          return;
        }
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) {
          if (!cancelled) setRecentItems([]);
          return;
        }
        const valid = parsed
          .filter(
            (item): item is RecentWordReadingItem =>
              Boolean(item) &&
              typeof item === "object" &&
              typeof item.slug === "string" &&
              typeof item.title === "string" &&
              typeof item.segmentName === "string" &&
              typeof item.sermonDate === "string"
          )
          .slice(0, 5);

        const checks = await Promise.all(
          valid.map(async (item) => ({
            item,
            cached: await hasCachedSermonPage(item.slug),
          }))
        );
        if (!cancelled) {
          setRecentItems(
            checks.filter((entry) => entry.cached).map((entry) => entry.item)
          );
        }
      } catch {
        if (!cancelled) {
          setRecentItems([]);
        }
      }
    }

    void loadVerifiedOfflineReadings();

    return () => {
      cancelled = true;
    };
  }, [isOnline]);

  if (isOnline || recentItems.length === 0) {
    return null;
  }

  return (
    <Card
      tinted
      data-testid="recent-offline-readings"
      className="space-y-3 border-[#c59b27]/45"
    >
      <div className="flex flex-wrap items-center gap-2">
        <WifiOff aria-hidden="true" className="size-4 text-[#9a7209]" />
        <h2 className="font-display text-xl font-bold text-[#0b1d3a]">
          Continue Reading Offline
        </h2>
      </div>
      <p className="text-xs text-[#475569]">
        Recently opened devotionals and sermons cached on this device:
      </p>
      <div className="flex flex-wrap gap-2.5">
        {recentItems.map((item) => (
          <Link
            key={item.slug}
            href={`/sermons/${item.slug}`}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#0b1d3a]/20 bg-white px-3.5 py-2 text-xs font-semibold text-[#0b1d3a] hover:bg-[#f2eee6]"
          >
            <BookOpen aria-hidden="true" className="size-3.5 text-[#9a7209]" />
            <span>
              {item.segmentName}: {item.title}
            </span>
            <ArrowRight aria-hidden="true" className="size-3.5" />
          </Link>
        ))}
      </div>
    </Card>
  );
}
