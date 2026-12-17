"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  getAllOfflineHymns,
  getBookmarkedHymnNumbers,
  getCatalogSyncMeta,
  replaceAllHymnsAtomic,
  toggleHymnBookmark,
  toStoredHymn,
  type StoredHymn,
} from "@/lib/offline/hymns-db";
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

export function useHymnalSync(options: UseHymnalSyncOptions = {}) {
  const initialStoredRef = useRef<StoredHymn[]>(
    (options.initialHymns ?? []).map(toStoredHymn)
  );
  const initialUnavailable = Boolean(options.initialUnavailable);
  const [hymns, setHymns] = useState<StoredHymn[]>(initialStoredRef.current);
  const [bookmarks, setBookmarks] = useState<number[]>([]);
  const [status, setStatus] = useState<HymnalSyncStatus>(
    initialUnavailable ? "unavailable" : "idle"
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(true);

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

      const [cachedHymns, savedBookmarks, meta] = await Promise.all([
        getAllOfflineHymns(),
        getBookmarkedHymnNumbers(),
        getCatalogSyncMeta(),
      ]);

      if (!active) return;

      setBookmarks(savedBookmarks);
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

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      active = false;
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [initialUnavailable, runSync]);

  const toggleBookmark = useCallback(async (hymnNumber: number) => {
    const next = await toggleHymnBookmark(hymnNumber);
    setBookmarks(next);
  }, []);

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
