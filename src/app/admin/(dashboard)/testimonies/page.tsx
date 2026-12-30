import { TestimonyModerationQueue } from "@/components/admin/TestimonyModerationQueue";
import { Card } from "@/components/ui/Card";
import { requireActiveAdmin } from "@/lib/auth/admin";
import { selectUnreadServiceTestimonies } from "@/lib/pdf/pulpit-helpers";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  AUDIO_STORAGE_PATH_REGEX,
  TESTIMONY_AUDIO_BUCKET,
} from "@/lib/validators/testimony-audio";
import type {
  AdminTestimonyRow,
  Testimony,
  TestimonyAudioStorageSummary,
} from "@/types/database";

export const dynamic = "force-dynamic";

const ADMIN_AUDIO_SIGNED_TTL_SECONDS = 3600; // 1 hour
const ORPHAN_MIN_AGE_MS = 24 * 60 * 60 * 1000; // 24 hours
const STORAGE_LIST_PAGE_SIZE = 100;
const MAX_STORAGE_LIST_PAGES = 20;

async function signAdminTestimonyAudio(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  rows: readonly Testimony[]
): Promise<Map<string, string | null>> {
  const map = new Map<string, string | null>();
  const paths = Array.from(
    new Set(
      rows
        .map((row) => row.audio_storage_path)
        .filter((path): path is string => Boolean(path))
    )
  );

  if (paths.length === 0) {
    return map;
  }

  try {
    const { data, error } = await supabase.storage
      .from(TESTIMONY_AUDIO_BUCKET)
      .createSignedUrls(paths, ADMIN_AUDIO_SIGNED_TTL_SECONDS);

    if (error || !data) {
      console.error(
        "[admin/testimonies] createSignedUrls failed:",
        error?.message ?? "No data returned"
      );
      return map;
    }

    for (const entry of data) {
      if (!entry.path) continue;
      map.set(entry.path, !entry.error && entry.signedUrl ? entry.signedUrl : null);
    }
  } catch (err) {
    console.error(
      "[admin/testimonies] signing exception:",
      err instanceof Error ? err.message : "Unknown error"
    );
  }

  return map;
}

async function computeAudioStorageSummary(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  rows: readonly Testimony[]
): Promise<TestimonyAudioStorageSummary> {
  const referencedPaths = new Set(
    rows
      .map((row) => row.audio_storage_path)
      .filter((path): path is string => Boolean(path))
  );

  let activeFileCount = 0;
  let totalBytes = 0;
  let orphanCountOver24h = 0;
  let orphanBytesOver24h = 0;
  let isPartial = false;
  const cutoffMs = Date.now() - ORPHAN_MIN_AGE_MS;

  try {
    for (let page = 0; page < MAX_STORAGE_LIST_PAGES; page += 1) {
      const { data: items, error } = await supabase.storage
        .from(TESTIMONY_AUDIO_BUCKET)
        .list("audio", {
          limit: STORAGE_LIST_PAGE_SIZE,
          offset: page * STORAGE_LIST_PAGE_SIZE,
          sortBy: { column: "name", order: "asc" },
        });

      if (error || !items) {
        return {
          activeFileCount: referencedPaths.size,
          totalBytes: rows.reduce(
            (sum, row) => sum + (row.audio_size_bytes ?? 0),
            0
          ),
          orphanCountOver24h: 0,
          orphanBytesOver24h: 0,
          isPartial: false,
          storageUnavailable: true,
        };
      }

      for (const item of items) {
        if (!item.name || item.id === null || item.name === ".emptyFolderPlaceholder") {
          continue;
        }
        const candidatePath = `audio/${item.name}`;
        if (!AUDIO_STORAGE_PATH_REGEX.test(candidatePath)) {
          continue;
        }

        const sizeBytes =
          item.metadata &&
          typeof item.metadata === "object" &&
          "size" in item.metadata &&
          typeof item.metadata.size === "number" &&
          Number.isFinite(item.metadata.size)
            ? item.metadata.size
            : 0;

        activeFileCount += 1;
        totalBytes += sizeBytes;

        const createdMs = item.created_at ? Date.parse(item.created_at) : Number.NaN;
        if (
          !referencedPaths.has(candidatePath) &&
          Number.isFinite(createdMs) &&
          createdMs < cutoffMs
        ) {
          orphanCountOver24h += 1;
          orphanBytesOver24h += sizeBytes;
        }
      }

      if (items.length < STORAGE_LIST_PAGE_SIZE) {
        break;
      }

      if (page === MAX_STORAGE_LIST_PAGES - 1) {
        isPartial = true;
      }
    }

    return {
      activeFileCount,
      totalBytes,
      orphanCountOver24h,
      orphanBytesOver24h,
      isPartial,
    };
  } catch {
    return {
      activeFileCount: referencedPaths.size,
      totalBytes: rows.reduce(
        (sum, row) => sum + (row.audio_size_bytes ?? 0),
        0
      ),
      orphanCountOver24h: 0,
      orphanBytesOver24h: 0,
      isPartial: false,
      storageUnavailable: true,
    };
  }
}

export default async function AdminTestimoniesPage() {
  await requireActiveAdmin();
  const supabase = await createSupabaseServerClient();

  const { data: testimonies, error } = await supabase
    .from("testimonies")
    .select("*")
    .order("created_at", { ascending: false });

  const rows: Testimony[] = testimonies ?? [];
  const [signedUrlMap, storageSummary] = await Promise.all([
    signAdminTestimonyAudio(supabase, rows),
    computeAudioStorageSummary(supabase, rows),
  ]);

  const enrichedRows: AdminTestimonyRow[] = rows.map((row) => ({
    ...row,
    signed_audio_url: row.audio_storage_path
      ? (signedUrlMap.get(row.audio_storage_path) ?? null)
      : null,
  }));

  const pendingCount = rows.filter((r) => r.status === "pending").length;
  const approvedCount = rows.filter((r) => r.status === "approved").length;
  const unreadPulpitCount = selectUnreadServiceTestimonies(rows).length;
  const archivedCount = rows.filter((r) => r.status === "archived").length;

  return (
    <section aria-labelledby="admin-testimonies-heading" className="space-y-6">
      <div>
        <h1
          id="admin-testimonies-heading"
          className="font-display text-3xl font-bold text-[#0b1d3a]"
        >
          Testimony Moderation &amp; Pulpit PDF
        </h1>
        <p className="mt-1 text-sm text-[#475569]">
          Review written and voice testimonies, manage pulpit summaries, approve
          online sharing, generate large-print A4 Sunday pulpit sheets
          client-side, and maintain private audio storage.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <p className="text-xs font-bold tracking-wider text-[#475569] uppercase">
            Pending Review
          </p>
          <p className="mt-1 text-3xl font-bold text-[#9a7209]">
            {pendingCount}
          </p>
        </Card>
        <Card>
          <p className="text-xs font-bold tracking-wider text-[#475569] uppercase">
            Approved
          </p>
          <p className="mt-1 text-3xl font-bold text-[#0b1d3a]">
            {approvedCount}
          </p>
        </Card>
        <Card>
          <p className="text-xs font-bold tracking-wider text-[#475569] uppercase">
            Unread Sunday Pulpit
          </p>
          <p className="mt-1 text-3xl font-bold text-[#16325c]">
            {unreadPulpitCount}
          </p>
        </Card>
        <Card>
          <p className="text-xs font-bold tracking-wider text-[#475569] uppercase">
            Archived
          </p>
          <p className="mt-1 text-3xl font-bold text-[#475569]">
            {archivedCount}
          </p>
        </Card>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-[#8b1e2d]/30 bg-[#8b1e2d]/10 p-4 text-sm font-medium text-[#8b1e2d]"
        >
          Could not load testimonies: {error.message}
        </div>
      ) : (
        <TestimonyModerationQueue
          testimonies={enrichedRows}
          storageSummary={storageSummary}
        />
      )}
    </section>
  );
}
