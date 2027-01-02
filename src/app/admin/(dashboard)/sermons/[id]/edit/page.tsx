import Link from "next/link";
import { notFound } from "next/navigation";
import { updateSermonAction } from "@/app/admin/(dashboard)/sermons/actions";
import { SermonForm } from "@/components/admin/SermonForm";
import { requireActiveAdmin } from "@/lib/auth/admin";
import { getAdminHymnPickerOptions } from "@/lib/hymns/queries";
import { getOneSignalServerStatus } from "@/lib/push/onesignal";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

interface EditSermonPageProps {
  params: Promise<{ id: string }>;
}

export default async function EditSermonPage({ params }: EditSermonPageProps) {
  await requireActiveAdmin();
  const { id } = await params;

  const supabase = await createSupabaseServerClient();
  const [sermonRes, segmentsRes, lastLogRes] = await Promise.all([
    supabase.from("sermons").select("*").eq("id", id).maybeSingle(),
    supabase
      .from("word_segments")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
    supabase
      .from("push_notification_logs")
      .select("created_at")
      .eq("source_type", "sermon")
      .eq("source_id", id)
      .eq("status", "sent")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (sermonRes.error || segmentsRes.error) {
    const errorMessage =
      sermonRes.error?.message ||
      segmentsRes.error?.message ||
      "Unable to load entry details.";
    return (
      <section aria-labelledby="edit-sermon-heading" className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1
            id="edit-sermon-heading"
            className="font-display text-3xl font-bold text-[#0b1d3a]"
          >
            Edit Entry
          </h1>
          <Link
            href="/admin/sermons"
            className="text-sm font-semibold text-[#16325c] underline underline-offset-4"
          >
            Back to Sermons &amp; Devotionals
          </Link>
        </div>

        <div
          role="alert"
          className="rounded-xl border border-[#8b1e2d]/30 bg-[#8b1e2d]/10 p-4 text-sm font-medium text-[#8b1e2d]"
        >
          Could not load entry for editing: {errorMessage}
        </div>
      </section>
    );
  }

  if (!sermonRes.data) {
    notFound();
  }

  const { options: hymnOptions, loadError: hymnsLoadError } =
    await getAdminHymnPickerOptions(
      supabase,
      sermonRes.data.linked_hymn_number
    );

  const boundUpdate = updateSermonAction.bind(null, sermonRes.data.id);
  const isPushConfigured = getOneSignalServerStatus().configured;

  return (
    <section aria-labelledby="edit-sermon-heading" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1
            id="edit-sermon-heading"
            className="font-display text-3xl font-bold text-[#0b1d3a]"
          >
            Edit Entry
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Update content segment, rich-text notes, devotional metadata, or
            optional video, cover, and MP3 media.
          </p>
        </div>

        <Link
          href="/admin/sermons"
          className="text-sm font-semibold text-[#16325c] underline underline-offset-4"
        >
          Back to Sermons &amp; Devotionals
        </Link>
      </div>

      <SermonForm
        action={boundUpdate}
        segments={segmentsRes.data ?? []}
        hymns={hymnOptions}
        hymnsLoadError={hymnsLoadError}
        initialSermon={sermonRes.data}
        isPushConfigured={isPushConfigured}
        lastNotifiedAt={lastLogRes.data?.created_at ?? null}
        submitLabel="Update Entry"
      />
    </section>
  );
}
