import {
  BookOpen,
  ExternalLink,
  FolderCog,
  Headphones,
  Music,
  Pencil,
  Plus,
  Video,
} from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { AdminPushStatusToast } from "@/components/admin/AdminPushStatusToast";
import { ConfirmDeleteButton } from "@/components/admin/ConfirmDeleteButton";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { requireActiveAdmin } from "@/lib/auth/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { SermonWithSegment } from "@/types/database";
import {
  deleteSermonAction,
  toggleSermonPublishAction,
} from "./actions";

export const dynamic = "force-dynamic";

interface AdminSermonsPageProps {
  searchParams: Promise<{ segment?: string }>;
}

export default async function AdminSermonsPage({
  searchParams,
}: AdminSermonsPageProps) {
  await requireActiveAdmin();
  const params = await searchParams;
  const supabase = await createSupabaseServerClient();

  const [segmentsRes, allCountsRes] = await Promise.all([
    supabase
      .from("word_segments")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
    supabase.from("sermons").select("segment_id"),
  ]);

  const segments = segmentsRes.data ?? [];
  const activeFilterSegment =
    segments.find((s) => s.slug === params.segment) ?? null;

  const countsUnavailable = Boolean(allCountsRes.error);
  const countsBySegment = new Map<string, number>();
  if (!countsUnavailable) {
    for (const row of allCountsRes.data ?? []) {
      countsBySegment.set(
        row.segment_id,
        (countsBySegment.get(row.segment_id) ?? 0) + 1
      );
    }
  }
  const totalEntryCount = countsUnavailable
    ? null
    : (allCountsRes.data ?? []).length;

  let sermonsQuery = supabase
    .from("sermons")
    .select(
      "*, word_segments (id, slug, name, short_label, is_active)"
    )
    .order("sermon_date", { ascending: false });

  if (activeFilterSegment) {
    sermonsQuery = sermonsQuery.eq("segment_id", activeFilterSegment.id);
  }

  const { data: rawSermons, error } = await sermonsQuery;
  const sermons = (rawSermons ?? []) as SermonWithSegment[];

  const newEntryHref = activeFilterSegment
    ? `/admin/sermons/new?segment=${encodeURIComponent(activeFilterSegment.slug)}`
    : "/admin/sermons/new";

  return (
    <section aria-labelledby="admin-sermons-heading" className="space-y-6">
      <Suspense fallback={null}>
        <AdminPushStatusToast />
      </Suspense>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1
            id="admin-sermons-heading"
            className="font-display text-3xl font-bold text-[#0b1d3a]"
          >
            Word &amp; Devotionals Hub
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Manage Sunday sermons, Tuesday Wisdom Class &amp; Thursday PPP
            outlines, Open Heavens daily devotionals, and custom segments.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <ButtonLink href="/admin/sermons/segments" variant="secondary">
            <FolderCog aria-hidden="true" className="size-4" />
            <span>Manage Segments</span>
          </ButtonLink>
          <ButtonLink href={newEntryHref}>
            <Plus aria-hidden="true" className="size-4" />
            <span>New Entry</span>
          </ButtonLink>
        </div>
      </div>

      {segmentsRes.error || allCountsRes.error ? (
        <div
          role="alert"
          className="rounded-xl border border-[#8b1e2d]/30 bg-[#8b1e2d]/10 p-4 text-sm font-medium text-[#8b1e2d]"
        >
          {segmentsRes.error
            ? `Could not load segment filters: ${segmentsRes.error.message}`
            : `Segment entry counts are currently unavailable: ${allCountsRes.error?.message}`}
        </div>
      ) : null}

      {segments.length > 0 ? (
        <nav
          aria-label="Filter entries by segment"
          className="flex flex-wrap items-center gap-2"
        >
          <Link
            href="/admin/sermons"
            aria-current={!activeFilterSegment ? "page" : undefined}
            className={`inline-flex min-h-10 items-center gap-2 rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              !activeFilterSegment
                ? "border-[#0b1d3a] bg-[#0b1d3a] text-[#f3e4b2]"
                : "border-[#0b1d3a]/20 bg-white text-[#0b1d3a] hover:bg-[#f2eee6]"
            }`}
          >
            <span>All Segments</span>
            <span className="rounded-full bg-black/15 px-2 py-0.5 text-[11px] tabular-nums">
              {totalEntryCount ?? "—"}
            </span>
          </Link>

          {segments.map((segment) => {
            const isActive = activeFilterSegment?.id === segment.id;
            const count = countsUnavailable
              ? "—"
              : (countsBySegment.get(segment.id) ?? 0);
            return (
              <Link
                key={segment.id}
                href={`/admin/sermons?segment=${encodeURIComponent(segment.slug)}`}
                aria-current={isActive ? "page" : undefined}
                className={`inline-flex min-h-10 items-center gap-2 rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  isActive
                    ? "border-[#0b1d3a] bg-[#0b1d3a] text-[#f3e4b2]"
                    : "border-[#0b1d3a]/20 bg-white text-[#0b1d3a] hover:bg-[#f2eee6]"
                }`}
              >
                <span>{segment.short_label}</span>
                <span className="rounded-full bg-black/15 px-2 py-0.5 text-[11px] tabular-nums">
                  {count}
                </span>
              </Link>
            );
          })}
        </nav>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-[#8b1e2d]/30 bg-[#8b1e2d]/10 p-4 text-sm font-medium text-[#8b1e2d]"
        >
          Could not load entries: {error.message}
        </div>
      ) : sermons.length === 0 ? (
        <Card tinted className="space-y-3 py-10 text-center">
          <h2 className="font-display text-2xl font-bold text-[#0b1d3a]">
            {activeFilterSegment
              ? `No Entries in ${activeFilterSegment.name}`
              : "No Sermons or Devotionals Yet"}
          </h2>
          <p className="text-sm text-[#475569]">
            Create your first message or devotional with the rich-text editor—media
            attachments are completely optional.
          </p>
          <div>
            <ButtonLink href={newEntryHref}>Create First Entry</ButtonLink>
          </div>
        </Card>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#0b1d3a]/15 bg-white shadow-xs">
          <table className="w-full border-collapse text-start text-sm">
            <caption className="sr-only">
              Parish Sermons and Devotionals
            </caption>
            <thead>
              <tr className="border-b border-[#0b1d3a]/15 bg-[#faf9f6] text-xs font-bold tracking-wider text-[#475569] uppercase">
                <th scope="col" className="px-4 py-3 text-start">
                  Title &amp; Author
                </th>
                <th scope="col" className="px-4 py-3 text-start">
                  Segment
                </th>
                <th scope="col" className="px-4 py-3 text-start">
                  Date
                </th>
                <th scope="col" className="px-4 py-3 text-start">
                  Formats
                </th>
                <th scope="col" className="px-4 py-3 text-start">
                  Status
                </th>
                <th scope="col" className="px-4 py-3 text-end">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#0b1d3a]/10">
              {sermons.map((sermon) => (
                <tr key={sermon.id} className="hover:bg-[#faf9f6]/60">
                  <td className="px-4 py-3.5">
                    <p className="font-semibold text-[#0b1d3a]">
                      {sermon.title}
                    </p>
                    <p className="text-xs text-[#475569]">
                      {sermon.preacher}
                      {sermon.scripture_reference
                        ? ` · ${sermon.scripture_reference}`
                        : ""}
                    </p>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5">
                    <Badge tone="navy">
                      {sermon.word_segments?.short_label ?? "Sermons"}
                    </Badge>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-xs text-[#475569]">
                    {sermon.sermon_date}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex flex-wrap gap-1.5">
                      <Badge
                        tone="neutral"
                        icon={<BookOpen className="size-3" />}
                      >
                        {sermon.content_json ? "Rich Text" : "Text"}
                      </Badge>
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
                      {sermon.linked_hymn_number ? (
                        <Badge tone="gold" icon={<Music className="size-3" />}>
                          Hymn {sermon.linked_hymn_number}
                        </Badge>
                      ) : null}
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5">
                    <Badge tone={sermon.is_published ? "gold" : "neutral"}>
                      {sermon.is_published ? "Published" : "Draft"}
                    </Badge>
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <form action={toggleSermonPublishAction}>
                        <input type="hidden" name="id" value={sermon.id} />
                        <input
                          type="hidden"
                          name="nextPublished"
                          value={String(!sermon.is_published)}
                        />
                        <button
                          type="submit"
                          className="inline-flex min-h-9 items-center rounded-lg border border-[#0b1d3a]/25 bg-white px-3 py-1.5 text-xs font-semibold text-[#0b1d3a] hover:bg-[#f2eee6]"
                        >
                          {sermon.is_published ? "Unpublish" : "Publish"}
                        </button>
                      </form>

                      <Link
                        href={`/admin/sermons/${sermon.id}/edit`}
                        className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[#0b1d3a]/25 bg-white px-3 py-1.5 text-xs font-semibold text-[#0b1d3a] hover:bg-[#f2eee6]"
                      >
                        <Pencil aria-hidden="true" className="size-3.5" />
                        <span>Edit</span>
                      </Link>

                      {sermon.is_published ? (
                        <Link
                          href={`/sermons/${sermon.slug}`}
                          target="_blank"
                          className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[#0b1d3a]/25 bg-white px-3 py-1.5 text-xs font-semibold text-[#16325c] hover:bg-[#f2eee6]"
                        >
                          <span>View</span>
                          <ExternalLink aria-hidden="true" className="size-3" />
                        </Link>
                      ) : null}

                      <ConfirmDeleteButton
                        itemTitle={sermon.title}
                        action={deleteSermonAction}
                        hiddenFields={{ id: sermon.id }}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
