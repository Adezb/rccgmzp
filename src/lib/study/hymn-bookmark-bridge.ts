"use client";

import {
  getBookmarkedHymnNumbers,
  getOfflineHymnByNumber,
  setHymnBookmark,
} from "@/lib/offline/hymns-db";
import {
  makeBookmarkId,
  readBookmarks,
  upsertBookmarkItem,
} from "@/lib/study/personal-library";
import type { HymnPublicRecord } from "@/types/database";

export const HYMN_BOOKMARKS_MIGRATED_KEY = "mzp_hymn_bookmarks_migrated_v1";

type HymnLookupItem = Pick<
  HymnPublicRecord,
  "hymn_number" | "title_en" | "title_yo" | "author"
>;

let inFlightMigration: Promise<void> | null = null;

function buildHymnSubtitle(
  hymnNumber: number,
  hymn?: HymnLookupItem | null
): string {
  if (!hymn) return `Hymn #${hymnNumber}`;
  if (hymn.author?.trim()) return `Hymn #${hymnNumber} · ${hymn.author.trim()}`;
  if (hymn.title_yo?.trim()) return `Hymn #${hymnNumber} · ${hymn.title_yo.trim()}`;
  return `Hymn #${hymnNumber}`;
}

export function isLegacyHymnMigrationComplete(
  storage?: Storage | null
): boolean {
  try {
    if (typeof window === "undefined" && storage === undefined) {
      return false;
    }
    const store = storage !== undefined ? storage : window.localStorage;
    if (!store) return false;
    return store.getItem(HYMN_BOOKMARKS_MIGRATED_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * One-time idempotent migration importing legacy IndexedDB hymn bookmarks into
 * `mzp_bookmarks_v1`. Records `mzp_hymn_bookmarks_migrated_v1` upon completion
 * so hymns subsequently removed from `/saved` are never resurrected.
 */
export async function reconcileLegacyHymnBookmarks(
  hymnsByNumber?: ReadonlyMap<number, HymnLookupItem>,
  options?: { storage?: Storage | null; readLegacyNumbers?: () => Promise<number[]> }
): Promise<void> {
  if (typeof window === "undefined" && !options?.storage) {
    return;
  }

  let store: Storage | null = null;
  try {
    store =
      options?.storage !== undefined ? options.storage : window.localStorage;
    if (!store) return;
    if (store.getItem(HYMN_BOOKMARKS_MIGRATED_KEY) === "1") {
      return;
    }
  } catch {
    return;
  }

  // Only deduplicate default browser runs (isolated unit tests pass options.storage).
  if (!options?.storage && inFlightMigration) {
    return inFlightMigration;
  }

  const run = (async () => {
    try {
      const legacyNumbers = options?.readLegacyNumbers
        ? await options.readLegacyNumbers()
        : await getBookmarkedHymnNumbers();
      const existingIds = new Set(readBookmarks(store).map((b) => b.id));

      for (const hymnNumber of legacyNumbers) {
        if (!Number.isInteger(hymnNumber) || hymnNumber < 1) continue;
        const id = makeBookmarkId("hymn", hymnNumber);
        if (existingIds.has(id)) continue;

        const lookupHymn =
          hymnsByNumber?.get(hymnNumber) ??
          (options?.readLegacyNumbers
            ? null
            : await getOfflineHymnByNumber(hymnNumber));

        const title = lookupHymn?.title_en?.trim() || `Hymn #${hymnNumber}`;
        const subtitle = buildHymnSubtitle(hymnNumber, lookupHymn);

        const res = upsertBookmarkItem(
          {
            kind: "hymn",
            slugOrNumber: String(hymnNumber),
            title,
            subtitle,
            href: `/hymns/${hymnNumber}`,
          },
          store
        );
        if (res.ok) {
          existingIds.add(id);
        } else {
          // Do not mark complete if storage was temporarily unavailable / full.
          return;
        }
      }

      try {
        store.setItem(HYMN_BOOKMARKS_MIGRATED_KEY, "1");
      } catch {
        // Non-fatal; next attempt will safely deduplicate by deterministic ID.
      }
    } finally {
      if (!options?.storage) {
        inFlightMigration = null;
      }
    }
  })();

  if (!options?.storage) {
    inFlightMigration = run;
  }
  await run;
}

/**
 * Mirrors hymn bookmark changes immediately into IndexedDB `hymns-db` so
 * `/hymns` "Saved (N)" stays synchronized across `/hymns`, `/hymns/[number]`, and `/saved`.
 */
export async function syncHymnBookmarkWrite(
  hymnNumber: number,
  saved: boolean
): Promise<void> {
  if (!Number.isInteger(hymnNumber) || hymnNumber < 1) return;
  await setHymnBookmark(hymnNumber, saved);
}
