import {
  ArrowLeft,
  BookOpen,
  Calendar,
  Download,
  Headphones,
  Quote,
  User,
  Video,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { OfflineAwareSermonCover } from "@/components/home/OfflineAwareSermonCover";
import { RichTextRenderer } from "@/components/sermons/RichTextRenderer";
import { WordReaderShell } from "@/components/sermons/WordReaderShell";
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
import type {
  Json,
  LinkedHymnSummary,
  SermonWithSegment,
} from "@/types/database";

interface JoinedLinkedHymn {
  hymn_number: number;
  title_en: string;
  title_yo: string | null;
  author: string | null;
  stanzas_en: Json;
  is_published: boolean;
}

function extractFirstLineFromStanzas(stanzas: Json): string | null {
  if (!Array.isArray(stanzas) || stanzas.length === 0) return null;
  const firstStanza = stanzas[0];
  if (
    !firstStanza ||
    typeof firstStanza !== "object" ||
    Array.isArray(firstStanza)
  ) {
    return null;
  }
  const lines = (firstStanza as { lines?: unknown }).lines;
  if (!Array.isArray(lines) || typeof lines[0] !== "string") return null;
  const trimmed = lines[0].trim();
  return trimmed.length > 0 ? trimmed : null;
}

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
    return { title: "Word & Devotionals" };
  }

  const { data } = await supabase
    .from("sermons")
    .select(
      "title, preacher, scripture_reference, attribution, devotional_text, cover_image_url"
    )
    .eq("slug", slug)
    .eq("is_published", true)
    .maybeSingle();

  if (!data) {
    return { title: "Entry Not Found" };
  }

  const refText = data.scripture_reference
    ? ` (${data.scripture_reference})`
    : "";
  const authorText = data.attribution ?? data.preacher;

  return buildPageMetadata({
    title: data.title,
    description: `${data.title} — ${authorText}${refText}. ${data.devotional_text.slice(0, 110)}`,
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

  const { data: rawSermon } = await supabase
    .from("sermons")
    .select(
      "*, word_segments (id, slug, name, short_label, is_active), hymns (hymn_number, title_en, title_yo, author, stanzas_en, is_published)"
    )
    .eq("slug", slug)
    .eq("is_published", true)
    .maybeSingle();

  if (!rawSermon) {
    notFound();
  }

  const sermon = rawSermon as SermonWithSegment & {
    hymns?: JoinedLinkedHymn | null;
  };
  const joinedHymn = sermon.hymns;
  const linkedHymn: LinkedHymnSummary | null =
    joinedHymn && joinedHymn.is_published !== false
      ? {
          hymn_number: joinedHymn.hymn_number,
          title_en: joinedHymn.title_en,
          title_yo: joinedHymn.title_yo,
          author: joinedHymn.author,
          first_line: extractFirstLineFromStanzas(joinedHymn.stanzas_en),
        }
      : null;
  const segmentName = sermon.word_segments?.name ?? "Sermons";
  const segmentShortLabel = sermon.word_segments?.short_label ?? "Sermons";
  const segmentHref = sermon.word_segments?.slug
    ? `/sermons?segment=${encodeURIComponent(sermon.word_segments.slug)}`
    : "/sermons";

  const embedUrl = toYouTubeNoCookieEmbedUrl(sermon.youtube_url);
  const mp3DownloadUrl = sermon.audio_mp3_url
    ? buildSermonMp3DownloadUrl(sermon.audio_mp3_url, sermon.slug)
    : null;

  return (
    <article className="mx-auto max-w-4xl space-y-8 px-4 py-10 sm:px-6 sm:py-14">
      <nav aria-label="Breadcrumb">
        <ol className="flex flex-wrap items-center gap-2 text-sm text-[#475569]">
          <li>
            <Link
              href="/"
              className="underline underline-offset-4 hover:text-[#0b1d3a]"
            >
              Home
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li>
            <Link
              href="/sermons"
              className="underline underline-offset-4 hover:text-[#0b1d3a]"
            >
              Word &amp; Devotionals
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li>
            <Link
              href={segmentHref}
              className="underline underline-offset-4 hover:text-[#0b1d3a]"
            >
              {segmentShortLabel}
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
          <Badge tone="navy">{segmentName}</Badge>
          {sermon.scripture_reference ? (
            <Badge tone="gold" icon={<BookOpen className="size-3.5" />}>
              {sermon.scripture_reference}
            </Badge>
          ) : null}
          {embedUrl ? (
            <Badge tone="neutral" icon={<Video className="size-3.5" />}>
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
          {sermon.attribution ? (
            <p className="font-medium text-[#9a7209]">{sermon.attribution}</p>
          ) : null}
        </div>
      </header>

      <div className="relative aspect-video overflow-hidden rounded-2xl border border-[#0b1d3a]/15 bg-[#0b1d3a] shadow-xs">
        <OfflineAwareSermonCover
          src={sermon.cover_image_url ?? DEFAULT_SERMON_COVER_IMAGE}
          alt={`Cover artwork for ${sermon.title}`}
          unoptimized={Boolean(sermon.cover_image_url)}
          label={`${segmentName} · ${sermon.title}`}
          priority
          sizes="(max-width: 896px) 100vw, 896px"
        />
      </div>

      {embedUrl ? (
        <section aria-label="Video Sermon" className="space-y-3">
          <h2 className="font-display text-2xl font-bold text-[#0b1d3a]">
            Watch Message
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

      {sermon.memory_verse ? (
        <Card
          tinted
          data-testid="memory-verse-callout"
          className="border-s-4 border-[#c59b27] bg-[#faf9f6] p-5 sm:p-6"
        >
          <div className="flex items-start gap-3">
            <Quote
              aria-hidden="true"
              className="mt-1 size-5 shrink-0 text-[#9a7209]"
            />
            <div className="space-y-1.5">
              <p className="text-xs font-bold tracking-[0.14em] text-[#9a7209] uppercase">
                Memory Verse
                {sermon.scripture_reference
                  ? ` · ${sermon.scripture_reference}`
                  : ""}
              </p>
              <p className="font-display text-xl font-semibold italic leading-relaxed text-[#0b1d3a]">
                &ldquo;{sermon.memory_verse}&rdquo;
              </p>
            </div>
          </div>
        </Card>
      ) : null}

      <WordReaderShell
        sermonId={sermon.id}
        slug={sermon.slug}
        title={sermon.title}
        preacher={sermon.preacher}
        segmentName={segmentName}
        sermonDate={sermon.sermon_date}
        initialAmenCount={sermon.amen_count ?? 0}
        memoryVerse={sermon.memory_verse}
        scriptureReference={sermon.scripture_reference}
        linkedHymn={linkedHymn}
      >
        <RichTextRenderer
          contentJson={sermon.content_json}
          fallbackPlainText={sermon.devotional_text}
        />
      </WordReaderShell>

      <div className="flex flex-wrap gap-3 pt-2">
        <ButtonLink href={segmentHref} variant="secondary">
          <ArrowLeft aria-hidden="true" className="size-4" />
          <span>Back to {segmentShortLabel}</span>
        </ButtonLink>
        {sermon.word_segments?.slug ? (
          <ButtonLink href="/sermons" variant="ghost">
            View All Word &amp; Devotionals
          </ButtonLink>
        ) : null}
      </div>
    </article>
  );
}
