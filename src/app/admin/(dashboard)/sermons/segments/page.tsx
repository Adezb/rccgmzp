import Link from "next/link";
import {
  WordSegmentsManager,
  type WordSegmentWithCount,
} from "@/components/admin/WordSegmentsManager";
import { requireActiveAdmin } from "@/lib/auth/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AdminWordSegmentsPage() {
  await requireActiveAdmin();
  const supabase = await createSupabaseServerClient();

  const [segmentsRes, sermonsRes] = await Promise.all([
    supabase
      .from("word_segments")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
    supabase.from("sermons").select("segment_id"),
  ]);

  const countsUnavailable = Boolean(sermonsRes.error);
  const countsBySegment = new Map<string, number>();
  if (!countsUnavailable) {
    for (const row of sermonsRes.data ?? []) {
      countsBySegment.set(
        row.segment_id,
        (countsBySegment.get(row.segment_id) ?? 0) + 1
      );
    }
  }

  const enrichedSegments: WordSegmentWithCount[] = (
    segmentsRes.data ?? []
  ).map((segment) => ({
    ...segment,
    post_count: countsUnavailable ? null : (countsBySegment.get(segment.id) ?? 0),
  }));

  return (
    <section aria-labelledby="admin-segments-heading" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1
            id="admin-segments-heading"
            className="font-display text-3xl font-bold text-[#0b1d3a]"
          >
            Manage Word &amp; Devotional Segments
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Add, rename, reorder, or hide content segments for{" "}
            <code>/sermons</code>. Core system segments are protected from
            deletion.
          </p>
        </div>

        <Link
          href="/admin/sermons"
          className="text-sm font-semibold text-[#16325c] underline underline-offset-4 hover:text-[#0b1d3a]"
        >
          Back to Sermons &amp; Devotionals
        </Link>
      </div>

      {segmentsRes.error ? (
        <div
          role="alert"
          className="rounded-xl border border-[#8b1e2d]/30 bg-[#8b1e2d]/10 p-4 text-sm font-medium text-[#8b1e2d]"
        >
          Could not load segments: {segmentsRes.error.message}
        </div>
      ) : (
        <WordSegmentsManager
          segments={enrichedSegments}
          countsError={sermonsRes.error?.message ?? null}
        />
      )}
    </section>
  );
}
