"use client";

import { useCallback, useSyncExternalStore } from "react";
import {
  BOOKMARKS_STORAGE_KEY,
  deleteStudyNote,
  LIBRARY_CHANGE_EVENT,
  makeBookmarkId,
  makeNoteKey,
  parseBookmarks,
  parseStudyNotes,
  removeBookmarkItem,
  saveStudyNote,
  STUDY_NOTES_STORAGE_KEY,
  toggleBookmarkItem,
  type BookmarkInput,
  type BookmarkKind,
  type PersonalBookmark,
  type PersonalStudyNote,
  type StudyNoteInput,
} from "@/lib/study/personal-library";

export interface PersonalLibrarySnapshot {
  bookmarks: readonly PersonalBookmark[];
  notes: Readonly<Record<string, PersonalStudyNote>>;
  totalCount: number;
  hydrated: boolean;
}

const EMPTY_LIBRARY_SNAPSHOT: PersonalLibrarySnapshot = Object.freeze({
  bookmarks: Object.freeze([]),
  notes: Object.freeze({}),
  totalCount: 0,
  hydrated: false,
});

let cachedRawBookmarks: string | null = null;
let cachedRawNotes: string | null = null;
let cachedSnapshot: PersonalLibrarySnapshot | null = null;

function computeTotalCount(
  bookmarks: readonly PersonalBookmark[],
  notes: Readonly<Record<string, PersonalStudyNote>>
): number {
  const keys = new Set<string>();
  for (const bookmark of bookmarks) {
    keys.add(bookmark.id);
  }
  for (const noteKey of Object.keys(notes)) {
    keys.add(noteKey);
  }
  return keys.size;
}

function getClientSnapshot(): PersonalLibrarySnapshot {
  if (typeof window === "undefined") {
    return EMPTY_LIBRARY_SNAPSHOT;
  }

  let rawBookmarks: string | null = null;
  let rawNotes: string | null = null;
  try {
    rawBookmarks = window.localStorage.getItem(BOOKMARKS_STORAGE_KEY);
    rawNotes = window.localStorage.getItem(STUDY_NOTES_STORAGE_KEY);
  } catch {
    return EMPTY_LIBRARY_SNAPSHOT;
  }

  if (
    cachedSnapshot !== null &&
    rawBookmarks === cachedRawBookmarks &&
    rawNotes === cachedRawNotes
  ) {
    return cachedSnapshot;
  }

  const bookmarks = parseBookmarks(rawBookmarks);
  const notes = parseStudyNotes(rawNotes);
  cachedRawBookmarks = rawBookmarks;
  cachedRawNotes = rawNotes;
  cachedSnapshot = {
    bookmarks,
    notes,
    totalCount: computeTotalCount(bookmarks, notes),
    hydrated: true,
  };
  return cachedSnapshot;
}

function getServerSnapshot(): PersonalLibrarySnapshot {
  return EMPTY_LIBRARY_SNAPSHOT;
}

function subscribe(callback: () => void): () => void {
  if (typeof window === "undefined") {
    return () => undefined;
  }

  const handleStorage = (event: StorageEvent) => {
    if (
      event.key !== null &&
      event.key !== BOOKMARKS_STORAGE_KEY &&
      event.key !== STUDY_NOTES_STORAGE_KEY
    ) {
      return;
    }
    callback();
  };

  window.addEventListener("storage", handleStorage);
  window.addEventListener(LIBRARY_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(LIBRARY_CHANGE_EVENT, callback);
  };
}

/**
 * SSR-safe hook exposing on-device bookmarks & personal study notes via
 * `useSyncExternalStore` with a cached client snapshot (zero hydration mismatch).
 */
export function usePersonalLibrary() {
  const snapshot = useSyncExternalStore(
    subscribe,
    getClientSnapshot,
    getServerSnapshot
  );

  const isBookmarked = useCallback(
    (kind: BookmarkKind, slugOrNumber: string | number) => {
      const targetId = makeBookmarkId(kind, slugOrNumber);
      return snapshot.bookmarks.some((b) => b.id === targetId);
    },
    [snapshot.bookmarks]
  );

  const getNote = useCallback(
    (slug: string): PersonalStudyNote | null => {
      return snapshot.notes[makeNoteKey(slug)] ?? null;
    },
    [snapshot.notes]
  );

  const toggleBookmark = useCallback((input: BookmarkInput) => {
    return toggleBookmarkItem(input);
  }, []);

  const removeBookmark = useCallback((id: string) => {
    return removeBookmarkItem(id);
  }, []);

  const saveNote = useCallback((input: StudyNoteInput) => {
    return saveStudyNote(input);
  }, []);

  const deleteNote = useCallback((key: string) => {
    return deleteStudyNote(key);
  }, []);

  return {
    bookmarks: snapshot.bookmarks,
    notes: snapshot.notes,
    totalCount: snapshot.totalCount,
    hydrated: snapshot.hydrated,
    isBookmarked,
    getNote,
    toggleBookmark,
    removeBookmark,
    saveNote,
    deleteNote,
  };
}
