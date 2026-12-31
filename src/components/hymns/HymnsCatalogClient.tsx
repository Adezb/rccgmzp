"use client";

import {
  ArrowRight,
  Bookmark,
  BookOpen,
  CheckCircle2,
  Languages,
  Radio,
  RefreshCw,
  Search,
  WifiOff,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState, type MouseEvent } from "react";
import { PageHero } from "@/components/PageHero";
import { HymnReaderClient } from "@/components/hymns/HymnReaderClient";
import { SavedLibraryHubPill } from "@/components/study/SavedLibraryHubPill";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { matchesHymnSearch, normalizeYorubaDisplay } from "@/lib/hymns/text";
import { useHymnalSync } from "@/lib/offline/use-hymnal-sync";
import type { HymnPublicRecord, ProjectionLanguage } from "@/types/database";

export interface ActiveSanctuaryHymn {
  hymn_number: number;
  title_en: string;
  title_yo: string | null;
  language: ProjectionLanguage;
}

type CatalogFilter = "all" | "en" | "yo" | "saved";

interface HymnsCatalogClientProps {
  initialHymns: HymnPublicRecord[];
  initialActiveBanner: ActiveSanctuaryHymn | null;
  initialUnavailable?: boolean;
}

function extractHymnNumberFromLocation(
  pathname: string,
  search: string
): number | null {
  const pathMatch = pathname.match(/^\/hymns\/(\d+)\/?$/);
  if (pathMatch?.[1]) {
    const parsed = Number.parseInt(pathMatch[1], 10);
    if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 9999) {
      return parsed;
    }
  }
  const sp = new URLSearchParams(search);
  const queryNum = sp.get("n");
  if (queryNum && /^\d+$/.test(queryNum)) {
    const parsed = Number.parseInt(queryNum, 10);
    if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 9999) {
      return parsed;
    }
  }
  return null;
}

export function HymnsCatalogClient({
  initialHymns,
  initialActiveBanner,
  initialUnavailable = false,
}: HymnsCatalogClientProps) {
  const { hymns, bookmarks, toggleBookmark, status, isOnline, refreshNow } =
    useHymnalSync({ initialHymns, initialUnavailable });

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<CatalogFilter>("all");
  const [activeBanner, setActiveBanner] = useState<ActiveSanctuaryHymn | null>(
    initialActiveBanner
  );
  const [offlineReaderHymnNumber, setOfflineReaderHymnNumber] = useState<
    number | null
  >(null);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const syncLocationState = () => {
      const targetNum = extractHymnNumberFromLocation(
        window.location.pathname,
        window.location.search
      );
      setOfflineReaderHymnNumber(targetNum);
    };

    syncLocationState();
    window.addEventListener("popstate", syncLocationState);
    return () => window.removeEventListener("popstate", syncLocationState);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;

    let active = true;

    async function refreshBanner() {
      if (!window.navigator.onLine) return;
      try {
        const res = await fetch("/api/projection/active");
        if (!res.ok) return;
        const json = (await res.json()) as {
          active: ActiveSanctuaryHymn | null;
        };
        if (active) {
          setActiveBanner(json.active ?? null);
        }
      } catch {
        // Silent failure: banner is purely progressive enhancement.
      }
    }

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void refreshBanner();
      }
    };

    void refreshBanner();
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      active = false;
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  const bookmarkSet = useMemo(() => new Set(bookmarks), [bookmarks]);

  const filteredHymns = useMemo(() => {
    return hymns.filter((hymn) => {
      if (filter === "yo") {
        if (!hymn.title_yo || !hymn.stanzas_yo || hymn.stanzas_yo.length === 0) {
          return false;
        }
      } else if (filter === "saved") {
        if (!bookmarkSet.has(hymn.hymn_number)) {
          return false;
        }
      }

      return matchesHymnSearch(
        query,
        hymn.hymn_number,
        hymn.search_text_en,
        hymn.search_text_yo
      );
    });
  }, [hymns, query, filter, bookmarkSet]);

  function handleHymnCardClick(
    event: MouseEvent<HTMLAnchorElement>,
    hymnNumber: number
  ) {
    if (typeof window === "undefined") return;
    if (!window.navigator.onLine) {
      // Refinement 1: Intercept offline navigation so App Router never triggers a failing RSC request.
      event.preventDefault();
      window.history.pushState({ hymnNumber }, "", `/hymns/${hymnNumber}`);
      setOfflineReaderHymnNumber(hymnNumber);
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }

  function handleBackToCatalog() {
    if (typeof window !== "undefined") {
      window.history.pushState(null, "", "/hymns");
    }
    setOfflineReaderHymnNumber(null);
  }

  if (offlineReaderHymnNumber !== null) {
    const matched =
      hymns.find((item) => item.hymn_number === offlineReaderHymnNumber) ?? null;
    return (
      <HymnReaderClient
        hymnNumber={offlineReaderHymnNumber}
        initialHymn={matched}
        onBackToCatalog={handleBackToCatalog}
      />
    );
  }

  const syncLabel =
    !isOnline || status === "offline"
      ? `Offline Mode · ${hymns.length} Hymns`
      : status === "unavailable"
        ? hymns.length > 0
          ? `Cached Copy · ${hymns.length} Hymns (Sync Unavailable)`
          : "Catalog Temporarily Unavailable"
        : status === "syncing"
          ? "Syncing Hymnal..."
          : `Offline Ready · ${hymns.length} Hymns`;

  const isUnavailableEmpty =
    hymns.length === 0 &&
    (status === "unavailable" || (initialUnavailable && status !== "synced"));

  return (
    <div>
      <PageHero
        badge="Bilingual RCCG Hymnal"
        badgeIcon={<BookOpen className="size-3.5" />}
        title="Parish Hymnal (English & Yorùbá)"
        subtitle="Search hymns by number, title, or lyrics anytime—synced automatically to your device for zero-data worship during Sunday service."
        imageSrc="/images/hero-sanctuary.jpeg"
        imageAlt="Sanctuary worship at RCCG Mount Zion Parish"
      />

      <section className="mx-auto max-w-7xl space-y-6 overflow-x-clip px-4 py-10 sm:px-6 sm:py-14">
        {activeBanner ? (
          <Card
            dark
            className="flex flex-col justify-between gap-4 border-[#c59b27]/60 bg-[#0b1d3a] p-5 text-white sm:flex-row sm:items-center"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-[#f3e4b2] uppercase">
                <Radio aria-hidden="true" className="size-4 text-[#c59b27]" />
                <span>Now Singing in Sanctuary</span>
              </div>
              <p className="font-display text-2xl font-bold text-white">
                Hymn #{activeBanner.hymn_number} —{" "}
                {activeBanner.language === "yo" && activeBanner.title_yo
                  ? normalizeYorubaDisplay(activeBanner.title_yo)
                  : activeBanner.title_en}
              </p>
            </div>

            <Link
              href={`/hymns/${activeBanner.hymn_number}`}
              onClick={(e) => handleHymnCardClick(e, activeBanner.hymn_number)}
              className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-[#c59b27] px-5 py-2.5 text-sm font-bold text-[#0b1d3a] shadow-sm transition hover:bg-[#d8b03c]"
            >
              <span>Follow Along</span>
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </Card>
        ) : null}

        <div className="space-y-4 rounded-2xl border border-[#0b1d3a]/15 bg-white p-4 shadow-xs sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Badge
                tone={
                  !isOnline || status === "offline" || status === "unavailable"
                    ? "gold"
                    : "navy"
                }
                icon={
                  !isOnline || status === "offline" || status === "unavailable" ? (
                    <WifiOff className="size-3.5" />
                  ) : (
                    <CheckCircle2 className="size-3.5" />
                  )
                }
              >
                {syncLabel}
              </Badge>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <SavedLibraryHubPill />
              <button
                type="button"
                onClick={() => void refreshNow()}
                disabled={!isOnline || status === "syncing"}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#0b1d3a]/20 px-3 py-1.5 text-xs font-semibold text-[#0b1d3a] hover:bg-[#f2eee6] disabled:opacity-50"
              >
                <RefreshCw
                  aria-hidden="true"
                  className={`size-3.5 ${status === "syncing" ? "animate-spin" : ""}`}
                />
                <span>Sync Now</span>
              </button>
            </div>
          </div>

          <search>
            <div className="space-y-1.5">
              <label
                htmlFor="hymn-catalog-search"
                className="text-sm font-semibold text-[#0b1d3a]"
              >
                Search by hymn number, English/Yorùbá title, or lyrics
              </label>
              <div className="relative">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-[#475569]"
                />
                <input
                  id="hymn-catalog-search"
                  type="search"
                  inputMode="search"
                  enterKeyHint="search"
                  autoCorrect="off"
                  spellCheck={false}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Try 12, Amazing Grace, Oluwa, or Olorun..."
                  className="min-h-12 w-full rounded-xl border border-[#475569] bg-white py-2.5 pr-4 pl-11 text-base text-[#0b1d3a] placeholder:text-[#64748b]"
                />
              </div>
            </div>
          </search>

          <div
            role="group"
            aria-label="Filter hymns"
            className="flex flex-wrap items-center gap-2 pt-1"
          >
            {(
              [
                { id: "all", label: `All (${hymns.length})` },
                { id: "en", label: "English" },
                {
                  id: "yo",
                  label: `Yorùbá Ready (${hymns.filter((h) => Boolean(h.title_yo && h.stanzas_yo?.length)).length})`,
                },
                { id: "saved", label: `Saved (${bookmarks.length})` },
              ] as const
            ).map((pill) => {
              const active = filter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilter(pill.id)}
                  className={`inline-flex min-h-10 items-center rounded-full border px-4 py-1.5 text-xs font-bold transition ${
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
        </div>

        {filteredHymns.length === 0 ? (
          <Card tinted className="space-y-3 py-12 text-center">
            <h2 className="font-display text-2xl font-bold text-[#0b1d3a]">
              {isUnavailableEmpty
                ? "Hymnal Temporarily Unavailable"
                : hymns.length === 0
                  ? "Hymnal Catalog Ready"
                  : "No Matching Hymns Found"}
            </h2>
            <p className="mx-auto max-w-[50ch] text-sm text-[#475569]">
              {isUnavailableEmpty
                ? "We could not load the hymnal catalog right now. Check your connection and try again."
                : hymns.length === 0
                  ? "Published RCCG hymns added by the parish media desk will appear here automatically."
                  : "Try searching by another hymn number, title, or lyric phrase without tone marks."}
            </p>
            {isUnavailableEmpty ? (
              <div>
                <Button
                  variant="secondary"
                  disabled={!isOnline || status === "syncing"}
                  onClick={() => void refreshNow()}
                >
                  {status === "syncing" ? "Retrying..." : "Try Again"}
                </Button>
              </div>
            ) : query || filter !== "all" ? (
              <div>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setQuery("");
                    setFilter("all");
                  }}
                >
                  Reset Filters
                </Button>
              </div>
            ) : null}
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredHymns.map((hymn) => {
              const hasYo = Boolean(
                hymn.title_yo && hymn.stanzas_yo && hymn.stanzas_yo.length > 0
              );
              const isSaved = bookmarkSet.has(hymn.hymn_number);
              const previewLine = hymn.stanzas_en[0]?.lines[0] ?? "";

              return (
                <Card
                  key={hymn.hymn_number}
                  className="flex flex-col justify-between gap-4 p-5 transition hover:border-[#c59b27]/70 hover:shadow-md"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone="navy">#{hymn.hymn_number}</Badge>
                        {hasYo ? (
                          <Badge
                            tone="gold"
                            icon={<Languages className="size-3" />}
                          >
                            EN / YO
                          </Badge>
                        ) : (
                          <Badge tone="neutral">EN</Badge>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => void toggleBookmark(hymn.hymn_number, hymn)}
                        aria-label={
                          isSaved
                            ? `Remove Hymn #${hymn.hymn_number} from saved`
                            : `Save Hymn #${hymn.hymn_number}`
                        }
                        aria-pressed={isSaved}
                        className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg border border-[#0b1d3a]/15 text-[#0b1d3a] hover:bg-[#f2eee6]"
                      >
                        <Bookmark
                          aria-hidden="true"
                          className={`size-4 ${isSaved ? "fill-[#c59b27] text-[#9a7209]" : ""}`}
                        />
                      </button>
                    </div>

                    <h2 className="font-display text-2xl font-bold text-[#0b1d3a]">
                      {hymn.title_en}
                    </h2>

                    {hymn.title_yo ? (
                      <p className="text-sm font-medium text-[#16325c]">
                        {normalizeYorubaDisplay(hymn.title_yo)}
                      </p>
                    ) : null}

                    {previewLine ? (
                      <p className="line-clamp-2 text-xs leading-relaxed text-[#475569]">
                        {previewLine}
                      </p>
                    ) : null}
                  </div>

                  <div className="border-t border-[#0b1d3a]/10 pt-3">
                    <Link
                      href={`/hymns/${hymn.hymn_number}`}
                      onClick={(e) => handleHymnCardClick(e, hymn.hymn_number)}
                      className="inline-flex min-h-10 items-center gap-1.5 text-sm font-bold text-[#16325c] underline decoration-[#9a7209]/60 underline-offset-4 hover:text-[#0b1d3a]"
                    >
                      <span>Read Hymn #{hymn.hymn_number}</span>
                      <ArrowRight aria-hidden="true" className="size-4" />
                    </Link>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
