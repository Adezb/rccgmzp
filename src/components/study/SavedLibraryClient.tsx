"use client";

import {
  ArrowRight,
  Bookmark,
  BookOpen,
  Download,
  Lock,
  Music,
  NotebookPen,
  Search,
  Trash2,
  WifiOff,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState, type MouseEvent } from "react";
import { HymnReaderClient } from "@/components/hymns/HymnReaderClient";
import { hasCachedSermonPage } from "@/components/sermons/RecentOfflineReadings";
import { Badge } from "@/components/ui/Badge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useToast } from "@/components/ui/ToastRegion";
import { useOnlineStatus } from "@/lib/offline/use-online-status";
import {
  reconcileLegacyHymnBookmarks,
  syncHymnBookmarkWrite,
} from "@/lib/study/hymn-bookmark-bridge";
import {
  exportPersonalNotesAsText,
  type BookmarkKind,
  type PersonalBookmark,
  type PersonalStudyNote,
} from "@/lib/study/personal-library";
import { usePersonalLibrary } from "@/lib/study/use-personal-library";

type SavedFilter = "all" | "sermon" | "hymn" | "notes";

interface UnifiedSavedItem {
  id: string;
  kind: BookmarkKind;
  slugOrNumber: string;
  title: string;
  subtitle: string;
  href: string;
  savedAt: string | null;
  sortTimestamp: string;
  bookmark: PersonalBookmark | null;
  note: PersonalStudyNote | null;
}

function formatSavedDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "";
  return new Intl.DateTimeFormat("en-NG", {
    dateStyle: "medium",
    timeZone: "Africa/Lagos",
  }).format(parsed);
}

export function SavedLibraryClient() {
  const isOnline = useOnlineStatus();
  const { showToast } = useToast();
  const { bookmarks, notes, hydrated, removeBookmark } = usePersonalLibrary();

  const [filter, setFilter] = useState<SavedFilter>("all");
  const [query, setQuery] = useState("");
  const [offlineHymnNumber, setOfflineHymnNumber] = useState<number | null>(
    null
  );
  const [cachedSermonSlugs, setCachedSermonSlugs] = useState<Set<string>>(
    () => new Set()
  );

  useEffect(() => {
    void reconcileLegacyHymnBookmarks();
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncLocation = () => {
      const match = window.location.pathname.match(/^\/hymns\/(\d+)\/?$/);
      if (match?.[1]) {
        const parsed = Number.parseInt(match[1], 10);
        if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 9999) {
          setOfflineHymnNumber(parsed);
          return;
        }
      }
      setOfflineHymnNumber(null);
    };
    window.addEventListener("popstate", syncLocation);
    return () => window.removeEventListener("popstate", syncLocation);
  }, []);

  const unifiedItems = useMemo<UnifiedSavedItem[]>(() => {
    const map = new Map<string, UnifiedSavedItem>();

    for (const bookmark of bookmarks) {
      map.set(bookmark.id, {
        id: bookmark.id,
        kind: bookmark.kind,
        slugOrNumber: bookmark.slugOrNumber,
        title: bookmark.title,
        subtitle: bookmark.subtitle,
        href: bookmark.href,
        savedAt: bookmark.savedAt,
        sortTimestamp: bookmark.savedAt,
        bookmark,
        note: null,
      });
    }

    for (const note of Object.values(notes)) {
      const existing = map.get(note.key);
      if (existing) {
        existing.note = note;
        if (note.updatedAt > existing.sortTimestamp) {
          existing.sortTimestamp = note.updatedAt;
        }
      } else {
        map.set(note.key, {
          id: note.key,
          kind: "sermon",
          slugOrNumber: note.slug,
          title: note.title,
          subtitle: note.subtitle ?? "Personal study note",
          href: note.href,
          savedAt: null,
          sortTimestamp: note.updatedAt,
          bookmark: null,
          note,
        });
      }
    }

    return Array.from(map.values()).sort((a, b) =>
      b.sortTimestamp.localeCompare(a.sortTimestamp)
    );
  }, [bookmarks, notes]);

  // Verify offline cache availability for sermons when offline.
  useEffect(() => {
    if (isOnline || typeof window === "undefined") return;
    let active = true;

    const sermonSlugs = unifiedItems
      .filter((item) => item.kind === "sermon")
      .map((item) => item.slugOrNumber);

    if (sermonSlugs.length === 0) return;

    Promise.all(
      sermonSlugs.map(async (slug) => ({
        slug,
        cached: await hasCachedSermonPage(slug),
      }))
    )
      .then((results) => {
        if (!active) return;
        const next = new Set<string>();
        for (const r of results) {
          if (r.cached) next.add(r.slug);
        }
        setCachedSermonSlugs(next);
      })
      .catch(() => {
        // Ignore cache lookup errors.
      });

    return () => {
      active = false;
    };
  }, [isOnline, unifiedItems]);

  const counts = useMemo(() => {
    return {
      all: unifiedItems.length,
      sermon: unifiedItems.filter((item) => item.kind === "sermon").length,
      hymn: unifiedItems.filter((item) => item.kind === "hymn").length,
      notes: unifiedItems.filter((item) => Boolean(item.note)).length,
    };
  }, [unifiedItems]);

  const visibleItems = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return unifiedItems.filter((item) => {
      if (filter === "sermon" && item.kind !== "sermon") return false;
      if (filter === "hymn" && item.kind !== "hymn") return false;
      if (filter === "notes" && !item.note) return false;

      if (!normalizedQuery) return true;
      const haystack = [
        item.title,
        item.subtitle,
        item.slugOrNumber,
        item.note?.content ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [unifiedItems, filter, query]);

  async function handleRemoveBookmark(item: UnifiedSavedItem) {
    if (!item.bookmark) return;
    const res = removeBookmark(item.bookmark.id);
    if (!res.ok) {
      showToast({
        title: "Could not remove saved item",
        description: res.message,
        tone: "error",
      });
      return;
    }

    // Refinement 3: immediately mirror hymn removals to IndexedDB so they stay removed everywhere.
    if (item.kind === "hymn") {
      const hymnNum = Number.parseInt(item.slugOrNumber, 10);
      if (Number.isInteger(hymnNum) && hymnNum >= 1) {
        await syncHymnBookmarkWrite(hymnNum, false);
      }
    }

    showToast({
      title: "Removed from saved",
      description:
        item.kind === "hymn"
          ? `Hymn #${item.slugOrNumber} removed from My Saved.`
          : `"${item.title}" removed from My Saved.`,
      tone: "info",
    });
  }

  function handleExportNotes() {
    if (unifiedItems.length === 0) return;

    const text = exportPersonalNotesAsText(bookmarks, notes);
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const objectUrl = URL.createObjectURL(blob);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = `rccg-mzp-my-notes-${dateStamp}.txt`;
    document.body.append(link);
    link.click();
    link.remove();
    // Revoke immediately after triggering download.
    URL.revokeObjectURL(objectUrl);

    showToast({
      title: "Notes exported",
      description: `Downloaded rccg-mzp-my-notes-${dateStamp}.txt`,
      tone: "success",
    });
  }

  function handleSavedHymnClick(
    event: MouseEvent<HTMLAnchorElement>,
    item: UnifiedSavedItem
  ) {
    if (
      event.defaultPrevented ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      event.button !== 0
    ) {
      return;
    }
    if (typeof window === "undefined" || item.kind !== "hymn") return;
    if (window.navigator.onLine) return;

    const hymnNumber = Number.parseInt(item.slugOrNumber, 10);
    if (!Number.isInteger(hymnNumber) || hymnNumber < 1 || hymnNumber > 9999) {
      return;
    }

    // Match HymnsCatalogClient offline behavior so IndexedDB hymns open without a failing RSC fetch.
    event.preventDefault();
    window.history.pushState({ fromSaved: true, hymnNumber }, "", item.href);
    setOfflineHymnNumber(hymnNumber);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function handleBackToSaved() {
    if (typeof window !== "undefined") {
      window.history.pushState(null, "", "/saved");
    }
    setOfflineHymnNumber(null);
  }

  if (offlineHymnNumber !== null) {
    return (
      <HymnReaderClient
        hymnNumber={offlineHymnNumber}
        initialHymn={null}
        onBackToCatalog={handleBackToSaved}
        backLabel="Back to My Saved"
      />
    );
  }

  const filterPills: ReadonlyArray<{ id: SavedFilter; label: string }> = [
    { id: "all", label: `All (${counts.all})` },
    { id: "sermon", label: `Sermons & Devotionals (${counts.sermon})` },
    { id: "hymn", label: `Hymns (${counts.hymn})` },
    { id: "notes", label: `My Notes (${counts.notes})` },
  ];

  return (
    <section className="mx-auto max-w-5xl space-y-6 overflow-x-clip px-4 py-10 sm:px-6 sm:py-14">
      {/* Privacy reassurance + export action */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#0b1d3a]/15 bg-white p-5 shadow-xs sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <div className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#f3e4b2]/60 text-[#5c4302]">
            <Lock aria-hidden="true" className="size-5" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-bold text-[#0b1d3a]">
                Stored privately on this device
              </p>
              {!isOnline ? (
                <Badge tone="gold" icon={<WifiOff className="size-3.5" />}>
                  Offline Mode
                </Badge>
              ) : null}
            </div>
            <p className="text-xs leading-relaxed text-[#475569]">
              Your saved hymns, devotionals, and study notes never leave your
              browser — zero login required. Export a backup anytime.
            </p>
          </div>
        </div>

        <Button
          variant="secondary"
          disabled={unifiedItems.length === 0}
          onClick={handleExportNotes}
          data-testid="export-notes-button"
          className="shrink-0"
        >
          <Download aria-hidden="true" className="size-4" />
          <span>Export My Notes (.txt)</span>
        </Button>
      </div>

      {/* Filters & search */}
      <div className="space-y-4 rounded-2xl border border-[#0b1d3a]/15 bg-white p-4 shadow-xs sm:p-5">
        <div
          role="group"
          aria-label="Filter saved items"
          className="flex flex-wrap items-center gap-2"
        >
          {filterPills.map((pill) => {
            const active = filter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(pill.id)}
                className={`inline-flex min-h-10 cursor-pointer items-center rounded-full border px-3.5 py-1.5 text-xs font-bold transition-colors ${
                  active
                    ? "border-[#0b1d3a] bg-[#0b1d3a] text-[#f3e4b2]"
                    : "border-[#0b1d3a]/20 bg-[#faf9f6] text-[#0b1d3a] hover:bg-[#f2eee6]"
                }`}
              >
                {pill.label}
              </button>
            );
          })}
        </div>

        <search>
          <div className="space-y-1.5">
            <label
              htmlFor="saved-library-search"
              className="text-sm font-semibold text-[#0b1d3a]"
            >
              Search saved titles and study notes
            </label>
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[#475569]"
              />
              <input
                id="saved-library-search"
                type="search"
                enterKeyHint="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search by title, hymn, or words in your notes..."
                className="min-h-11 w-full rounded-xl border border-[#475569] bg-white py-2 pr-4 pl-10 text-base text-[#0b1d3a] placeholder:text-[#64748b]"
              />
            </div>
          </div>
        </search>
      </div>

      {/* Content states */}
      {!hydrated ? (
        <Card tinted className="py-12 text-center">
          <p className="text-sm font-medium text-[#475569]">
            Loading your saved library from this device...
          </p>
        </Card>
      ) : unifiedItems.length === 0 ? (
        <Card
          tinted
          data-testid="saved-empty-state"
          className="space-y-4 py-12 text-center"
        >
          <Bookmark
            aria-hidden="true"
            className="mx-auto size-10 text-[#9a7209]"
          />
          <div className="space-y-2">
            <h2 className="font-display text-3xl font-bold text-[#0b1d3a]">
              Your Personal Library is Ready
            </h2>
            <p className="mx-auto max-w-[52ch] text-sm leading-relaxed text-[#475569]">
              Save hymns, bookmark Sunday sermons or daily devotionals, and jot
              down personal study notes as you read. Everything stays privately
              on this device.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <ButtonLink href="/sermons">
              <BookOpen aria-hidden="true" className="size-4" />
              <span>Explore Word &amp; Devotionals</span>
            </ButtonLink>
            <ButtonLink href="/hymns" variant="secondary">
              <Music aria-hidden="true" className="size-4" />
              <span>Browse Hymnal</span>
            </ButtonLink>
          </div>
        </Card>
      ) : visibleItems.length === 0 ? (
        <Card tinted className="space-y-3 py-10 text-center">
          <h2 className="font-display text-2xl font-bold text-[#0b1d3a]">
            No Matching Saved Items
          </h2>
          <p className="text-sm text-[#475569]">
            Try clearing your search or switching filter tabs.
          </p>
          <div>
            <Button
              variant="secondary"
              onClick={() => {
                setFilter("all");
                setQuery("");
              }}
            >
              Reset Filters
            </Button>
          </div>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {visibleItems.map((item) => {
            const isSermonOfflineReady =
              item.kind === "sermon" &&
              cachedSermonSlugs.has(item.slugOrNumber);

            return (
              <Card
                key={item.id}
                data-testid="saved-library-card"
                className="flex h-full flex-col justify-between gap-4 p-5"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        tone={item.kind === "hymn" ? "gold" : "navy"}
                        icon={
                          item.kind === "hymn" ? (
                            <Music className="size-3" />
                          ) : (
                            <BookOpen className="size-3" />
                          )
                        }
                      >
                        {item.kind === "hymn"
                          ? `Hymn #${item.slugOrNumber}`
                          : "Word"}
                      </Badge>
                      {item.note ? (
                        <Badge
                          tone="neutral"
                          icon={<NotebookPen className="size-3" />}
                        >
                          Has Note
                        </Badge>
                      ) : null}
                      {!isOnline && item.kind === "sermon" ? (
                        <Badge tone={isSermonOfflineReady ? "gold" : "neutral"}>
                          {isSermonOfflineReady
                            ? "Offline Ready"
                            : "Needs Connection"}
                        </Badge>
                      ) : null}
                    </div>

                    {item.bookmark ? (
                      <button
                        type="button"
                        onClick={() => void handleRemoveBookmark(item)}
                        aria-label={`Remove "${item.title}" from saved`}
                        className="inline-flex min-h-9 min-w-9 cursor-pointer items-center justify-center rounded-lg border border-[#0b1d3a]/15 text-[#475569] transition-colors hover:border-[#8b1e2d]/40 hover:bg-[#8b1e2d]/8 hover:text-[#8b1e2d]"
                      >
                        <Trash2 aria-hidden="true" className="size-4" />
                      </button>
                    ) : null}
                  </div>

                  <div className="space-y-1">
                    <h2 className="font-display text-2xl font-bold leading-snug text-[#0b1d3a]">
                      {item.title}
                    </h2>
                    {item.subtitle ? (
                      <p className="text-xs font-medium text-[#475569]">
                        {item.subtitle}
                      </p>
                    ) : null}
                  </div>

                  {item.note ? (
                    <div className="rounded-xl border-s-4 border-[#c59b27] bg-[#faf9f6] px-3.5 py-2.5">
                      <p className="line-clamp-4 whitespace-pre-line text-xs leading-relaxed text-[#16325c]">
                        {item.note.content}
                      </p>
                      <p className="mt-1.5 text-[11px] font-medium text-[#475569]">
                        Note updated {formatSavedDate(item.note.updatedAt)}
                      </p>
                    </div>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#0b1d3a]/10 pt-3">
                  <Link
                    href={item.note ? `${item.href}#personal-notes` : item.href}
                    onClick={
                      item.kind === "hymn"
                        ? (event) => handleSavedHymnClick(event, item)
                        : undefined
                    }
                    className="inline-flex min-h-10 items-center gap-1.5 text-sm font-bold text-[#16325c] underline decoration-[#9a7209]/60 underline-offset-4 hover:text-[#0b1d3a]"
                  >
                    <span>
                      {item.note
                        ? "Open & Edit Note"
                        : item.kind === "hymn"
                          ? "Open Hymn"
                          : "Read Message"}
                    </span>
                    <ArrowRight aria-hidden="true" className="size-4" />
                  </Link>

                  {item.savedAt ? (
                    <span className="text-[11px] text-[#475569]">
                      Saved {formatSavedDate(item.savedAt)}
                    </span>
                  ) : null}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </section>
  );
}
