import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Headphones,
  Music,
  Search,
  Sparkles,
  Video,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHero } from "@/components/PageHero";
import { AmenButton } from "@/components/engagement/AmenButton";
import { BookmarkButton } from "@/components/engagement/BookmarkButton";
import { OfflineAwareSermonCover } from "@/components/home/OfflineAwareSermonCover";
import { Reveal3D } from "@/components/motion/Reveal3D";
import { TiltCard3D } from "@/components/motion/TiltCard3D";
import { PushOptInBanner } from "@/components/pwa/PushOptInBanner";
import { RecentOfflineReadings } from "@/components/sermons/RecentOfflineReadings";
import {
  WordSegmentTabs,
  type WordSegmentTabItem,
} from "@/components/sermons/WordSegmentTabs";
import { SavedLibraryHubPill } from "@/components/study/SavedLibraryHubPill";
import { Badge } from "@/components/ui/Badge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import {
  DEFAULT_SERMON_COVER_IMAGE,
  sanitizePostgrestSearchTerm,
} from "@/lib/media/storage";
import { buildPageMetadata } from "@/lib/metadata";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import type { SermonWithSegment, WordSegment } from "@/types/database";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildPageMetadata({
  title: "Word & Devotionals",
  description:
    "Browse Sunday sermons, weekly Wisdom Class & PPP outlines, Open Heavens daily devotionals, YouTube broadcasts, and downloadable MP3 teachings from RCCG Mount Zion Parish.",
  path: "/sermons",
});

const PAGE_SIZE = 12;

function formatSermonDate(dateString: string): string {
  const parsed = new Date(`${dateString}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return dateString;
  return new Intl.DateTimeFormat("en-NG", {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(parsed);
}

interface SermonsPageProps {
  searchParams: Promise<{ segment?: string; q?: string; page?: string }>;
}

export default async function SermonsPage({ searchParams }: SermonsPageProps) {
  const params = await searchParams;
  const rawQuery = params.q ?? "";
  const safeSearch = sanitizePostgrestSearchTerm(rawQuery);
  const currentPage = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const from = (currentPage - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  let segments: WordSegment[] = [];
  let activeSegment: WordSegment | null = null;
  let sermons: SermonWithSegment[] = [];
  let dailySpotlight: SermonWithSegment | null = null;
  let totalCount = 0;
  let segmentLoadError = false;
  let entriesLoadError = false;

  const supabase = createSupabasePublicClient();
  if (supabase) {
    const { data: segData, error: segError } = await supabase
      .from("word_segments")
      .select("*")
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true });

    if (segError) {
      segmentLoadError = true;
    } else {
      segments = segData ?? [];
      // Unknown ?segment= gracefully falls back to All
      activeSegment =
        segments.find((segment) => segment.slug === params.segment) ?? null;
    }

    const activeSegmentIds = segments.map((s) => s.id);
    const shouldQuerySermons = segmentLoadError || activeSegmentIds.length > 0;

    if (shouldQuerySermons) {
      let query = supabase
        .from("sermons")
        .select("*, word_segments (id, slug, name, short_label, is_active)", {
          count: "exact",
        })
        .eq("is_published", true)
        .order("sermon_date", { ascending: false })
        .range(from, to);

      if (activeSegment) {
        query = query.eq("segment_id", activeSegment.id);
      } else if (!segmentLoadError && activeSegmentIds.length > 0) {
        query = query.in("segment_id", activeSegmentIds);
      }

      if (safeSearch) {
        query = query.or(
          `title.ilike.%${safeSearch}%,preacher.ilike.%${safeSearch}%,scripture_reference.ilike.%${safeSearch}%,memory_verse.ilike.%${safeSearch}%,attribution.ilike.%${safeSearch}%`
        );
      }

      const dailySegment = segments.find((s) => s.slug === "daily-devotionals");
      const showSpotlightQuery =
        !safeSearch &&
        currentPage === 1 &&
        Boolean(dailySegment) &&
        (!activeSegment || activeSegment.slug === "daily-devotionals");

      const [entriesRes, spotlightRes] = await Promise.all([
        query,
        showSpotlightQuery && dailySegment
          ? supabase
              .from("sermons")
              .select(
                "*, word_segments (id, slug, name, short_label, is_active)"
              )
              .eq("is_published", true)
              .eq("segment_id", dailySegment.id)
              .order("sermon_date", { ascending: false })
              .limit(1)
              .maybeSingle()
          : Promise.resolve({ data: null }),
      ]);

      if (entriesRes.error) {
        entriesLoadError = true;
      } else {
        sermons = (entriesRes.data ?? []) as SermonWithSegment[];
        totalCount = entriesRes.count ?? 0;
      }
      dailySpotlight = (spotlightRes.data as SermonWithSegment | null) ?? null;
    }
  }

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  const buildFilterHref = (
    targetSegmentSlug: string | null,
    page = 1
  ): string => {
    const sp = new URLSearchParams();
    if (targetSegmentSlug) sp.set("segment", targetSegmentSlug);
    if (safeSearch) sp.set("q", safeSearch);
    if (page > 1) sp.set("page", String(page));
    const qs = sp.toString();
    return qs ? `/sermons?${qs}` : "/sermons";
  };

  const tabItems: WordSegmentTabItem[] = [
    {
      id: "all",
      slug: null,
      label: "All",
      href: buildFilterHref(null, 1),
    },
    ...segments.map((segment) => ({
      id: segment.id,
      slug: segment.slug,
      label: segment.short_label,
      href: buildFilterHref(segment.slug, 1),
    })),
  ];

  const clearSearchHref = activeSegment
    ? `/sermons?segment=${encodeURIComponent(activeSegment.slug)}`
    : "/sermons";
  const retryHref = buildFilterHref(
    segmentLoadError && params.segment ? params.segment : (activeSegment?.slug ?? null),
    currentPage
  );

  return (
    <div>
      <PageHero
        badge="Word & Devotionals Hub"
        badgeIcon={<BookOpen className="size-3.5" />}
        title="Sermons & Parish Devotionals"
        subtitle="Explore Sunday messages, Tuesday Wisdom Class & Thursday PPP outlines, and daily Open Heavens reflections from RCCG Mount Zion Parish."
        imageSrc="/images/sermon-image.webp"
        imageAlt="Open Bible and sermon study notes at RCCG Mount Zion Parish"
      />

      <section className="mx-auto max-w-7xl space-y-8 overflow-x-clip px-4 py-12 sm:px-6 sm:py-16">
        {segments.length > 0 ? (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <WordSegmentTabs
                  activeSegmentSlug={activeSegment?.slug ?? null}
                  tabs={tabItems}
                />
              </div>
              <SavedLibraryHubPill />
            </div>
            {activeSegment?.description ? (
              <p className="text-sm text-[#475569]">
                {activeSegment.description}
              </p>
            ) : null}
          </div>
        ) : (
          <div className="flex justify-end">
            <SavedLibraryHubPill />
          </div>
        )}

        <RecentOfflineReadings />

        <PushOptInBanner context="sermons" />

        {dailySpotlight ? (
          <Card
            tinted
            data-testid="daily-devotional-spotlight"
            className="border-[#c59b27]/45 bg-[linear-gradient(135deg,#faf9f6_0%,rgba(243,228,178,0.35)_100%)]"
          >
            <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="gold" icon={<Sparkles className="size-3.5" />}>
                    Latest Daily Devotional
                  </Badge>
                  {dailySpotlight.scripture_reference ? (
                    <Badge tone="navy">
                      {dailySpotlight.scripture_reference}
                    </Badge>
                  ) : null}
                  {dailySpotlight.linked_hymn_number ? (
                    <Badge tone="gold" icon={<Music className="size-3.5" />}>
                      Hymn {dailySpotlight.linked_hymn_number}
                    </Badge>
                  ) : null}
                </div>

                <h2 className="font-display text-2xl font-bold text-[#0b1d3a] sm:text-3xl">
                  {dailySpotlight.title}
                </h2>

                <p className="text-xs font-semibold text-[#16325c]">
                  {dailySpotlight.attribution ?? dailySpotlight.preacher} ·{" "}
                  <span className="font-normal text-[#475569]">
                    {formatSermonDate(dailySpotlight.sermon_date)}
                  </span>
                </p>

                {dailySpotlight.memory_verse ? (
                  <p className="max-w-[65ch] border-s-4 border-[#c59b27] ps-3 text-sm italic text-[#0b1d3a]">
                    &ldquo;{dailySpotlight.memory_verse}&rdquo;
                  </p>
                ) : (
                  <p className="line-clamp-2 max-w-[65ch] text-sm text-[#475569]">
                    {dailySpotlight.devotional_text}
                  </p>
                )}
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-2.5">
                <AmenButton
                  targetType="sermon"
                  targetId={dailySpotlight.id}
                  initialCount={dailySpotlight.amen_count ?? 0}
                  label="Amen"
                  size="sm"
                />
                <ButtonLink href={`/sermons/${dailySpotlight.slug}`}>
                  <span>Read Today&apos;s Devotional</span>
                  <ArrowRight aria-hidden="true" className="size-4" />
                </ButtonLink>
              </div>
            </div>
          </Card>
        ) : null}

        <search>
          <form
            method="GET"
            action="/sermons"
            className="flex flex-col gap-3 rounded-2xl border border-[#0b1d3a]/15 bg-white p-4 shadow-xs sm:flex-row sm:items-end"
          >
            {activeSegment ? (
              <input
                type="hidden"
                name="segment"
                value={activeSegment.slug}
              />
            ) : null}
            <div className="flex flex-1 flex-col gap-1.5">
              <label
                htmlFor="sermon-search"
                className="text-sm font-semibold text-[#0b1d3a]"
              >
                Search by title, speaker, scripture, or memory verse
              </label>
              <input
                id="sermon-search"
                name="q"
                type="search"
                defaultValue={rawQuery}
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="search"
                placeholder="e.g. Obadiah 1:17, Open Heavens, or Pastor..."
                className="min-h-12 w-full rounded-lg border border-[#475569] bg-white px-3.5 py-2.5 text-base text-[#0b1d3a] placeholder:text-[#64748b]"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <Button type="submit" size="lg">
                <Search aria-hidden="true" className="size-4" />
                <span>Search</span>
              </Button>
              {safeSearch ? (
                <ButtonLink href={clearSearchHref} variant="secondary" size="lg">
                  Clear filter
                </ButtonLink>
              ) : null}
            </div>
          </form>
        </search>

        {segmentLoadError || entriesLoadError ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#8b1e2d]/30 bg-[#8b1e2d]/10 p-5 text-sm text-[#8b1e2d]"
          >
            <div className="space-y-1">
              <p className="font-bold">
                {entriesLoadError
                  ? "Unable to load sermons and devotionals right now."
                  : "Unable to load content segment filters right now."}
              </p>
              <p className="text-xs text-[#721623]">
                Please check your connection and try loading the page again.
              </p>
            </div>
            <ButtonLink href={retryHref} variant="secondary">
              Retry
            </ButtonLink>
          </div>
        ) : null}

        {sermons.length === 0 ? (
          !segmentLoadError && !entriesLoadError ? (
            <Card tinted className="space-y-4 py-12 text-center">
              <h2 className="font-display text-3xl font-bold text-[#0b1d3a]">
                {safeSearch
                  ? "No Matching Entries Found"
                  : activeSegment
                    ? `${activeSegment.name} Ready`
                    : "Word Archive Ready"}
              </h2>
              <p className="mx-auto max-w-[54ch] text-sm leading-relaxed text-[#475569]">
                {safeSearch
                  ? `No published entries matched "${safeSearch}"${activeSegment ? ` in ${activeSegment.name}` : ""}. Try another keyword or reset your filter.`
                  : activeSegment
                    ? `Published entries in ${activeSegment.name} will appear here as soon as our editorial team adds them.`
                    : "Published Sunday messages, weekly study outlines, and daily devotionals will appear here as soon as our editorial team adds them."}
              </p>
              {safeSearch || activeSegment ? (
                <div className="flex flex-wrap justify-center gap-2">
                  {safeSearch ? (
                    <ButtonLink href={clearSearchHref} variant="secondary">
                      Reset search
                    </ButtonLink>
                  ) : null}
                  {activeSegment ? (
                    <ButtonLink href="/sermons" variant="secondary">
                      View all segments
                    </ButtonLink>
                  ) : null}
                </div>
              ) : null}
            </Card>
          ) : null
        ) : (
          <>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {sermons.map((sermon, index) => {
                const segmentLabel =
                  sermon.word_segments?.short_label ?? "Sermons";
                return (
                  <Reveal3D
                    key={sermon.id}
                    className="h-full"
                    delay={(index % 3) * 0.06}
                  >
                    <TiltCard3D className="h-full" maxTilt={3.5} liftY={-5}>
                      <Card
                        padded={false}
                        className="group flex h-full flex-col justify-between overflow-hidden transition-shadow duration-300 hover:shadow-md"
                      >
                        <div>
                          <div className="relative aspect-video overflow-hidden bg-[#0b1d3a]">
                            <OfflineAwareSermonCover
                              src={
                                sermon.cover_image_url ??
                                DEFAULT_SERMON_COVER_IMAGE
                              }
                              alt={`Cover artwork for ${sermon.title}`}
                              unoptimized={Boolean(sermon.cover_image_url)}
                              label={`${segmentLabel} · ${sermon.title}`}
                              sizes="(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 33vw"
                            />
                          </div>

                          <div className="space-y-3 p-5">
                            <div className="flex flex-wrap gap-1.5">
                              <Badge tone="navy">{segmentLabel}</Badge>
                              {sermon.scripture_reference ? (
                                <Badge tone="gold">
                                  {sermon.scripture_reference}
                                </Badge>
                              ) : null}
                              {sermon.youtube_url ? (
                                <Badge
                                  tone="neutral"
                                  icon={<Video className="size-3" />}
                                >
                                  Video
                                </Badge>
                              ) : null}
                              {sermon.audio_mp3_url ? (
                                <Badge
                                  tone="crimson"
                                  icon={<Headphones className="size-3" />}
                                >
                                  MP3
                                </Badge>
                              ) : null}
                              {sermon.linked_hymn_number ? (
                                <Badge
                                  tone="gold"
                                  icon={<Music className="size-3" />}
                                >
                                  Hymn {sermon.linked_hymn_number}
                                </Badge>
                              ) : null}
                            </div>

                            <h2 className="font-display text-2xl font-bold text-[#0b1d3a]">
                              {sermon.title}
                            </h2>

                            <p className="text-xs font-semibold text-[#16325c]">
                              {sermon.preacher} ·{" "}
                              <span className="font-normal text-[#475569]">
                                {formatSermonDate(sermon.sermon_date)}
                              </span>
                            </p>

                            {sermon.attribution ? (
                              <p className="text-xs font-medium text-[#9a7209]">
                                {sermon.attribution}
                              </p>
                            ) : null}

                            {sermon.memory_verse ? (
                              <p className="line-clamp-3 rounded-lg border-s-2 border-[#c59b27] bg-[#faf9f6] px-3 py-2 text-xs italic leading-relaxed text-[#16325c]">
                                &ldquo;{sermon.memory_verse}&rdquo;
                              </p>
                            ) : (
                              <p className="line-clamp-3 text-sm leading-relaxed text-[#475569]">
                                {sermon.devotional_text}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#0b1d3a]/10 px-5 py-3.5">
                          <Link
                            href={`/sermons/${sermon.slug}`}
                            className="inline-flex min-h-10 min-w-0 items-center gap-1.5 text-sm font-bold text-[#16325c] underline decoration-[#9a7209]/60 underline-offset-4 hover:text-[#0b1d3a]"
                          >
                            <span className="truncate">Read: {sermon.title}</span>
                            <ArrowRight
                              aria-hidden="true"
                              className="size-4 shrink-0"
                            />
                          </Link>

                          <div className="flex shrink-0 items-center gap-2">
                            <AmenButton
                              targetType="sermon"
                              targetId={sermon.id}
                              initialCount={sermon.amen_count ?? 0}
                              label="Amen"
                              size="sm"
                            />
                            <BookmarkButton
                              kind="sermon"
                              slugOrNumber={sermon.slug}
                              title={sermon.title}
                              subtitle={`${segmentLabel} · ${sermon.preacher}`}
                              href={`/sermons/${sermon.slug}`}
                              variant="icon"
                            />
                          </div>
                        </div>
                      </Card>
                    </TiltCard3D>
                  </Reveal3D>
                );
              })}
            </div>

            {totalPages > 1 ? (
              <nav
                aria-label="Pagination"
                className="flex items-center justify-between gap-4 border-t border-[#0b1d3a]/10 pt-6"
              >
                <div>
                  {currentPage > 1 ? (
                    <ButtonLink
                      href={buildFilterHref(
                        activeSegment?.slug ?? null,
                        currentPage - 1
                      )}
                      variant="secondary"
                    >
                      <ArrowLeft aria-hidden="true" className="size-4" />
                      <span>Previous page</span>
                    </ButtonLink>
                  ) : null}
                </div>
                <p className="text-sm font-medium text-[#475569]">
                  Page {currentPage} of {totalPages}
                </p>
                <div>
                  {currentPage < totalPages ? (
                    <ButtonLink
                      href={buildFilterHref(
                        activeSegment?.slug ?? null,
                        currentPage + 1
                      )}
                      variant="secondary"
                    >
                      <span>Next page</span>
                      <ArrowRight aria-hidden="true" className="size-4" />
                    </ButtonLink>
                  ) : null}
                </div>
              </nav>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}
