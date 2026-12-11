import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Headphones,
  Search,
  Video,
} from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import {
  DEFAULT_SERMON_COVER_IMAGE,
  sanitizePostgrestSearchTerm,
} from "@/lib/media/storage";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import type { Sermon } from "@/types/database";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sermons & Devotionals",
  description:
    "Browse Sunday sermons, weekly devotionals, YouTube broadcasts, and downloadable MP3 teachings from RCCG Mount Zion Parish, Gbagada, Lagos.",
};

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
  searchParams: Promise<{ q?: string; page?: string }>;
}

export default async function SermonsPage({ searchParams }: SermonsPageProps) {
  const params = await searchParams;
  const rawQuery = params.q ?? "";
  const safeSearch = sanitizePostgrestSearchTerm(rawQuery);
  const currentPage = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const from = (currentPage - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  let sermons: Sermon[] = [];
  let totalCount = 0;

  const supabase = createSupabasePublicClient();
  if (supabase) {
    let query = supabase
      .from("sermons")
      .select("*", { count: "exact" })
      .eq("is_published", true)
      .order("sermon_date", { ascending: false })
      .range(from, to);

    if (safeSearch) {
      query = query.or(
        `title.ilike.%${safeSearch}%,preacher.ilike.%${safeSearch}%,scripture_reference.ilike.%${safeSearch}%`
      );
    }

    const { data, count } = await query;
    sermons = data ?? [];
    totalCount = count ?? 0;
  }

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  const buildPageHref = (page: number) => {
    const sp = new URLSearchParams();
    if (safeSearch) sp.set("q", safeSearch);
    if (page > 1) sp.set("page", String(page));
    const qs = sp.toString();
    return qs ? `/sermons?${qs}` : "/sermons";
  };

  return (
    <div>
      <section className="border-b border-[#c59b27]/30 bg-[#0b1d3a] py-14 text-white sm:py-20">
        <div className="mx-auto max-w-7xl space-y-4 px-4 sm:px-6">
          <Badge
            tone="gold"
            icon={<BookOpen className="size-3.5" />}
            className="border-[#f3e4b2]/45 bg-[#16325c] text-[#f3e4b2]"
          >
            Word of Life Archive
          </Badge>
          <h1
            style={{ fontSize: "var(--text-h1)" }}
            className="font-display font-bold tracking-tight text-white"
          >
            Sermons &amp; Weekly Devotionals
          </h1>
          <p className="prose-devotional text-base leading-relaxed text-white/90 sm:text-lg">
            Read scripture-anchored devotionals, watch YouTube messages, and
            download MP3 teachings from RCCG Mount Zion Parish.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl space-y-8 px-4 py-12 sm:px-6 sm:py-16">
        <search>
          <form
            method="GET"
            action="/sermons"
            className="flex flex-col gap-3 rounded-2xl border border-[#0b1d3a]/15 bg-white p-4 shadow-xs sm:flex-row sm:items-end"
          >
            <div className="flex flex-1 flex-col gap-1.5">
              <label
                htmlFor="sermon-search"
                className="text-sm font-semibold text-[#0b1d3a]"
              >
                Search sermons by title, preacher, or scripture
              </label>
              <input
                id="sermon-search"
                name="q"
                type="search"
                defaultValue={rawQuery}
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="search"
                placeholder="e.g. Obadiah 1:17 or Pastor..."
                className="min-h-12 w-full rounded-lg border border-[#475569] bg-white px-3.5 py-2.5 text-base text-[#0b1d3a] placeholder:text-[#64748b]"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <Button type="submit" size="lg">
                <Search aria-hidden="true" className="size-4" />
                <span>Search</span>
              </Button>
              {safeSearch ? (
                <ButtonLink href="/sermons" variant="secondary" size="lg">
                  Clear filter
                </ButtonLink>
              ) : null}
            </div>
          </form>
        </search>

        {sermons.length === 0 ? (
          <Card tinted className="space-y-4 py-12 text-center">
            <h2 className="font-display text-3xl font-bold text-[#0b1d3a]">
              {safeSearch
                ? "No Matching Sermons Found"
                : "Sermon Archive Ready"}
            </h2>
            <p className="mx-auto max-w-[54ch] text-sm leading-relaxed text-[#475569]">
              {safeSearch
                ? `No published sermons matched "${safeSearch}". Try another keyword or clear your search filter.`
                : "Published Sunday messages and midweek devotionals will appear here as soon as our editorial team adds them."}
            </p>
            {safeSearch ? (
              <div>
                <ButtonLink href="/sermons" variant="secondary">
                  View all sermons
                </ButtonLink>
              </div>
            ) : null}
          </Card>
        ) : (
          <>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {sermons.map((sermon) => (
                <Card
                  key={sermon.id}
                  padded={false}
                  className="flex flex-col justify-between overflow-hidden"
                >
                  <div>
                    <div className="relative aspect-video overflow-hidden">
                      <Image
                        src={
                          sermon.cover_image_url ?? DEFAULT_SERMON_COVER_IMAGE
                        }
                        alt={`Cover artwork for ${sermon.title}`}
                        fill
                        sizes="(max-width: 639px) 100vw, (max-width: 1023px) 50vw, 33vw"
                        loading="lazy"
                        unoptimized={Boolean(sermon.cover_image_url)}
                        className="object-cover"
                      />
                    </div>

                    <div className="space-y-3 p-5">
                      <div className="flex flex-wrap gap-1.5">
                        <Badge tone="gold">{sermon.scripture_reference}</Badge>
                        {sermon.youtube_url ? (
                          <Badge tone="navy" icon={<Video className="size-3" />}>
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

                      <p className="line-clamp-3 text-sm leading-relaxed text-[#475569]">
                        {sermon.devotional_text}
                      </p>
                    </div>
                  </div>

                  <div className="border-t border-[#0b1d3a]/10 px-5 py-4">
                    <Link
                      href={`/sermons/${sermon.slug}`}
                      className="inline-flex min-h-10 items-center gap-1.5 text-sm font-bold text-[#16325c] underline decoration-[#9a7209]/60 underline-offset-4 hover:text-[#0b1d3a]"
                    >
                      <span>Read sermon: {sermon.title}</span>
                      <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
                    </Link>
                  </div>
                </Card>
              ))}
            </div>

            {totalPages > 1 ? (
              <nav
                aria-label="Pagination"
                className="flex items-center justify-between gap-4 border-t border-[#0b1d3a]/10 pt-6"
              >
                <div>
                  {currentPage > 1 ? (
                    <ButtonLink
                      href={buildPageHref(currentPage - 1)}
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
                      href={buildPageHref(currentPage + 1)}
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
