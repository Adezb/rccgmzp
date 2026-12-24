"use client";

import { ArrowRight, BookOpen, WifiOff } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { useOnlineStatus } from "@/lib/offline/use-online-status";

export const RECENT_WORD_STORAGE_KEY = "mzp_recent_word_v1";
export const PAGES_CACHE_NAME = "mzp-pages-v4";
export const STATIC_CACHE_NAME = "mzp-static-v4";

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
    const path = `/sermons/${slug}`;
    const [pagesCache, staticCache] = await Promise.all([
      window.caches.open(PAGES_CACHE_NAME),
      window.caches.open(STATIC_CACHE_NAME),
    ]);

    let match = await pagesCache.match(path);
    if (!match) {
      const cacheNames = await window.caches.keys();
      const legacyPageNames = cacheNames.filter(
        (name) => name.startsWith("mzp-pages-") && name !== PAGES_CACHE_NAME
      );
      for (const legacyName of legacyPageNames) {
        const legacyCache = await window.caches.open(legacyName);
        const legacyHit = await legacyCache.match(path);
        if (legacyHit) {
          match = legacyHit;
          break;
        }
      }
    }
    if (!match) {
      return false;
    }

    const htmlText = await match.clone().text();
    const requiredAssets = extractNextStaticAssetUrls(htmlText);
    if (requiredAssets.length === 0) {
      return true;
    }

    const v4Matches = await Promise.all(
      requiredAssets.map((assetUrl) => staticCache.match(assetUrl))
    );
    if (v4Matches.every(Boolean)) {
      return true;
    }

    const cacheNames = await window.caches.keys();
    const legacyStaticNames = cacheNames.filter(
      (name) => name.startsWith("mzp-static-") && name !== STATIC_CACHE_NAME
    );
    if (legacyStaticNames.length === 0) {
      return false;
    }
    const legacyStaticCaches = await Promise.all(
      legacyStaticNames.map((name) => window.caches.open(name))
    );

    for (let i = 0; i < requiredAssets.length; i += 1) {
      if (v4Matches[i]) continue;
      const assetUrl = requiredAssets[i];
      if (!assetUrl) continue;
      let foundInLegacy = false;
      for (const oldStatic of legacyStaticCaches) {
        if (await oldStatic.match(assetUrl)) {
          foundInLegacy = true;
          break;
        }
      }
      if (!foundInLegacy) {
        return false;
      }
    }

    return true;
  } catch {
    return false;
  }
}

export interface MinimalServiceWorkerLike {
  state?: string;
  addEventListener: (
    type: string,
    listener: EventListenerOrEventListenerObject
  ) => void;
  removeEventListener: (
    type: string,
    listener: EventListenerOrEventListenerObject
  ) => void;
}

export interface MinimalServiceWorkerContainerLike {
  controller?: MinimalServiceWorkerLike | null;
  addEventListener: (
    type: string,
    listener: EventListenerOrEventListenerObject
  ) => void;
  removeEventListener: (
    type: string,
    listener: EventListenerOrEventListenerObject
  ) => void;
}

/**
 * Triggers `onActivated` when `controllerchange` settles on an activated service worker.
 */
export function subscribeToActivatedController(
  sw: MinimalServiceWorkerContainerLike | undefined,
  onActivated: () => void
): () => void {
  if (!sw) {
    return () => {};
  }

  let activeTrackedWorker: MinimalServiceWorkerLike | null = null;
  let stateChangeListener: EventListener | null = null;

  const detachWorkerListener = () => {
    if (activeTrackedWorker && stateChangeListener) {
      activeTrackedWorker.removeEventListener("statechange", stateChangeListener);
    }
    activeTrackedWorker = null;
    stateChangeListener = null;
  };

  const trackController = (invokeIfAlreadyActivated: boolean) => {
    detachWorkerListener();
    const controller = sw.controller;
    if (!controller || controller.state === "redundant") {
      return;
    }
    if (controller.state === "activated") {
      if (invokeIfAlreadyActivated) {
        onActivated();
      }
      return;
    }

    const tracked = controller;
    const handleStateChange: EventListener = () => {
      if (tracked.state === "activated") {
        detachWorkerListener();
        onActivated();
      } else if (tracked.state === "redundant") {
        detachWorkerListener();
      }
    };
    activeTrackedWorker = tracked;
    stateChangeListener = handleStateChange;
    tracked.addEventListener("statechange", handleStateChange);
  };

  const handleControllerChange: EventListener = () => {
    trackController(true);
  };

  sw.addEventListener("controllerchange", handleControllerChange);
  trackController(false);

  return () => {
    sw.removeEventListener("controllerchange", handleControllerChange);
    detachWorkerListener();
  };
}

/**
 * Coordinates async offline-reading verification with a monotonic generation
 * counter so stale checks or errors never overwrite newer activation refreshes.
 */
export function createVerificationCoordinator<T>(
  runVerification: () => Promise<T>,
  onResult: (value: T) => void,
  onError: (err: unknown) => void
): { trigger: () => Promise<void>; cancel: () => void } {
  let generation = 0;
  let cancelled = false;

  return {
    async trigger() {
      if (cancelled) return;
      const callGeneration = ++generation;
      try {
        const value = await runVerification();
        if (!cancelled && callGeneration === generation) {
          onResult(value);
        }
      } catch (err) {
        if (!cancelled && callGeneration === generation) {
          onError(err);
        }
      }
    },
    cancel() {
      cancelled = true;
      generation += 1;
    },
  };
}

export function RecentOfflineReadings() {
  const isOnline = useOnlineStatus();
  const [recentItems, setRecentItems] = useState<RecentWordReadingItem[]>([]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    async function loadVerifiedOfflineReadings(): Promise<
      RecentWordReadingItem[]
    > {
      const raw = window.localStorage.getItem(RECENT_WORD_STORAGE_KEY);
      if (!raw) {
        return [];
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        return [];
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
      return checks.filter((entry) => entry.cached).map((entry) => entry.item);
    }

    const coordinator = createVerificationCoordinator(
      loadVerifiedOfflineReadings,
      (items) => setRecentItems(items),
      () => setRecentItems([])
    );

    void coordinator.trigger();

    const sw =
      "serviceWorker" in navigator ? navigator.serviceWorker : undefined;
    const unsubscribeController = subscribeToActivatedController(sw, () => {
      void coordinator.trigger();
    });

    return () => {
      coordinator.cancel();
      unsubscribeController();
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
