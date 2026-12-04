import { BookOpen, ExternalLink, Headphones, Pencil, Plus, Video } from "lucide-react";
import Link from "next/link";
import { ConfirmDeleteButton } from "@/components/admin/ConfirmDeleteButton";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { requireActiveAdmin } from "@/lib/auth/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  deleteSermonAction,
  toggleSermonPublishAction,
} from "./actions";

export const dynamic = "force-dynamic";

export default async function AdminSermonsPage() {
  await requireActiveAdmin();
  const supabase = await createSupabaseServerClient();

  const { data: sermons, error } = await supabase
    .from("sermons")
    .select("*")
    .order("sermon_date", { ascending: false });

  return (
    <section aria-labelledby="admin-sermons-heading" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1
            id="admin-sermons-heading"
            className="font-display text-3xl font-bold text-[#0b1d3a]"
          >
            Sermons &amp; Devotionals
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Publish text-only devotionals or enrich them with optional YouTube
            video, cover artwork, and MP3 audio.
          </p>
        </div>

        <ButtonLink href="/admin/sermons/new">
          <Plus aria-hidden="true" className="size-4" />
          <span>New Sermon</span>
        </ButtonLink>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-[#8b1e2d]/30 bg-[#8b1e2d]/10 p-4 text-sm font-medium text-[#8b1e2d]"
        >
          Could not load sermons: {error.message}
        </div>
      ) : !sermons || sermons.length === 0 ? (
        <Card tinted className="space-y-3 py-10 text-center">
          <h2 className="font-display text-2xl font-bold text-[#0b1d3a]">
            No Sermons Yet
          </h2>
          <p className="text-sm text-[#475569]">
            Create your first Sunday message or midweek devotional—media fields
            are completely optional.
          </p>
          <div>
            <ButtonLink href="/admin/sermons/new">Create First Sermon</ButtonLink>
          </div>
        </Card>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#0b1d3a]/15 bg-white shadow-xs">
          <table className="w-full border-collapse text-start text-sm">
            <caption className="sr-only">Parish Sermons</caption>
            <thead>
              <tr className="border-b border-[#0b1d3a]/15 bg-[#faf9f6] text-xs font-bold tracking-wider text-[#475569] uppercase">
                <th scope="col" className="px-4 py-3 text-start">
                  Sermon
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
                      {sermon.preacher} · {sermon.scripture_reference}
                    </p>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-xs text-[#475569]">
                    {sermon.sermon_date}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex flex-wrap gap-1.5">
                      <Badge tone="neutral" icon={<BookOpen className="size-3" />}>
                        Text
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
