import { describe, expect, it, vi } from "vitest";
import {
  HYMN_BOOKMARKS_MIGRATED_KEY,
  isLegacyHymnMigrationComplete,
  reconcileLegacyHymnBookmarks,
} from "@/lib/study/hymn-bookmark-bridge";
import {
  BOOKMARKS_STORAGE_KEY,
  deleteStudyNote,
  exportPersonalNotesAsText,
  formatExportDate,
  makeBookmarkId,
  makeNoteKey,
  MAX_BOOKMARKS,
  MAX_NOTE_LENGTH,
  parseBookmarks,
  parseStudyNotes,
  readBookmarks,
  readStudyNotes,
  removeBookmarkItem,
  saveStudyNote,
  STUDY_NOTES_STORAGE_KEY,
  toggleBookmarkItem,
  upsertBookmarkItem,
} from "@/lib/study/personal-library";

function createMemoryStorage(options?: { throwQuota?: boolean }): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      if (options?.throwQuota) {
        const err = new Error("Storage quota exceeded");
        err.name = "QuotaExceededError";
        throw err;
      }
      map.set(key, value);
    },
  };
}

describe("personal-library storage engine & legacy hymn bookmark bridge", () => {
  it("supports bookmark CRUD with deterministic IDs, deduplication, and safe href validation", () => {
    const store = createMemoryStorage();

    expect(makeBookmarkId("hymn", 12)).toBe("hymn:12");
    expect(makeBookmarkId("sermon", "faith-works")).toBe("sermon:faith-works");

    const add1 = toggleBookmarkItem(
      {
        kind: "hymn",
        slugOrNumber: "12",
        title: "Amazing Grace",
        subtitle: "Hymn #12",
        href: "/hymns/12",
        savedAt: "2026-12-30T10:00:00.000Z",
      },
      store
    );
    expect(add1).toEqual({ ok: true, data: { saved: true, id: "hymn:12" } });

    // Upsert with same deterministic ID deduplicates cleanly
    const update1 = upsertBookmarkItem(
      {
        kind: "hymn",
        slugOrNumber: "12",
        title: "Amazing Grace (Updated)",
        subtitle: "Hymn #12 · John Newton",
        href: "/hymns/12",
        savedAt: "2026-12-31T10:00:00.000Z",
      },
      store
    );
    expect(update1.ok).toBe(true);
    expect(readBookmarks(store)).toHaveLength(1);
    expect(readBookmarks(store)[0]?.title).toBe("Amazing Grace (Updated)");

    // Rejects unsafe external href
    const badHref = upsertBookmarkItem(
      {
        kind: "sermon",
        slugOrNumber: "evil",
        title: "Bad Link",
        subtitle: "Bad",
        href: "https://evil.example/steal",
      },
      store
    );
    expect(badHref.ok).toBe(false);

    // Toggle off removes cleanly
    const removed = toggleBookmarkItem(
      {
        kind: "hymn",
        slugOrNumber: "12",
        title: "Amazing Grace",
        subtitle: "Hymn #12",
        href: "/hymns/12",
      },
      store
    );
    expect(removed).toEqual({ ok: true, data: { saved: false, id: "hymn:12" } });
    expect(readBookmarks(store)).toHaveLength(0);
  });

  it("enforces MAX_BOOKMARKS (200) cap and returns structured limit_reached error", () => {
    const store = createMemoryStorage();
    for (let i = 1; i <= MAX_BOOKMARKS; i += 1) {
      const res = upsertBookmarkItem(
        {
          kind: "hymn",
          slugOrNumber: String(i),
          title: `Hymn ${i}`,
          subtitle: `Hymn #${i}`,
          href: `/hymns/${i}`,
        },
        store
      );
      expect(res.ok).toBe(true);
    }

    const overflow = upsertBookmarkItem(
      {
        kind: "hymn",
        slugOrNumber: "201",
        title: "Hymn 201",
        subtitle: "Hymn #201",
        href: "/hymns/201",
      },
      store
    );
    expect(overflow.ok).toBe(false);
    if (!overflow.ok) {
      expect(overflow.error).toBe("limit_reached");
    }
  });

  it("clamps study notes at 5,000 chars, deletes empty notes, and recovers from corrupted JSON", () => {
    const store = createMemoryStorage();

    // Corrupted storage never throws
    store.setItem(BOOKMARKS_STORAGE_KEY, "{not valid json");
    store.setItem(STUDY_NOTES_STORAGE_KEY, "<<<broken>>>");
    expect(readBookmarks(store)).toEqual([]);
    expect(readStudyNotes(store)).toEqual({});
    expect(parseBookmarks('[{"kind":"hymn","slugOrNumber":"1","title":"X","href":"javascript:alert(1)"}]')).toEqual([]);
    expect(parseStudyNotes('["not-an-object"]')).toEqual({});

    const oversized = "A".repeat(MAX_NOTE_LENGTH + 250);
    const saved = saveStudyNote(
      {
        sermonId: "11111111-1111-4111-8111-111111111111",
        slug: "walking-in-grace",
        title: "Walking in Grace",
        subtitle: "Sermons · Pastor",
        href: "/sermons/walking-in-grace",
        content: oversized,
        updatedAt: "2026-12-31T08:00:00.000Z",
      },
      store
    );
    expect(saved.ok).toBe(true);
    if (saved.ok) {
      expect(saved.data.note?.content).toHaveLength(MAX_NOTE_LENGTH);
    }

    // Saving whitespace-only deletes the note key cleanly
    const cleared = saveStudyNote(
      {
        slug: "walking-in-grace",
        title: "Walking in Grace",
        href: "/sermons/walking-in-grace",
        content: "   \n\t  ",
      },
      store
    );
    expect(cleared).toEqual({
      ok: true,
      data: { note: null, deleted: true },
    });
    expect(readStudyNotes(store)[makeNoteKey("walking-in-grace")]).toBeUndefined();

    // Explicit deleteStudyNote on missing key is idempotent
    expect(deleteStudyNote("sermon:nonexistent", store)).toEqual({
      ok: true,
      data: { deleted: false },
    });
  });

  it("handles QuotaExceededError gracefully with structured error response", () => {
    const quotaStore = createMemoryStorage({ throwQuota: true });

    const bmRes = upsertBookmarkItem(
      {
        kind: "sermon",
        slugOrNumber: "grace",
        title: "Grace",
        subtitle: "Sermons",
        href: "/sermons/grace",
      },
      quotaStore
    );
    expect(bmRes.ok).toBe(false);
    if (!bmRes.ok) {
      expect(bmRes.error).toBe("quota_exceeded");
      expect(bmRes.message).toContain("full");
    }

    const noteRes = saveStudyNote(
      {
        slug: "grace",
        title: "Grace",
        href: "/sermons/grace",
        content: "Key verse: 2 Cor 12:9",
      },
      quotaStore
    );
    expect(noteRes.ok).toBe(false);
    if (!noteRes.ok) {
      expect(noteRes.error).toBe("quota_exceeded");
    }
  });

  it("exports human-readable plain text with notes, saved sermons, and saved hymns", () => {
    const text = exportPersonalNotesAsText(
      [
        {
          id: "sermon:grace",
          kind: "sermon",
          slugOrNumber: "grace",
          title: "Sufficient Grace",
          subtitle: "Sermons · Pastor",
          href: "/sermons/grace",
          savedAt: "2026-12-30T09:00:00.000Z",
        },
        {
          id: "hymn:12",
          kind: "hymn",
          slugOrNumber: "12",
          title: "Amazing Grace",
          subtitle: "Hymn #12 · John Newton",
          href: "/hymns/12",
          savedAt: "2026-12-30T08:00:00.000Z",
        },
      ],
      {
        "sermon:grace": {
          key: "sermon:grace",
          slug: "grace",
          title: "Sufficient Grace",
          subtitle: "Sermons · Pastor",
          href: "/sermons/grace",
          content: "Lord, help me rely fully on Your strength this week.",
          updatedAt: "2026-12-31T08:30:00.000Z",
        },
      },
      new Date("2026-12-31T09:00:00.000Z")
    );

    expect(text).toContain("RCCG MOUNT ZION PARISH — MY SAVED & STUDY NOTES");
    expect(text).toContain("PERSONAL STUDY NOTES (1)");
    expect(text).toContain("Lord, help me rely fully on Your strength this week.");
    expect(text).toContain("https://rccgmzp.com/sermons/grace#personal-notes");
    expect(text).toContain("SAVED SERMONS & DEVOTIONALS (1)");
    expect(text).toContain("Sufficient Grace");
    expect(text).toContain("SAVED HYMNS (1)");
    expect(text).toContain("Amazing Grace");
    expect(text).toContain("https://rccgmzp.com/hymns/12");
  });

  it("migrates legacy IndexedDB hymn bookmarks once and never resurrects a hymn removed from /saved", async () => {
    const store = createMemoryStorage();
    const readLegacyNumbers = vi.fn(async () => [12, 45]);
    const hymnsByNumber = new Map([
      [
        12,
        {
          hymn_number: 12,
          title_en: "Amazing Grace",
          title_yo: null,
          author: "John Newton",
        },
      ],
    ]);

    await reconcileLegacyHymnBookmarks(hymnsByNumber, {
      storage: store,
      readLegacyNumbers,
    });

    expect(store.getItem(HYMN_BOOKMARKS_MIGRATED_KEY)).toBe("1");
    expect(readLegacyNumbers).toHaveBeenCalledTimes(1);
    const afterMigrate = readBookmarks(store);
    expect(afterMigrate.map((b) => b.id).sort()).toEqual(["hymn:12", "hymn:45"]);
    expect(afterMigrate.find((b) => b.id === "hymn:12")?.title).toBe(
      "Amazing Grace"
    );
    expect(afterMigrate.find((b) => b.id === "hymn:45")?.title).toBe(
      "Hymn #45"
    );

    // Simulate user removing hymn:12 on /saved
    removeBookmarkItem("hymn:12", store);
    expect(readBookmarks(store).map((b) => b.id)).toEqual(["hymn:45"]);

    // Subsequent reconcile MUST no-op and MUST NOT resurrect hymn:12
    await reconcileLegacyHymnBookmarks(hymnsByNumber, {
      storage: store,
      readLegacyNumbers,
    });
    expect(readLegacyNumbers).toHaveBeenCalledTimes(1);
    expect(readBookmarks(store).map((b) => b.id)).toEqual(["hymn:45"]);
  });

  it("normalizes malformed timestamps safely during parse and export", () => {
    const parsedNotes = parseStudyNotes(
      JSON.stringify({
        "sermon:bad-date": {
          key: "sermon:bad-date",
          slug: "bad-date",
          title: "Bad Date Sermon",
          href: "/sermons/bad-date",
          content: "Still exportable.",
          updatedAt: "not-a-real-date",
        },
      })
    );
    expect(parsedNotes["sermon:bad-date"]?.updatedAt).toBe(
      new Date(0).toISOString()
    );

    const parsedBookmarks = parseBookmarks(
      JSON.stringify([
        {
          kind: "hymn",
          slugOrNumber: "7",
          title: "Hymn 7",
          subtitle: "Hymn #7",
          href: "/hymns/7",
          savedAt: "invalid-timestamp",
        },
      ])
    );
    expect(parsedBookmarks[0]?.savedAt).toBe(new Date(0).toISOString());

    expect(formatExportDate(new Date("not-a-date"))).toBe("Date unavailable");
    expect(() =>
      exportPersonalNotesAsText(
        parsedBookmarks,
        parsedNotes,
        new Date("not-a-date")
      )
    ).not.toThrow();
    const exported = exportPersonalNotesAsText(
      parsedBookmarks,
      parsedNotes,
      new Date("not-a-date")
    );
    expect(exported).toContain("Exported: Date unavailable (WAT)");
    expect(exported).toContain("Still exportable.");
  });

  it("skips legacy hymn bookmark migration gracefully when localStorage getter throws SecurityError", async () => {
    const originalWindow = globalThis.window;
    const securityErrorWindow = {
      get localStorage(): Storage {
        const err = new Error("Access denied");
        err.name = "SecurityError";
        throw err;
      },
    };
    Object.defineProperty(globalThis, "window", {
      value: securityErrorWindow,
      configurable: true,
    });

    try {
      const readLegacyNumbers = vi.fn(async () => [1, 2]);
      await expect(
        reconcileLegacyHymnBookmarks(undefined, { readLegacyNumbers })
      ).resolves.toBeUndefined();
      expect(readLegacyNumbers).not.toHaveBeenCalled();
      expect(isLegacyHymnMigrationComplete()).toBe(false);
    } finally {
      Object.defineProperty(globalThis, "window", {
        value: originalWindow,
        configurable: true,
      });
    }
  });
});
