export const BOOKMARKS_STORAGE_KEY = "mzp_bookmarks_v1";
export const STUDY_NOTES_STORAGE_KEY = "mzp_study_notes_v1";
export const LIBRARY_CHANGE_EVENT = "mzp-library-change";

export const MAX_BOOKMARKS = 200;
export const MAX_STUDY_NOTES = 200;
export const MAX_NOTE_LENGTH = 5000;

export type BookmarkKind = "sermon" | "hymn";

export interface PersonalBookmark {
  id: string;
  kind: BookmarkKind;
  slugOrNumber: string;
  title: string;
  subtitle: string;
  href: string;
  savedAt: string;
}

export interface BookmarkInput {
  kind: BookmarkKind;
  slugOrNumber: string;
  title: string;
  subtitle: string;
  href: string;
  savedAt?: string;
}

export interface PersonalStudyNote {
  key: string;
  sermonId?: string;
  slug: string;
  title: string;
  subtitle?: string;
  href: string;
  content: string;
  updatedAt: string;
}

export interface StudyNoteInput {
  sermonId?: string;
  slug: string;
  title: string;
  subtitle?: string;
  href: string;
  content: string;
  updatedAt?: string;
}

export type StorageWriteErrorCode =
  | "quota_exceeded"
  | "limit_reached"
  | "storage_unavailable"
  | "invalid_input";

export type StorageWriteResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: StorageWriteErrorCode; message: string };

const SAFE_INTERNAL_HREF_REGEX = /^\/(sermons|hymns)\/[A-Za-z0-9._~-]+$/;

export function makeBookmarkId(
  kind: BookmarkKind,
  slugOrNumber: string | number
): string {
  return `${kind}:${String(slugOrNumber).trim()}`;
}

export function makeNoteKey(slug: string): string {
  return `sermon:${slug.trim()}`;
}

function isSafeInternalHref(href: string, kind: BookmarkKind): boolean {
  const trimmed = href.trim();
  if (!SAFE_INTERNAL_HREF_REGEX.test(trimmed)) return false;
  return trimmed.startsWith(kind === "hymn" ? "/hymns/" : "/sermons/");
}

function isQuotaError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const name = "name" in err ? String((err as { name?: unknown }).name) : "";
  const code = "code" in err ? Number((err as { code?: unknown }).code) : 0;
  return (
    name === "QuotaExceededError" ||
    name === "NS_ERROR_DOM_QUOTA_REACHED" ||
    code === 22 ||
    code === 1014
  );
}

function dispatchLibraryChange(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(LIBRARY_CHANGE_EVENT));
}

function getStorage(storage?: Storage | null): Storage | null {
  if (storage !== undefined) return storage;
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function normalizeIsoTimestamp(raw: unknown): string {
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (trimmed && Number.isFinite(Date.parse(trimmed))) {
      return trimmed;
    }
  }
  return new Date(0).toISOString();
}

export function parseBookmarks(raw: string | null): PersonalBookmark[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const seen = new Set<string>();
    const valid: PersonalBookmark[] = [];

    for (const item of parsed) {
      if (!item || typeof item !== "object" || Array.isArray(item)) continue;
      const obj = item as Record<string, unknown>;
      const kind = obj.kind === "hymn" || obj.kind === "sermon" ? obj.kind : null;
      const slugOrNumber =
        typeof obj.slugOrNumber === "string"
          ? obj.slugOrNumber.trim()
          : typeof obj.slugOrNumber === "number" && Number.isFinite(obj.slugOrNumber)
            ? String(obj.slugOrNumber)
            : "";
      const title = typeof obj.title === "string" ? obj.title.trim() : "";
      const subtitle =
        typeof obj.subtitle === "string" ? obj.subtitle.trim() : "";
      const href = typeof obj.href === "string" ? obj.href.trim() : "";
      const savedAt = normalizeIsoTimestamp(obj.savedAt);

      if (!kind || !slugOrNumber || !title || !isSafeInternalHref(href, kind)) {
        continue;
      }

      const id = makeBookmarkId(kind, slugOrNumber);
      if (seen.has(id)) continue;
      seen.add(id);

      valid.push({
        id,
        kind,
        slugOrNumber,
        title: title.slice(0, 200),
        subtitle: subtitle.slice(0, 200),
        href,
        savedAt,
      });
    }

    valid.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
    return valid.slice(0, MAX_BOOKMARKS);
  } catch {
    return [];
  }
}

export function parseStudyNotes(
  raw: string | null
): Record<string, PersonalStudyNote> {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }

    const entries: PersonalStudyNote[] = [];

    for (const [rawKey, item] of Object.entries(parsed)) {
      if (!item || typeof item !== "object" || Array.isArray(item)) continue;
      const obj = item as Record<string, unknown>;
      const slug = typeof obj.slug === "string" ? obj.slug.trim() : "";
      const title = typeof obj.title === "string" ? obj.title.trim() : "";
      const subtitle =
        typeof obj.subtitle === "string" && obj.subtitle.trim()
          ? obj.subtitle.trim().slice(0, 200)
          : undefined;
      const href =
        typeof obj.href === "string" && obj.href.trim()
          ? obj.href.trim()
          : slug
            ? `/sermons/${slug}`
            : "";
      const content =
        typeof obj.content === "string"
          ? obj.content.slice(0, MAX_NOTE_LENGTH)
          : "";
      const sermonId =
        typeof obj.sermonId === "string" && obj.sermonId.trim()
          ? obj.sermonId.trim()
          : undefined;
      const updatedAt = normalizeIsoTimestamp(obj.updatedAt);

      if (
        !slug ||
        !title ||
        !isSafeInternalHref(href, "sermon") ||
        !content.trim()
      ) {
        continue;
      }

      const canonicalKey = makeNoteKey(slug);
      if (rawKey !== canonicalKey && rawKey.startsWith("sermon:")) {
        continue;
      }

      entries.push({
        key: canonicalKey,
        ...(sermonId ? { sermonId } : {}),
        slug,
        title: title.slice(0, 200),
        ...(subtitle ? { subtitle } : {}),
        href,
        content,
        updatedAt,
      });
    }

    entries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const bounded: Record<string, PersonalStudyNote> = {};
    for (const note of entries.slice(0, MAX_STUDY_NOTES)) {
      bounded[note.key] = note;
    }
    return bounded;
  } catch {
    return {};
  }
}

export function readBookmarks(storage?: Storage | null): PersonalBookmark[] {
  const store = getStorage(storage);
  if (!store) return [];
  try {
    return parseBookmarks(store.getItem(BOOKMARKS_STORAGE_KEY));
  } catch {
    return [];
  }
}

export function readStudyNotes(
  storage?: Storage | null
): Record<string, PersonalStudyNote> {
  const store = getStorage(storage);
  if (!store) return {};
  try {
    return parseStudyNotes(store.getItem(STUDY_NOTES_STORAGE_KEY));
  } catch {
    return {};
  }
}

function writeJsonValue(
  store: Storage,
  key: string,
  value: unknown
): StorageWriteResult<void> {
  try {
    store.setItem(key, JSON.stringify(value));
    if (storageMatchesWindowLocalStorage(store)) {
      dispatchLibraryChange();
    }
    return { ok: true, data: undefined };
  } catch (err) {
    if (isQuotaError(err)) {
      return {
        ok: false,
        error: "quota_exceeded",
        message:
          "This device's local storage is full. Export or clear old notes to save new items.",
      };
    }
    return {
      ok: false,
      error: "storage_unavailable",
      message:
        "Could not save on this device right now. Private browsing may restrict local storage.",
    };
  }
}

function storageMatchesWindowLocalStorage(store: Storage): boolean {
  if (typeof window === "undefined") return false;
  try {
    return store === window.localStorage;
  } catch {
    return false;
  }
}

export function upsertBookmarkItem(
  input: BookmarkInput,
  storage?: Storage | null
): StorageWriteResult<{ saved: boolean; bookmark: PersonalBookmark }> {
  const store = getStorage(storage);
  if (!store) {
    return {
      ok: false,
      error: "storage_unavailable",
      message: "Local storage is unavailable on this device.",
    };
  }

  const slugOrNumber = input.slugOrNumber.trim();
  const title = input.title.trim();
  const subtitle = input.subtitle.trim();
  const href = input.href.trim();

  if (!slugOrNumber || !title || !isSafeInternalHref(href, input.kind)) {
    return {
      ok: false,
      error: "invalid_input",
      message: "Invalid bookmark details.",
    };
  }

  const id = makeBookmarkId(input.kind, slugOrNumber);
  const current = readBookmarks(store);
  const existingIdx = current.findIndex((b) => b.id === id);

  if (existingIdx === -1 && current.length >= MAX_BOOKMARKS) {
    return {
      ok: false,
      error: "limit_reached",
      message: `You have reached the maximum of ${MAX_BOOKMARKS} saved items on this device. Remove one to save another.`,
    };
  }

  const bookmark: PersonalBookmark = {
    id,
    kind: input.kind,
    slugOrNumber,
    title: title.slice(0, 200),
    subtitle: subtitle.slice(0, 200),
    href,
    savedAt: input.savedAt ?? new Date().toISOString(),
  };

  const next = [
    bookmark,
    ...current.filter((item) => item.id !== id),
  ].sort((a, b) => b.savedAt.localeCompare(a.savedAt));

  const writeRes = writeJsonValue(store, BOOKMARKS_STORAGE_KEY, next);
  if (!writeRes.ok) return writeRes;

  return { ok: true, data: { saved: true, bookmark } };
}

export function removeBookmarkItem(
  id: string,
  storage?: Storage | null
): StorageWriteResult<{ removed: boolean }> {
  const store = getStorage(storage);
  if (!store) {
    return {
      ok: false,
      error: "storage_unavailable",
      message: "Local storage is unavailable on this device.",
    };
  }

  const current = readBookmarks(store);
  const next = current.filter((item) => item.id !== id);
  if (next.length === current.length) {
    return { ok: true, data: { removed: false } };
  }

  const writeRes = writeJsonValue(store, BOOKMARKS_STORAGE_KEY, next);
  if (!writeRes.ok) return writeRes;

  return { ok: true, data: { removed: true } };
}

export function toggleBookmarkItem(
  input: BookmarkInput,
  storage?: Storage | null
): StorageWriteResult<{ saved: boolean; id: string }> {
  const id = makeBookmarkId(input.kind, input.slugOrNumber);
  const current = readBookmarks(storage);
  const exists = current.some((item) => item.id === id);

  if (exists) {
    const res = removeBookmarkItem(id, storage);
    if (!res.ok) return res;
    return { ok: true, data: { saved: false, id } };
  }

  const res = upsertBookmarkItem(input, storage);
  if (!res.ok) return res;
  return { ok: true, data: { saved: true, id } };
}

export function saveStudyNote(
  input: StudyNoteInput,
  storage?: Storage | null
): StorageWriteResult<{ note: PersonalStudyNote | null; deleted: boolean }> {
  const store = getStorage(storage);
  if (!store) {
    return {
      ok: false,
      error: "storage_unavailable",
      message: "Local storage is unavailable on this device.",
    };
  }

  const slug = input.slug.trim();
  const title = input.title.trim();
  const href = input.href.trim() || `/sermons/${slug}`;
  if (!slug || !title || !isSafeInternalHref(href, "sermon")) {
    return {
      ok: false,
      error: "invalid_input",
      message: "Invalid study note details.",
    };
  }

  const key = makeNoteKey(slug);
  const clampedContent = input.content.slice(0, MAX_NOTE_LENGTH);
  const current = readStudyNotes(store);

  // Clearing / whitespace-only content deletes the entry cleanly.
  if (!clampedContent.trim()) {
    if (!(key in current)) {
      return { ok: true, data: { note: null, deleted: false } };
    }
    delete current[key];
    const writeRes = writeJsonValue(store, STUDY_NOTES_STORAGE_KEY, current);
    if (!writeRes.ok) return writeRes;
    return { ok: true, data: { note: null, deleted: true } };
  }

  if (!(key in current) && Object.keys(current).length >= MAX_STUDY_NOTES) {
    return {
      ok: false,
      error: "limit_reached",
      message: `You have reached the maximum of ${MAX_STUDY_NOTES} personal study notes on this device. Export or clear one first.`,
    };
  }

  const subtitle = input.subtitle?.trim().slice(0, 200);
  const note: PersonalStudyNote = {
    key,
    ...(input.sermonId ? { sermonId: input.sermonId } : {}),
    slug,
    title: title.slice(0, 200),
    ...(subtitle ? { subtitle } : {}),
    href,
    content: clampedContent,
    updatedAt: input.updatedAt ?? new Date().toISOString(),
  };

  current[key] = note;
  const writeRes = writeJsonValue(store, STUDY_NOTES_STORAGE_KEY, current);
  if (!writeRes.ok) return writeRes;

  return { ok: true, data: { note, deleted: false } };
}

export function deleteStudyNote(
  key: string,
  storage?: Storage | null
): StorageWriteResult<{ deleted: boolean }> {
  const store = getStorage(storage);
  if (!store) {
    return {
      ok: false,
      error: "storage_unavailable",
      message: "Local storage is unavailable on this device.",
    };
  }

  const current = readStudyNotes(store);
  if (!(key in current)) {
    return { ok: true, data: { deleted: false } };
  }

  delete current[key];
  const writeRes = writeJsonValue(store, STUDY_NOTES_STORAGE_KEY, current);
  if (!writeRes.ok) return writeRes;

  return { ok: true, data: { deleted: true } };
}

export function formatExportDate(date: Date): string {
  if (!Number.isFinite(date.getTime())) {
    return "Date unavailable";
  }
  try {
    return new Intl.DateTimeFormat("en-NG", {
      dateStyle: "long",
      timeStyle: "short",
      timeZone: "Africa/Lagos",
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

export function exportPersonalNotesAsText(
  bookmarks: readonly PersonalBookmark[],
  notes: Readonly<Record<string, PersonalStudyNote>>,
  exportedAt: Date = new Date()
): string {
  const lines: string[] = [
    "RCCG MOUNT ZION PARISH — MY SAVED & STUDY NOTES",
    "================================================",
    `Exported: ${formatExportDate(exportedAt)} (WAT)`,
    "Privacy: Stored strictly on your device — never uploaded to church servers.",
    "",
  ];

  const sortedNotes = Object.values(notes).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt)
  );
  const sermonBookmarks = bookmarks.filter((b) => b.kind === "sermon");
  const hymnBookmarks = bookmarks.filter((b) => b.kind === "hymn");

  lines.push(`PERSONAL STUDY NOTES (${sortedNotes.length})`);
  lines.push("------------------------------------------------");
  if (sortedNotes.length === 0) {
    lines.push("No study notes saved yet.");
  } else {
    sortedNotes.forEach((note, index) => {
      if (index > 0) lines.push("");
      lines.push(`${index + 1}. ${note.title}`);
      if (note.subtitle) {
        lines.push(`   ${note.subtitle}`);
      }
      lines.push(`   Link: https://rccgmzp.com${note.href}#personal-notes`);
      lines.push(`   Updated: ${formatExportDate(new Date(note.updatedAt))}`);
      lines.push("");
      lines.push(note.content);
    });
  }

  lines.push("");
  lines.push(`SAVED SERMONS & DEVOTIONALS (${sermonBookmarks.length})`);
  lines.push("------------------------------------------------");
  if (sermonBookmarks.length === 0) {
    lines.push("No sermons or devotionals saved yet.");
  } else {
    sermonBookmarks.forEach((item, index) => {
      lines.push(
        `${index + 1}. ${item.title}${item.subtitle ? ` — ${item.subtitle}` : ""}`
      );
      lines.push(`   https://rccgmzp.com${item.href}`);
    });
  }

  lines.push("");
  lines.push(`SAVED HYMNS (${hymnBookmarks.length})`);
  lines.push("------------------------------------------------");
  if (hymnBookmarks.length === 0) {
    lines.push("No hymns saved yet.");
  } else {
    hymnBookmarks.forEach((item, index) => {
      lines.push(
        `${index + 1}. ${item.title}${item.subtitle ? ` — ${item.subtitle}` : ""}`
      );
      lines.push(`   https://rccgmzp.com${item.href}`);
    });
  }

  lines.push("");
  return lines.join("\n");
}
