"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  getAllOfflineHymns,
  getBookmarkedHymnNumbers,
  getCatalogSyncMeta,
  replaceAllHymnsAtomic,
  setHymnBookmark,
  toStoredHymn,
  type StoredHymn,
} from "@/lib/offline/hymns-db";
import {
  isLegacyHymnMigrationComplete,
  reconcileLegacyHymnBookmarks,
  syncHymnBookmarkWrite,
} from "@/lib/study/hymn-bookmark-bridge";
import {
  BOOKMARKS_STORAGE_KEY,
  LIBRARY_CHANGE_EVENT,
  makeBookmarkId,
  readBookmarks,
  toggleBookmarkItem,
} from "@/lib/study/personal-library";
import type { HymnPublicRecord } from "@/types/database";

export type HymnalSyncStatus =
  | "idle"
  | "syncing"
  | "synced"
  | "offline"
  | "unavailable";

const VISIBILITY_THROTTLE_MS = 5 * 60 * 1000;
let inFlightSyncPromise: Promise<{
  status: HymnalSyncStatus;
  hymns?: StoredHymn[];
  lastSyncedAt?: string | null;
}> | null = null;
let lastGlobalCheckAt = 0;

/**
 * Shared cross-platform catalog sync routine (Android + iOS Safari) using atomic
 * full reconciliation whenever /api/hymns/version differs from local IndexedDB metadata.
 */
export async function syncHymnalCatalogIfNeeded(force = false): Promise<{
  status: HymnalSyncStatus;
  hymns?: StoredHymn[];
  lastSyncedAt?: string | null;
}> {
  if (typeof window === "undefined") {
    return { status: "idle" };
  }
  if (!window.navigator.onLine) {
    return { status: "offline" };
  }
  if (inFlightSyncPromise) {
    return inFlightSyncPromise;
  }

  const now = Date.now();
  if (!force && now - lastGlobalCheckAt < 15_000) {
    const [cached, meta] = await Promise.all([
      getAllOfflineHymns(),
      getCatalogSyncMeta(),
    ]);
    return {
      status: cached.length > 0 ? "synced" : "idle",
      hymns: cached,
      lastSyncedAt: meta?.lastSyncedAt ?? null,
    };
  }

  lastGlobalCheckAt = now;

  inFlightSyncPromise = (async () => {
    try {
      const localMeta = await getCatalogSyncMeta();
      const versionResponse = await fetch("/api/hymns/version", {
        cache: "no-cache",
      });

      if (!versionResponse.ok) {
        const existingOffline = await getAllOfflineHymns();
        return {
          status: window.navigator.onLine
            ? ("unavailable" as const)
            : ("offline" as const),
          hymns: existingOffline.length > 0 ? existingOffline : undefined,
        };
      }

      const remoteMeta = (await versionResponse.json()) as {
        version: string;
        count: number;
        maxUpdatedAt: string | null;
      };

      const existingOffline = await getAllOfflineHymns();

      if (
        !force &&
        localMeta &&
        localMeta.version === remoteMeta.version &&
        (remoteMeta.count === 0 || existingOffline.length > 0)
      ) {
        return {
          status: "synced" as const,
          hymns: existingOffline,
          lastSyncedAt: localMeta.lastSyncedAt,
        };
      }

      const headers: HeadersInit = {};
      if (!force && localMeta?.version) {
        headers["If-None-Match"] = `W/"${localMeta.version}"`;
      }

      const catalogResponse = await fetch("/api/hymns/catalog", {
        headers,
        cache: "no-cache",
      });

      if (catalogResponse.status === 304 && existingOffline.length > 0) {
        return {
          status: "synced" as const,
          hymns: existingOffline,
          lastSyncedAt: localMeta?.lastSyncedAt ?? new Date().toISOString(),
        };
      }

      if (!catalogResponse.ok) {
        return {
          status: window.navigator.onLine
            ? ("unavailable" as const)
            : ("offline" as const),
          hymns: existingOffline.length > 0 ? existingOffline : undefined,
        };
      }

      const payload = (await catalogResponse.json()) as {
        version: string;
        count: number;
        maxUpdatedAt: string | null;
        hymns: HymnPublicRecord[];
      };

      const syncedAt = new Date().toISOString();
      const stored = await replaceAllHymnsAtomic(payload.hymns, {
        version: payload.version,
        count: payload.count,
        maxUpdatedAt: payload.maxUpdatedAt,
        lastSyncedAt: syncedAt,
      });

      return {
        status: "synced" as const,
        hymns: stored,
        lastSyncedAt: syncedAt,
      };
    } catch {
      const cached = await getAllOfflineHymns();
      return {
        status: window.navigator.onLine
          ? ("unavailable" as const)
          : ("offline" as const),
        hymns: cached.length > 0 ? cached : undefined,
      };
    } finally {
      inFlightSyncPromise = null;
    }
  })();

  return inFlightSyncPromise;
}

interface UseHymnalSyncOptions {
  initialHymns?: HymnPublicRecord[];
  initialUnavailable?: boolean;
}

function readLibraryHymnNumbers(): number[] {
  return readBookmarks()
    .filter((b) => b.kind === "hymn")
    .map((b) => Number.parseInt(b.slugOrNumber, 10))
    .filter((n) => Number.isInteger(n) && n >= 1)
    .sort((a, b) => a - b);
}

function resolveDisplayedHymnBookmarks(
  legacyNumbers: readonly number[]
): number[] {
  const unified = readLibraryHymnNumbers();
  if (isLegacyHymnMigrationComplete()) {
    return unified;
  }
  return Array.from(new Set([...unified, ...legacyNumbers])).sort(
    (a, b) => a - b
  );
}

function buildHymnSubtitleForBookmark(
  hymnNumber: number,
  hymn?: Pick<HymnPublicRecord, "hymn_number" | "title_yo" | "author"> | null
): string {
  if (hymn?.author?.trim()) return `Hymn #${hymnNumber} · ${hymn.author.trim()}`;
  if (hymn?.title_yo?.trim()) return `Hymn #${hymnNumber} · ${hymn.title_yo.trim()}`;
  return `Hymn #${hymnNumber}`;
}

export function useHymnalSync(options: UseHymnalSyncOptions = {}) {
  const initialStoredRef = useRef<StoredHymn[]>(
    (options.initialHymns ?? []).map(toStoredHymn)
  );
  const initialUnavailable = Boolean(options.initialUnavailable);
  const [hymns, setHymns] = useState<StoredHymn[]>(initialStoredRef.current);
  const hymnsRef = useRef<StoredHymn[]>(initialStoredRef.current);
  const [bookmarks, setBookmarks] = useState<number[]>([]);
  const bookmarksRef = useRef<number[]>([]);
  const legacyBookmarksRef = useRef<number[]>([]);
  const [status, setStatus] = useState<HymnalSyncStatus>(
    initialUnavailable ? "unavailable" : "idle"
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(true);

  useEffect(() => {
    hymnsRef.current = hymns;
  }, [hymns]);

  useEffect(() => {
    bookmarksRef.current = bookmarks;
  }, [bookmarks]);

  const runSync = useCallback(async (force = false) => {
    if (typeof window === "undefined") return;
    setIsOnline(window.navigator.onLine);
    if (!window.navigator.onLine) {
      setStatus("offline");
      return;
    }

    setStatus("syncing");
    const result = await syncHymnalCatalogIfNeeded(force);
    if (result.hymns) {
      setHymns(result.hymns);
    }
    if (result.lastSyncedAt !== undefined) {
      setLastSyncedAt(result.lastSyncedAt);
    }
    setStatus(result.status);
  }, []);

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      if (typeof window === "undefined") return;
      setIsOnline(window.navigator.onLine);

      const [cachedHymns, savedLegacyBookmarks, meta] = await Promise.all([
        getAllOfflineHymns(),
        getBookmarkedHymnNumbers(),
        getCatalogSyncMeta(),
      ]);

      if (!active) return;

      const lookupSource =
        cachedHymns.length > 0 ? cachedHymns : initialStoredRef.current;
      const hymnsByNumber = new Map(
        lookupSource.map((h) => [h.hymn_number, h])
      );

      try {
        await reconcileLegacyHymnBookmarks(hymnsByNumber);
      } catch {
        // Non-fatal: continue hydrating cached hymns & displayed bookmarks.
      }
      if (!active) return;

      legacyBookmarksRef.current = savedLegacyBookmarks;
      const merged = resolveDisplayedHymnBookmarks(savedLegacyBookmarks);
      bookmarksRef.current = merged;
      setBookmarks(merged);

      if (meta) {
        setLastSyncedAt(meta.lastSyncedAt);
      }

      if (cachedHymns.length > 0) {
        setHymns(cachedHymns);
        setStatus(window.navigator.onLine ? "synced" : "offline");
      } else if (initialStoredRef.current.length > 0) {
        const fallbackVersion = `${initialStoredRef.current.length}:${
          initialStoredRef.current[0]?.updated_at ?? "ssr"
        }`;
        const seeded = await replaceAllHymnsAtomic(initialStoredRef.current, {
          version: fallbackVersion,
          count: initialStoredRef.current.length,
          maxUpdatedAt: initialStoredRef.current[0]?.updated_at ?? null,
          lastSyncedAt: new Date().toISOString(),
        });
        if (active) {
          setHymns(seeded);
        }
      }

      void runSync(initialUnavailable);
    }

    void bootstrap();

    const syncBookmarkState = () => {
      const next = resolveDisplayedHymnBookmarks(legacyBookmarksRef.current);
      bookmarksRef.current = next;
      setBookmarks(next);

      if (!isLegacyHymnMigrationComplete()) {
        void getBookmarkedHymnNumbers().then((latestLegacy) => {
          if (!active) return;
          legacyBookmarksRef.current = latestLegacy;
          const updated = resolveDisplayedHymnBookmarks(latestLegacy);
          bookmarksRef.current = updated;
          setBookmarks(updated);
        });
      }
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key !== null && event.key !== BOOKMARKS_STORAGE_KEY) return;
      syncBookmarkState();
    };

    const handleOnline = () => {
      setIsOnline(true);
      void runSync(true);
    };

    const handleOffline = () => {
      setIsOnline(false);
      setStatus("offline");
    };

    const handleVisibility = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastGlobalCheckAt >= VISIBILITY_THROTTLE_MS) {
        void runSync(false);
      }
    };

    window.addEventListener(LIBRARY_CHANGE_EVENT, syncBookmarkState);
    window.addEventListener("storage", handleStorage);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      active = false;
      window.removeEventListener(LIBRARY_CHANGE_EVENT, syncBookmarkState);
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [initialUnavailable, runSync]);

  const toggleBookmark = useCallback(
    async (
      hymnNumber: number,
      hymnMeta?: Pick<HymnPublicRecord, "hymn_number" | "title_en" | "title_yo" | "author">
    ) => {
      const unifiedNumbers = readLibraryHymnNumbers();
      const isDisplayedSaved = bookmarksRef.current.includes(hymnNumber);
      const isLegacyOnly =
        !isLegacyHymnMigrationComplete() &&
        isDisplayedSaved &&
        !unifiedNumbers.includes(hymnNumber);

      if (isLegacyOnly) {
        const nextLegacy = await setHymnBookmark(hymnNumber, false);
        legacyBookmarksRef.current = nextLegacy;
        const nextDisplayed = resolveDisplayedHymnBookmarks(nextLegacy);
        bookmarksRef.current = nextDisplayed;
        setBookmarks(nextDisplayed);
        return {
          ok: true as const,
          data: { saved: false, id: makeBookmarkId("hymn", hymnNumber) },
        };
      }

      const matched =
        hymnMeta ?? hymnsRef.current.find((h) => h.hymn_number === hymnNumber) ?? null;
      const res = toggleBookmarkItem({
        kind: "hymn",
        slugOrNumber: String(hymnNumber),
        title: matched?.title_en?.trim() || `Hymn #${hymnNumber}`,
        subtitle: buildHymnSubtitleForBookmark(hymnNumber, matched),
        href: `/hymns/${hymnNumber}`,
      });
      if (res.ok) {
        await syncHymnBookmarkWrite(hymnNumber, res.data.saved);
        const nextLegacy = res.data.saved
          ? Array.from(new Set([...legacyBookmarksRef.current, hymnNumber])).sort(
              (a, b) => a - b
            )
          : legacyBookmarksRef.current.filter((n) => n !== hymnNumber);
        legacyBookmarksRef.current = nextLegacy;
        const nextDisplayed = resolveDisplayedHymnBookmarks(nextLegacy);
        bookmarksRef.current = nextDisplayed;
        setBookmarks(nextDisplayed);
      }
      return res;
    },
    []
  );

  return {
    hymns,
    bookmarks,
    toggleBookmark,
    status,
    isOnline,
    lastSyncedAt,
    refreshNow: () => runSync(true),
  };
}
