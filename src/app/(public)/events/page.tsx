import { CalendarDays, MapPin, Search, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { sanitizePostgrestSearchTerm } from "@/lib/media/storage";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { formatLagosEventDateTime } from "@/lib/validators/event";
import type { EventItem } from "@/types/database";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Parish Events",
  description:
    "Explore upcoming and past services, conferences, vigils, and special church programmes at RCCG Mount Zion Parish, Gbagada, Lagos.",
};

interface EventsPageProps {
  searchParams: Promise<{ view?: string; q?: string }>;
}

export default async function EventsPage({ searchParams }: EventsPageProps) {
  const params = await searchParams;
  const view = params.view === "past" ? "past" : "upcoming";
  const rawQuery = params.q ?? "";
  const safeSearch = sanitizePostgrestSearchTerm(rawQuery);
  const nowIso = new Date().toISOString();

  let events: EventItem[] = [];

  const supabase = createSupabasePublicClient();
  if (supabase) {
    let query = supabase
      .from("events")
      .select("*")
      .eq("is_published", true);

    if (view === "past") {
      query = query
        .lt("start_at", nowIso)
        .order("start_at", { ascending: false });
    } else {
      query = query
        .gte("start_at", nowIso)
        .order("start_at", { ascending: true });
    }

    if (safeSearch) {
      query = query.or(
        `title.ilike.%${safeSearch}%,theme.ilike.%${safeSearch}%,description.ilike.%${safeSearch}%,location.ilike.%${safeSearch}%`
      );
    }

    const { data } = await query.limit(36);
    events = data ?? [];
  }

  const buildViewHref = (targetView: "upcoming" | "past") => {
    const sp = new URLSearchParams();
    if (targetView === "past") sp.set("view", "past");
    if (safeSearch) sp.set("q", safeSearch);
    const qs = sp.toString();
    return qs ? `/events?${qs}` : "/events";
  };

  return (
    <div>
      <section className="border-b border-[#c59b27]/30 bg-[#0b1d3a] py-14 text-white sm:py-20">
        <div className="mx-auto max-w-7xl space-y-4 px-4 sm:px-6">
          <Badge
            tone="gold"
            icon={<CalendarDays className="size-3.5" />}
            className="border-[#f3e4b2]/45 bg-[#16325c] text-[#f3e4b2]"
          >
            West Africa Time (WAT)
          </Badge>
          <h1
            style={{ fontSize: "var(--text-h1)" }}
            className="font-display font-bold tracking-tight text-white"
          >
            Parish Events &amp; Programmes
          </h1>
          <p className="prose-devotional text-base leading-relaxed text-white/90 sm:text-lg">
            Stay up to date with upcoming thanksgiving services, prayer
            convocations, youth programmes, and special gatherings at Mount Zion
            Parish.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl space-y-8 px-4 py-12 sm:px-6 sm:py-16">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <nav aria-label="Event timeframe" className="flex flex-wrap gap-2">
            <Link
              href={buildViewHref("upcoming")}
              aria-current={view === "upcoming" ? "page" : undefined}
              className={`inline-flex min-h-11 items-center rounded-lg border px-4 py-2 text-sm font-semibold transition-colors ${
                view === "upcoming"
                  ? "border-[#0b1d3a] bg-[#0b1d3a] text-white ring-2 ring-[#c59b27]"
                  : "border-[#0b1d3a]/25 bg-white text-[#0b1d3a] hover:bg-[#f2eee6]"
              }`}
            >
              Upcoming Events
            </Link>

            <Link
              href={buildViewHref("past")}
              aria-current={view === "past" ? "page" : undefined}
              className={`inline-flex min-h-11 items-center rounded-lg border px-4 py-2 text-sm font-semibold transition-colors ${
                view === "past"
                  ? "border-[#0b1d3a] bg-[#0b1d3a] text-white ring-2 ring-[#c59b27]"
                  : "border-[#0b1d3a]/25 bg-white text-[#0b1d3a] hover:bg-[#f2eee6]"
              }`}
            >
              Past Events
            </Link>
          </nav>

          <search className="flex-1 md:max-w-lg">
            <form
              method="GET"
              action="/events"
              className="flex flex-col gap-2 sm:flex-row sm:items-end"
            >
              {view === "past" ? (
                <input type="hidden" name="view" value="past" />
              ) : null}
              <div className="flex flex-1 flex-col gap-1">
                <label
                  htmlFor="event-search"
                  className="text-xs font-semibold text-[#475569]"
                >
                  Search events, themes, or venue
                </label>
                <input
                  id="event-search"
                  name="q"
                  type="search"
                  defaultValue={rawQuery}
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="search"
                  placeholder="Search events..."
                  className="min-h-11 w-full rounded-lg border border-[#475569] bg-white px-3.5 py-2 text-base text-[#0b1d3a]"
                />
              </div>
              <div className="flex gap-2">
                <Button type="submit">
                  <Search aria-hidden="true" className="size-4" />
                  <span>Search</span>
                </Button>
                {safeSearch ? (
                  <ButtonLink
                    href={view === "past" ? "/events?view=past" : "/events"}
                    variant="secondary"
                  >
                    Clear
                  </ButtonLink>
                ) : null}
              </div>
            </form>
          </search>
        </div>

        {events.length === 0 ? (
          <Card tinted className="space-y-4 py-12 text-center">
            <h2 className="font-display text-3xl font-bold text-[#0b1d3a]">
              {safeSearch
                ? "No Matching Events Found"
                : view === "past"
                  ? "No Past Events Archived Yet"
                  : "Upcoming Events Calendar"}
            </h2>
            <p className="mx-auto max-w-[54ch] text-sm leading-relaxed text-[#475569]">
              {safeSearch
                ? `No published ${view} events matched "${safeSearch}".`
                : view === "past"
                  ? "Concluded parish programmes will be archived here after their scheduled dates."
                  : "New special programmes and parish conferences will appear here as soon as our editorial team publishes them."}
            </p>
            {safeSearch ? (
              <div>
                <ButtonLink
                  href={view === "past" ? "/events?view=past" : "/events"}
                  variant="secondary"
                >
                  Reset filter
                </ButtonLink>
              </div>
            ) : null}
          </Card>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {events.map((event) => (
              <Card
                key={event.id}
                className="flex flex-col justify-between overflow-hidden p-0"
              >
                <div>
                  {event.flyer_image_url ? (
                    <Image
                      src={event.flyer_image_url}
                      alt={`Flyer for ${event.title}`}
                      width={800}
                      height={600}
                      loading="lazy"
                      unoptimized
                      className="aspect-[4/3] w-full object-cover"
                    />
                  ) : null}

                  <div className="space-y-3 p-5">
                    <div className="flex flex-wrap gap-1.5">
                      {event.is_featured ? (
                        <Badge tone="gold" icon={<Sparkles className="size-3" />}>
                          Featured
                        </Badge>
                      ) : null}
                      <Badge tone={view === "past" ? "neutral" : "navy"}>
                        {view === "past" ? "Past Programme" : "Upcoming"}
                      </Badge>
                    </div>

                    <h2 className="font-display text-2xl font-bold text-[#0b1d3a]">
                      {event.title}
                    </h2>

                    {event.theme ? (
                      <p className="rounded-lg border border-[#c59b27]/35 bg-[#f3e4b2]/35 px-3 py-1.5 text-xs font-bold text-[#5c4302]">
                        Theme: {event.theme}
                      </p>
                    ) : null}

                    <div className="space-y-1.5 text-xs text-[#475569]">
                      <p className="flex items-start gap-2">
                        <CalendarDays
                          aria-hidden="true"
                          className="mt-0.5 size-4 shrink-0 text-[#9a7209]"
                        />
                        <span>
                          <strong className="text-[#0b1d3a]">Starts:</strong>{" "}
                          {formatLagosEventDateTime(event.start_at)}
                          {event.end_at ? (
                            <>
                              <br />
                              <strong className="text-[#0b1d3a]">Ends:</strong>{" "}
                              {formatLagosEventDateTime(event.end_at)}
                            </>
                          ) : null}
                        </span>
                      </p>
                      <p className="flex items-start gap-2">
                        <MapPin
                          aria-hidden="true"
                          className="mt-0.5 size-4 shrink-0 text-[#9a7209]"
                        />
                        <span>{event.location}</span>
                      </p>
                    </div>

                    <p className="text-sm leading-relaxed text-[#475569] whitespace-pre-line">
                      {event.description}
                    </p>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
