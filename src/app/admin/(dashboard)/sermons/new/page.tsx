import Link from "next/link";
import { SermonForm } from "@/components/admin/SermonForm";
import { requireActiveAdmin } from "@/lib/auth/admin";
import { getAdminHymnPickerOptions } from "@/lib/hymns/queries";
import { getOneSignalServerStatus } from "@/lib/push/onesignal";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSermonAction } from "../actions";

export const dynamic = "force-dynamic";

interface NewSermonPageProps {
  searchParams: Promise<{ segment?: string }>;
}

export default async function NewSermonPage({
  searchParams,
}: NewSermonPageProps) {
  await requireActiveAdmin();
  const params = await searchParams;
  const supabase = await createSupabaseServerClient();

  const [segmentsRes, hymnsRes] = await Promise.all([
    supabase
      .from("word_segments")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
    getAdminHymnPickerOptions(supabase),
  ]);
  const { data: segments, error: segmentsError } = segmentsRes;
  const { options: hymnOptions, loadError: hymnsLoadError } = hymnsRes;

  if (segmentsError) {
    return (
      <section aria-labelledby="new-sermon-heading" className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1
            id="new-sermon-heading"
            className="font-display text-3xl font-bold text-[#0b1d3a]"
          >
            New Sermon or Devotional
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
          Could not load content segments: {segmentsError.message}
        </div>
      </section>
    );
  }

  const segmentList = segments ?? [];
  const defaultSegmentId =
    segmentList.find((s) => s.slug === params.segment)?.id ??
    segmentList.find((s) => s.slug === "sermons")?.id ??
    segmentList[0]?.id;

  const isPushConfigured = getOneSignalServerStatus().configured;

  return (
    <section aria-labelledby="new-sermon-heading" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1
            id="new-sermon-heading"
            className="font-display text-3xl font-bold text-[#0b1d3a]"
          >
            New Sermon or Devotional
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Required fields: Segment, Title, Preacher/Author, Date, and
            Rich-Text Content. Scripture, memory verse, and media attachments are
            optional.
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
        action={createSermonAction}
        segments={segmentList}
        hymns={hymnOptions}
        hymnsLoadError={hymnsLoadError}
        defaultSegmentId={defaultSegmentId}
        isPushConfigured={isPushConfigured}
        submitLabel="Save Entry"
      />
    </section>
  );
}
