"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireActiveAdmin } from "@/lib/auth/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  AUDIO_STORAGE_PATH_REGEX,
  pulpitSummarySchema,
  TESTIMONY_AUDIO_BUCKET,
} from "@/lib/validators/testimony-audio";

const uuidSchema = z.string().uuid("Invalid testimony identifier.");
const statusSchema = z.enum(["pending", "approved", "archived"]);
const markReadIdsSchema = z
  .array(uuidSchema)
  .min(1, "Select at least one service-consented testimony.");

const ORPHAN_MIN_AGE_MS = 24 * 60 * 60 * 1000;
const STORAGE_LIST_PAGE_SIZE = 100;
const MAX_STORAGE_LIST_PAGES = 20;
const STORAGE_DELETE_CHUNK_SIZE = 50;

function isStorageObjectMissingError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const status =
    "status" in err && typeof err.status === "number"
      ? err.status
      : "statusCode" in err
        ? Number((err as { statusCode?: string | number }).statusCode)
        : Number.NaN;
  const code =
    "code" in err && typeof err.code === "string" ? err.code : "";
  const message =
    "message" in err && typeof err.message === "string"
      ? err.message.toLowerCase()
      : "";

  return (
    status === 404 ||
    code === "NoSuchKey" ||
    message.includes("not found") ||
    message.includes("no such key") ||
    message.includes("object not found")
  );
}

export async function updateTestimonyStatusAction(
  id: string,
  status: "pending" | "approved" | "archived"
): Promise<{ ok: boolean; error?: string }> {
  await requireActiveAdmin();

  const parsedId = uuidSchema.safeParse(id);
  const parsedStatus = statusSchema.safeParse(status);

  if (!parsedId.success || !parsedStatus.success) {
    return { ok: false, error: "Invalid testimony moderation request." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("testimonies")
    .update({ status: parsedStatus.data })
    .eq("id", parsedId.data);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/admin/testimonies");
  revalidatePath("/admin");
  revalidatePath("/testimonies");

  return { ok: true };
}

export async function updateTestimonyPulpitSummaryAction(
  id: string,
  summary: string
): Promise<{ ok: boolean; summary?: string | null; error?: string }> {
  await requireActiveAdmin();

  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) {
    return { ok: false, error: "Invalid testimony identifier." };
  }

  const parsedSummary = pulpitSummarySchema.safeParse(summary);
  if (!parsedSummary.success) {
    return {
      ok: false,
      error:
        parsedSummary.error.issues[0]?.message ??
        "Pulpit summary could not be saved.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("testimonies")
    .update({ pulpit_summary: parsedSummary.data })
    .eq("id", parsedId.data);

  if (error) {
    if (error.code === "23514") {
      return {
        ok: false,
        error:
          "Cannot clear the Pulpit Summary while no written note or audio recording remains on this testimony.",
      };
    }
    return { ok: false, error: error.message };
  }

  revalidatePath("/admin/testimonies");
  revalidatePath("/testimonies");

  return { ok: true, summary: parsedSummary.data };
}

export async function markTestimoniesReadAction(
  ids: string[]
): Promise<{ ok: boolean; count?: number; error?: string }> {
  await requireActiveAdmin();

  const parsedIds = markReadIdsSchema.safeParse(ids);
  if (!parsedIds.success) {
    return {
      ok: false,
      error:
        parsedIds.error.issues[0]?.message ??
        "Select at least one approved service-consented testimony.",
    };
  }

  const uniqueIds = Array.from(new Set(parsedIds.data));
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("testimonies")
    .update({
      is_read_in_service: true,
      read_in_service_at: new Date().toISOString(),
    })
    .in("id", uniqueIds)
    .eq("status", "approved")
    .eq("consent_read_in_service", true)
    .select("id");

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/admin/testimonies");
  revalidatePath("/admin");

  return { ok: true, count: data?.length ?? uniqueIds.length };
}

export async function unmarkTestimonyReadAction(
  id: string
): Promise<{ ok: boolean; error?: string }> {
  await requireActiveAdmin();

  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) {
    return { ok: false, error: "Invalid testimony identifier." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("testimonies")
    .update({
      is_read_in_service: false,
      read_in_service_at: null,
    })
    .eq("id", parsedId.data);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/admin/testimonies");
  revalidatePath("/admin");

  return { ok: true };
}

export async function deleteTestimonyAudioAction(
  id: string
): Promise<{ ok: boolean; code?: "NO_TEXT_REMAINING"; error?: string }> {
  await requireActiveAdmin();

  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) {
    return { ok: false, error: "Invalid testimony identifier." };
  }

  const supabase = await createSupabaseServerClient();
  const { data: row, error: fetchError } = await supabase
    .from("testimonies")
    .select("id, body, pulpit_summary, audio_storage_path")
    .eq("id", parsedId.data)
    .maybeSingle();

  if (fetchError) {
    return { ok: false, error: fetchError.message };
  }

  if (!row) {
    return { ok: false, error: "Testimony was not found." };
  }

  if (!row.audio_storage_path) {
    return { ok: true };
  }

  // Early UX check before attempting the atomic DB detachment transition.
  const hasRemainingText = Boolean(
    row.body?.trim() || row.pulpit_summary?.trim()
  );
  if (!hasRemainingText) {
    return {
      ok: false,
      code: "NO_TEXT_REMAINING",
      error:
        "This audio-only testimony has no written note or pulpit summary. Save a Pulpit Summary first, or delete the entire testimony.",
    };
  }

  // Flip order to DB update first, Storage removal second:
  // Postgres CHECK constraint (`testimonies_content_consistency_check`) atomically
  // guarantees `body` or `pulpit_summary` is still non-empty at commit time.
  const { data: updatedRow, error: updateError } = await supabase
    .from("testimonies")
    .update({
      submission_type: "written",
      audio_storage_path: null,
      audio_mime_type: null,
      audio_duration_seconds: null,
      audio_size_bytes: null,
      audio_public_consent: false,
    })
    .eq("id", parsedId.data)
    .eq("audio_storage_path", row.audio_storage_path)
    .select("id")
    .maybeSingle();

  if (updateError) {
    if (updateError.code === "23514") {
      return {
        ok: false,
        code: "NO_TEXT_REMAINING",
        error:
          "This audio-only testimony has no written note or pulpit summary. Save a Pulpit Summary first, or delete the entire testimony.",
      };
    }
    return { ok: false, error: updateError.message };
  }

  if (!updatedRow) {
    // Another request already detached or deleted the audio path.
    revalidatePath("/admin/testimonies");
    revalidatePath("/admin");
    revalidatePath("/testimonies");
    return { ok: true };
  }

  const { error: removeError } = await supabase.storage
    .from(TESTIMONY_AUDIO_BUCKET)
    .remove([row.audio_storage_path]);

  if (removeError && !isStorageObjectMissingError(removeError)) {
    // DB detachment already committed cleanly; orphan cleanup (>24h) will reclaim the file.
    console.warn(
      "[admin/testimonies] audio detached in DB but storage removal failed transiently:",
      removeError.message
    );
  }

  revalidatePath("/admin/testimonies");
  revalidatePath("/admin");
  revalidatePath("/testimonies");

  return { ok: true };
}

export async function deleteTestimonyAction(
  id: string
): Promise<{ ok: boolean; error?: string }> {
  await requireActiveAdmin();

  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) {
    return { ok: false, error: "Invalid testimony identifier." };
  }

  const supabase = await createSupabaseServerClient();
  const { data: row, error: fetchError } = await supabase
    .from("testimonies")
    .select("id, audio_storage_path")
    .eq("id", parsedId.data)
    .maybeSingle();

  if (fetchError) {
    return { ok: false, error: fetchError.message };
  }

  if (row?.audio_storage_path) {
    const { error: removeError } = await supabase.storage
      .from(TESTIMONY_AUDIO_BUCKET)
      .remove([row.audio_storage_path]);

    if (removeError && !isStorageObjectMissingError(removeError)) {
      return {
        ok: false,
        error:
          removeError.message ||
          "Could not remove the attached audio file from storage.",
      };
    }
  }

  const { error } = await supabase
    .from("testimonies")
    .delete()
    .eq("id", parsedId.data);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/admin/testimonies");
  revalidatePath("/admin");
  revalidatePath("/testimonies");

  return { ok: true };
}

export async function cleanupOrphanedTestimonyAudioAction(): Promise<{
  ok: boolean;
  deletedCount?: number;
  freedBytes?: number;
  error?: string;
}> {
  await requireActiveAdmin();

  const supabase = await createSupabaseServerClient();
  const referencedPaths = new Set<string>();
  const REF_PAGE_SIZE = 1000;
  let lastId: string | null = null;

  while (true) {
    let query = supabase
      .from("testimonies")
      .select("id, audio_storage_path")
      .not("audio_storage_path", "is", null)
      .order("id", { ascending: true })
      .limit(REF_PAGE_SIZE);

    if (lastId !== null) {
      query = query.gt("id", lastId);
    }

    const { data: referencedRows, error: refError } = await query;

    if (refError) {
      return { ok: false, error: refError.message };
    }

    if (!referencedRows || referencedRows.length === 0) {
      break;
    }

    for (const row of referencedRows) {
      if (row.audio_storage_path) {
        referencedPaths.add(row.audio_storage_path);
      }
    }

    if (referencedRows.length < REF_PAGE_SIZE) {
      break;
    }

    lastId = referencedRows[referencedRows.length - 1]!.id;
  }

  const cutoffMs = Date.now() - ORPHAN_MIN_AGE_MS;
  const orphanCandidates: Array<{ path: string; sizeBytes: number }> = [];

  for (let page = 0; page < MAX_STORAGE_LIST_PAGES; page += 1) {
    const { data: items, error: listError } = await supabase.storage
      .from(TESTIMONY_AUDIO_BUCKET)
      .list("audio", {
        limit: STORAGE_LIST_PAGE_SIZE,
        offset: page * STORAGE_LIST_PAGE_SIZE,
        sortBy: { column: "name", order: "asc" },
      });

    if (listError) {
      return { ok: false, error: listError.message };
    }

    for (const item of items ?? []) {
      if (
        !item.name ||
        item.id === null ||
        item.name === ".emptyFolderPlaceholder"
      ) {
        continue;
      }

      const candidatePath = `audio/${item.name}`;
      if (!AUDIO_STORAGE_PATH_REGEX.test(candidatePath)) {
        continue;
      }

      const createdMs = item.created_at
        ? Date.parse(item.created_at)
        : Number.NaN;
      if (
        referencedPaths.has(candidatePath) ||
        !Number.isFinite(createdMs) ||
        createdMs >= cutoffMs
      ) {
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

      orphanCandidates.push({ path: candidatePath, sizeBytes });
    }

    if (!items || items.length < STORAGE_LIST_PAGE_SIZE) {
      break;
    }
  }

  let deletedCount = 0;
  let freedBytes = 0;

  for (let i = 0; i < orphanCandidates.length; i += STORAGE_DELETE_CHUNK_SIZE) {
    const chunk = orphanCandidates.slice(i, i + STORAGE_DELETE_CHUNK_SIZE);
    const { error: removeError } = await supabase.storage
      .from(TESTIMONY_AUDIO_BUCKET)
      .remove(chunk.map((item) => item.path));

    if (removeError && !isStorageObjectMissingError(removeError)) {
      return {
        ok: false,
        deletedCount,
        freedBytes,
        error: removeError.message,
      };
    }

    deletedCount += chunk.length;
    freedBytes += chunk.reduce((sum, item) => sum + item.sizeBytes, 0);
  }

  revalidatePath("/admin/testimonies");

  return { ok: true, deletedCount, freedBytes };
}
