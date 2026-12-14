import { ArrowRight, BookOpen, Headphones, Video } from "lucide-react";
import Image from "next/image";
import { Reveal3D } from "@/components/motion/Reveal3D";
import { TiltCard3D } from "@/components/motion/TiltCard3D";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { DEFAULT_SERMON_COVER_IMAGE } from "@/lib/media/storage";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import type { Sermon } from "@/types/database";

function formatSermonDate(dateString: string): string {
  const parsed = new Date(`${dateString}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return dateString;
  return new Intl.DateTimeFormat("en-NG", {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(parsed);
}

export async function LatestSermonPreview() {
  let latestSermon: Sermon | null = null;

  const supabase = createSupabasePublicClient();
  if (supabase) {
    const { data } = await supabase
      .from("sermons")
      .select("*")
      .eq("is_published", true)
      .order("sermon_date", { ascending: false })
      .limit(1)
      .maybeSingle();

    latestSermon = data ?? null;
  }

  return (
    <section
      aria-labelledby="latest-sermon-heading"
      className="mx-auto max-w-7xl space-y-8 overflow-x-clip px-4 py-14 sm:px-6 sm:py-20"
    >
      <SectionHeader
        headingId="latest-sermon-heading"
        eyebrow="Word of Life"
        title="Latest Sermon & Devotional"
        subtitle="Grow in grace through scripture-anchored teaching, audio recordings, and written parish devotionals."
        action={
          <ButtonLink href="/sermons" variant="secondary">
            <span>All Sermons</span>
            <ArrowRight aria-hidden="true" className="size-4" />
          </ButtonLink>
        }
      />

      {latestSermon ? (
        <Reveal3D>
          <TiltCard3D maxTilt={0} liftY={-4} tapFeedback={false}>
            <Card
              padded={false}
              className="group overflow-hidden transition-shadow duration-300 hover:shadow-md"
            >
              <div className="grid items-stretch md:grid-cols-12">
                <div className="relative aspect-video overflow-hidden md:col-span-5 md:aspect-auto md:min-h-[280px]">
                  <Image
                    src={
                      latestSermon.cover_image_url ?? DEFAULT_SERMON_COVER_IMAGE
                    }
                    alt={`Cover artwork for ${latestSermon.title}`}
                    fill
                    sizes="(max-width: 767px) 100vw, 42vw"
                    loading="lazy"
                    unoptimized={Boolean(latestSermon.cover_image_url)}
                    className="object-cover transition-transform duration-500 ease-out motion-safe:group-hover:scale-[1.03]"
                  />
                </div>

                <div className="flex flex-col justify-between p-6 sm:p-8 md:col-span-7">
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="gold">
                        {latestSermon.scripture_reference}
                      </Badge>
                      <Badge
                        tone="neutral"
                        icon={<BookOpen className="size-3.5" />}
                      >
                        Devotional
                      </Badge>
                      {latestSermon.youtube_url ? (
                        <Badge tone="navy" icon={<Video className="size-3.5" />}>
                          Video
                        </Badge>
                      ) : null}
                      {latestSermon.audio_mp3_url ? (
                        <Badge
                          tone="crimson"
                          icon={<Headphones className="size-3.5" />}
                        >
                          Audio MP3
                        </Badge>
                      ) : null}
                    </div>

                    <h3 className="font-display text-3xl font-bold text-[#0b1d3a]">
                      {latestSermon.title}
                    </h3>

                    <p className="text-sm font-semibold text-[#16325c]">
                      {latestSermon.preacher} ·{" "}
                      <span className="font-normal text-[#475569]">
                        {formatSermonDate(latestSermon.sermon_date)}
                      </span>
                    </p>

                    <p className="prose-devotional line-clamp-3 text-sm leading-relaxed text-[#475569]">
                      {latestSermon.devotional_text}
                    </p>
                  </div>

                  <div className="mt-6">
                    <ButtonLink href={`/sermons/${latestSermon.slug}`}>
                      <span>Read &amp; Listen</span>
                      <ArrowRight aria-hidden="true" className="size-4" />
                    </ButtonLink>
                  </div>
                </div>
              </div>
            </Card>
          </TiltCard3D>
        </Reveal3D>
      ) : (
        <Reveal3D>
          <TiltCard3D maxTilt={0} liftY={-4} tapFeedback={false}>
            <Card
              padded={false}
              className="group overflow-hidden transition-shadow duration-300 hover:shadow-md"
            >
              <div className="grid items-stretch md:grid-cols-12">
                <div className="relative aspect-video overflow-hidden md:col-span-5 md:aspect-auto md:min-h-[280px]">
                  <Image
                    src={DEFAULT_SERMON_COVER_IMAGE}
                    alt="Open Bible and handwritten sermon study notes on a warm wooden desk"
                    fill
                    sizes="(max-width: 767px) 100vw, 42vw"
                    loading="lazy"
                    className="object-cover transition-transform duration-500 ease-out motion-safe:group-hover:scale-[1.03]"
                  />
                </div>

                <div className="flex flex-col justify-between p-6 sm:p-8 md:col-span-7">
                  <div className="space-y-3">
                    <Badge tone="gold">Obadiah 1:17 · Weekly Word</Badge>
                    <h3 className="font-display text-3xl font-bold text-[#0b1d3a]">
                      Sunday Messages &amp; Devotionals
                    </h3>
                    <p className="prose-devotional text-sm leading-relaxed text-[#475569]">
                      Our sermon archive brings together written devotionals,
                      YouTube service broadcasts, and downloadable MP3 messages.
                      New sermons published by the parish editorial team will
                      appear here automatically.
                    </p>
                  </div>

                  <div className="mt-6 flex flex-wrap gap-3">
                    <ButtonLink href="/sermons">
                      Explore Sermon Archive
                    </ButtonLink>
                    <ButtonLink href="/prayer-request" variant="secondary">
                      Request Prayer
                    </ButtonLink>
                  </div>
                </div>
              </div>
            </Card>
          </TiltCard3D>
        </Reveal3D>
      )}
    </section>
  );
}
