import {
  ArrowLeft,
  BookOpen,
  Calendar,
  Download,
  Headphones,
  User,
  Video,
} from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import {
  DEFAULT_SERMON_COVER_IMAGE,
  buildSermonMp3DownloadUrl,
} from "@/lib/media/storage";
import { buildPageMetadata } from "@/lib/metadata";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { toYouTubeNoCookieEmbedUrl } from "@/lib/validators/sermon";

export const revalidate = 60;

function formatSermonDate(dateString: string): string {
  const parsed = new Date(`${dateString}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return dateString;
  return new Intl.DateTimeFormat("en-NG", {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(parsed);
}

interface SermonDetailPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: SermonDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const supabase = createSupabasePublicClient();
  if (!supabase) {
    return { title: "Sermon" };
  }

  const { data } = await supabase
    .from("sermons")
    .select("title, preacher, scripture_reference, cover_image_url")
    .eq("slug", slug)
    .eq("is_published", true)
    .maybeSingle();

  if (!data) {
    return { title: "Sermon Not Found" };
  }

  return buildPageMetadata({
    title: data.title,
    description: `${data.title} by ${data.preacher} (${data.scripture_reference}) — RCCG Mount Zion Parish.`,
    path: `/sermons/${slug}`,
    imageUrl: data.cover_image_url,
    imageAlt: `Cover artwork for ${data.title}`,
    type: "article",
  });
}

export default async function SermonDetailPage({
  params,
}: SermonDetailPageProps) {
  const { slug } = await params;
  const supabase = createSupabasePublicClient();
  if (!supabase) {
    notFound();
  }

  const { data: sermon } = await supabase
    .from("sermons")
    .select("*")
    .eq("slug", slug)
    .eq("is_published", true)
    .maybeSingle();

  if (!sermon) {
    notFound();
  }

  const embedUrl = toYouTubeNoCookieEmbedUrl(sermon.youtube_url);
  const mp3DownloadUrl = sermon.audio_mp3_url
    ? buildSermonMp3DownloadUrl(sermon.audio_mp3_url, sermon.slug)
    : null;
  const paragraphs = sermon.devotional_text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <article className="mx-auto max-w-4xl space-y-8 px-4 py-10 sm:px-6 sm:py-14">
      <nav aria-label="Breadcrumb">
        <ol className="flex flex-wrap items-center gap-2 text-sm text-[#475569]">
          <li>
            <Link href="/" className="underline underline-offset-4 hover:text-[#0b1d3a]">
              Home
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li>
            <Link
              href="/sermons"
              className="underline underline-offset-4 hover:text-[#0b1d3a]"
            >
              Sermons
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" className="font-semibold text-[#0b1d3a]">
            {sermon.title}
          </li>
        </ol>
      </nav>

      <header className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="gold" icon={<BookOpen className="size-3.5" />}>
            {sermon.scripture_reference}
          </Badge>
          {embedUrl ? (
            <Badge tone="navy" icon={<Video className="size-3.5" />}>
              Video Included
            </Badge>
          ) : null}
          {sermon.audio_mp3_url ? (
            <Badge tone="crimson" icon={<Headphones className="size-3.5" />}>
              Audio MP3
            </Badge>
          ) : null}
        </div>

        <h1
          style={{ fontSize: "var(--text-h1)" }}
          className="font-display font-bold tracking-tight text-[#0b1d3a]"
        >
          {sermon.title}
        </h1>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-[#475569]">
          <p className="flex items-center gap-1.5 font-semibold text-[#0b1d3a]">
            <User aria-hidden="true" className="size-4 text-[#9a7209]" />
            <span>{sermon.preacher}</span>
          </p>
          <p className="flex items-center gap-1.5">
            <Calendar aria-hidden="true" className="size-4 text-[#9a7209]" />
            <time dateTime={sermon.sermon_date}>
              {formatSermonDate(sermon.sermon_date)}
            </time>
          </p>
        </div>
      </header>

      <div className="relative aspect-video overflow-hidden rounded-2xl border border-[#0b1d3a]/15 bg-white shadow-xs">
        <Image
          src={sermon.cover_image_url ?? DEFAULT_SERMON_COVER_IMAGE}
          alt={`Cover artwork for ${sermon.title}`}
          fill
          sizes="(max-width: 896px) 100vw, 896px"
          priority
          fetchPriority="high"
          unoptimized={Boolean(sermon.cover_image_url)}
          className="object-cover"
        />
      </div>

      {embedUrl ? (
        <section aria-label="Video Sermon" className="space-y-3">
          <h2 className="font-display text-2xl font-bold text-[#0b1d3a]">
            Watch Sermon
          </h2>
          <div className="overflow-hidden rounded-2xl border border-[#0b1d3a]/15 bg-black shadow-xs">
            <iframe
              src={embedUrl}
              title={`Video sermon: ${sermon.title}`}
              loading="lazy"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
              className="aspect-video w-full border-0"
            />
          </div>
        </section>
      ) : null}

      {sermon.audio_mp3_url && mp3DownloadUrl ? (
        <Card tinted className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Headphones
                aria-hidden="true"
                className="size-5 text-[#9a7209]"
              />
              <h2 className="font-display text-2xl font-bold text-[#0b1d3a]">
                Listen &amp; Download Audio
              </h2>
            </div>

            <a
              href={mp3DownloadUrl}
              download={`${sermon.slug}.mp3`}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#0b1d3a] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#16325c]"
            >
              <Download aria-hidden="true" className="size-4" />
              <span>Download MP3</span>
            </a>
          </div>

          <audio
            controls
            preload="none"
            src={sermon.audio_mp3_url}
            aria-details="sermon-devotional"
            className="w-full"
          >
            Your browser does not support embedded audio.{" "}
            <a href={mp3DownloadUrl}>Download MP3</a>.
          </audio>
        </Card>
      ) : null}

      <section
        id="sermon-devotional"
        aria-labelledby="devotional-heading"
        className="rounded-2xl border border-[#0b1d3a]/15 bg-white p-6 shadow-xs sm:p-10"
      >
        <h2
          id="devotional-heading"
          className="font-display text-2xl font-bold text-[#0b1d3a]"
        >
          Sermon Notes &amp; Devotional
        </h2>

        <div className="prose-devotional mt-5 space-y-4 text-base leading-relaxed text-[#0b1d3a]">
          {paragraphs.map((paragraph, idx) => (
            <p key={idx} className="whitespace-pre-line">
              {paragraph}
            </p>
          ))}
        </div>
      </section>

      <div className="pt-2">
        <ButtonLink href="/sermons" variant="secondary">
          <ArrowLeft aria-hidden="true" className="size-4" />
          <span>Back to All Sermons</span>
        </ButtonLink>
      </div>
    </article>
  );
}
