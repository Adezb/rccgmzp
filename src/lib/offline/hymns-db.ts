"use client";

import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import { buildHymnSearchBlob } from "@/lib/hymns/text";
import type { HymnPublicRecord } from "@/types/database";

const DB_NAME = "mzp-hymnal-v1";
const DB_VERSION = 1;
const META_SYNC_KEY = "catalog_sync";
const BOOKMARKS_FALLBACK_KEY = "mzp_hymn_bookmarks_v1";

export interface StoredHymn extends HymnPublicRecord {
  search_text_en: string;
  search_text_yo: string;
}

export interface CatalogSyncMeta {
  key: string;
  version: string;
  count: number;
  maxUpdatedAt: string | null;
  lastSyncedAt: string;
}

interface BookmarkRecord {
  hymn_number: number;
  savedAt: string;
}

interface HymnalDB extends DBSchema {
  hymns: {
    key: number;
    value: StoredHymn;
  };
  meta: {
    key: string;
    value: CatalogSyncMeta;
  };
  bookmarks: {
    key: number;
    value: BookmarkRecord;
  };
}

let dbPromise: Promise<IDBPDatabase<HymnalDB>> | null = null;
let memoryHymns: StoredHymn[] = [];
let memorySyncMeta: CatalogSyncMeta | null = null;

export function toStoredHymn(hymn: HymnPublicRecord): StoredHymn {
  return {
    ...hymn,
    search_text_en: buildHymnSearchBlob(
      hymn.title_en,
      hymn.stanzas_en,
      hymn.chorus_en
    ),
    search_text_yo: buildHymnSearchBlob(
      hymn.title_yo,
      hymn.stanzas_yo,
      hymn.chorus_yo
    ),
  };
}

async function getDb(): Promise<IDBPDatabase<HymnalDB> | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return null;
  }

  try {
    if (!dbPromise) {
      dbPromise = openDB<HymnalDB>(DB_NAME, DB_VERSION, {
        upgrade(db) {
          if (!db.objectStoreNames.contains("hymns")) {
            db.createObjectStore("hymns", { keyPath: "hymn_number" });
          }
          if (!db.objectStoreNames.contains("meta")) {
            db.createObjectStore("meta", { keyPath: "key" });
          }
          if (!db.objectStoreNames.contains("bookmarks")) {
            db.createObjectStore("bookmarks", { keyPath: "hymn_number" });
          }
        },
      });
    }
    return await dbPromise;
  } catch {
    dbPromise = null;
    return null;
  }
}

export async function getAllOfflineHymns(): Promise<StoredHymn[]> {
  const db = await getDb();
  if (!db) {
    return memoryHymns;
  }

  try {
    const rows = await db.getAll("hymns");
    rows.sort((a, b) => a.hymn_number - b.hymn_number);
    memoryHymns = rows;
    return rows;
  } catch {
    return memoryHymns;
  }
}

export async function getOfflineHymnByNumber(
  hymnNumber: number
): Promise<StoredHymn | null> {
  const db = await getDb();
  if (!db) {
    return memoryHymns.find((h) => h.hymn_number === hymnNumber) ?? null;
  }

  try {
    const row = await db.get("hymns", hymnNumber);
    return row ?? null;
  } catch {
    return memoryHymns.find((h) => h.hymn_number === hymnNumber) ?? null;
  }
}

export async function getCatalogSyncMeta(): Promise<CatalogSyncMeta | null> {
  const db = await getDb();
  if (!db) {
    return memorySyncMeta;
  }

  try {
    const meta = await db.get("meta", META_SYNC_KEY);
    memorySyncMeta = meta ?? null;
    return memorySyncMeta;
  } catch {
    return memorySyncMeta;
  }
}

/**
 * Atomically replaces the entire local hymns store and sync metadata in one
 * IndexedDB readwrite transaction so edits, unpublishes, and deletes never leave stale entries.
 */
export async function replaceAllHymnsAtomic(
  hymns: ReadonlyArray<HymnPublicRecord>,
  meta: Omit<CatalogSyncMeta, "key">
): Promise<StoredHymn[]> {
  const prepared = hymns
    .map(toStoredHymn)
    .sort((a, b) => a.hymn_number - b.hymn_number);

  const metaRecord: CatalogSyncMeta = {
    key: META_SYNC_KEY,
    ...meta,
  };

  memoryHymns = prepared;
  memorySyncMeta = metaRecord;

  const db = await getDb();
  if (!db) {
    return prepared;
  }

  try {
    const tx = db.transaction(["hymns", "meta"], "readwrite");
    const hymnsStore = tx.objectStore("hymns");
    const metaStore = tx.objectStore("meta");

    await hymnsStore.clear();
    for (const item of prepared) {
      await hymnsStore.put(item);
    }
    await metaStore.put(metaRecord);
    await tx.done;
  } catch {
    // Keep memory cache usable even if storage quota is blocked.
  }

  return prepared;
}

function readFallbackBookmarks(): number[] {
  try {
    const raw = window.localStorage.getItem(BOOKMARKS_FALLBACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((n): n is number => typeof n === "number");
  } catch {
    return [];
  }
}

function writeFallbackBookmarks(numbers: number[]): void {
  try {
    window.localStorage.setItem(BOOKMARKS_FALLBACK_KEY, JSON.stringify(numbers));
  } catch {
    // Ignore private mode restrictions.
  }
}

export async function getBookmarkedHymnNumbers(): Promise<number[]> {
  const db = await getDb();
  if (!db) {
    return readFallbackBookmarks();
  }

  try {
    const rows = await db.getAll("bookmarks");
    return rows.map((row) => row.hymn_number).sort((a, b) => a - b);
  } catch {
    return readFallbackBookmarks();
  }
}

export async function setHymnBookmark(
  hymnNumber: number,
  saved: boolean
): Promise<number[]> {
  const db = await getDb();
  if (!db) {
    const current = new Set(readFallbackBookmarks());
    if (saved) {
      current.add(hymnNumber);
    } else {
      current.delete(hymnNumber);
    }
    const next = Array.from(current).sort((a, b) => a - b);
    writeFallbackBookmarks(next);
    return next;
  }

  try {
    if (saved) {
      await db.put("bookmarks", {
        hymn_number: hymnNumber,
        savedAt: new Date().toISOString(),
      });
    } else {
      await db.delete("bookmarks", hymnNumber);
    }
    const rows = await db.getAll("bookmarks");
    const next = rows.map((row) => row.hymn_number).sort((a, b) => a - b);
    writeFallbackBookmarks(next);
    return next;
  } catch {
    const current = new Set(readFallbackBookmarks());
    if (saved) {
      current.add(hymnNumber);
    } else {
      current.delete(hymnNumber);
    }
    const next = Array.from(current).sort((a, b) => a - b);
    writeFallbackBookmarks(next);
    return next;
  }
}

export async function toggleHymnBookmark(
  hymnNumber: number
): Promise<number[]> {
  const db = await getDb();
  if (!db) {
    const current = new Set(readFallbackBookmarks());
    const nextSaved = !current.has(hymnNumber);
    return setHymnBookmark(hymnNumber, nextSaved);
  }

  try {
    const existing = await db.get("bookmarks", hymnNumber);
    return setHymnBookmark(hymnNumber, !existing);
  } catch {
    const current = new Set(readFallbackBookmarks());
    return setHymnBookmark(hymnNumber, !current.has(hymnNumber));
  }
}
