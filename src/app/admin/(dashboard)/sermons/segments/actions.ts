"use server";

import { revalidatePath } from "next/cache";
import { requireActiveAdmin } from "@/lib/auth/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  normalizeAndValidateSegmentSlug,
  wordSegmentBaseSchema,
} from "@/lib/validators/word-segment";

export interface WordSegmentActionState {
  error?: string;
  success?: string;
  fieldErrors?: Record<string, string[]>;
}

function revalidateWordHubPaths() {
  revalidatePath("/");
  revalidatePath("/sermons");
  revalidatePath("/admin");
  revalidatePath("/admin/sermons");
  revalidatePath("/admin/sermons/new");
  revalidatePath("/admin/sermons/segments");
}

export async function createWordSegmentAction(
  _prevState: WordSegmentActionState,
  formData: FormData
): Promise<WordSegmentActionState> {
  await requireActiveAdmin();

  const parsed = wordSegmentBaseSchema.safeParse({
    name: formData.get("name"),
    slug: formData.get("slug"),
    short_label: formData.get("short_label"),
    description: formData.get("description"),
    sort_order: formData.get("sort_order") || 10,
    is_active: formData.get("is_active") === "on",
  });

  if (!parsed.success) {
    return {
      error: "Please fix the highlighted segment fields before saving.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const slugResult = normalizeAndValidateSegmentSlug(
    parsed.data.name,
    parsed.data.slug
  );
  if (!slugResult.ok) {
    return {
      error: slugResult.error,
      fieldErrors: { slug: [slugResult.error] },
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("word_segments").insert({
    name: parsed.data.name,
    slug: slugResult.slug,
    short_label: parsed.data.short_label,
    description: parsed.data.description,
    sort_order: parsed.data.sort_order,
    is_active: parsed.data.is_active,
    is_system: false,
  });

  if (error) {
    if (error.code === "23505") {
      return {
        error: "A content segment with this URL slug already exists.",
        fieldErrors: { slug: ["Choose a unique segment slug."] },
      };
    }
    return { error: error.message || "Could not create segment." };
  }

  revalidateWordHubPaths();
  return { success: `Segment "${parsed.data.name}" created.` };
}

export async function updateWordSegmentAction(
  segmentId: string,
  _prevState: WordSegmentActionState,
  formData: FormData
): Promise<WordSegmentActionState> {
  await requireActiveAdmin();

  const supabase = await createSupabaseServerClient();
  const { data: existing, error: fetchError } = await supabase
    .from("word_segments")
    .select("*")
    .eq("id", segmentId)
    .maybeSingle();

  if (fetchError || !existing) {
    return { error: "Segment record not found." };
  }

  const parsed = wordSegmentBaseSchema.safeParse({
    name: formData.get("name"),
    slug: existing.is_system ? existing.slug : formData.get("slug"),
    short_label: formData.get("short_label"),
    description: formData.get("description"),
    sort_order: formData.get("sort_order") ?? existing.sort_order,
    is_active:
      existing.slug === "sermons"
        ? true
        : formData.get("is_active") === "on",
  });

  if (!parsed.success) {
    return {
      error: "Please fix the highlighted segment fields before saving.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const slugResult = normalizeAndValidateSegmentSlug(
    parsed.data.name,
    parsed.data.slug
  );
  if (!slugResult.ok) {
    return {
      error: slugResult.error,
      fieldErrors: { slug: [slugResult.error] },
    };
  }

  // Mirror DB trigger guards cleanly in Server Action
  if (existing.is_system && slugResult.slug !== existing.slug) {
    return {
      error: "System segment slugs cannot be changed.",
      fieldErrors: { slug: ["System segment slugs are locked."] },
    };
  }
  if (existing.slug === "sermons" && !parsed.data.is_active) {
    return {
      error: "The core Sermons segment must remain active.",
    };
  }

  const { error } = await supabase
    .from("word_segments")
    .update({
      name: parsed.data.name,
      slug: existing.is_system ? existing.slug : slugResult.slug,
      short_label: parsed.data.short_label,
      description: parsed.data.description,
      sort_order: parsed.data.sort_order,
      is_active: existing.slug === "sermons" ? true : parsed.data.is_active,
    })
    .eq("id", segmentId);

  if (error) {
    if (error.code === "23505") {
      return {
        error: "Another segment already uses this URL slug.",
        fieldErrors: { slug: ["Choose a unique segment slug."] },
      };
    }
    return { error: error.message || "Could not update segment." };
  }

  revalidateWordHubPaths();
  return { success: `Segment "${parsed.data.name}" updated.` };
}

export async function toggleWordSegmentActiveAction(
  segmentId: string,
  nextActive: boolean
): Promise<{ error?: string }> {
  await requireActiveAdmin();
  const supabase = await createSupabaseServerClient();

  const { data: existing, error: fetchError } = await supabase
    .from("word_segments")
    .select("id, slug")
    .eq("id", segmentId)
    .maybeSingle();

  if (fetchError || !existing) {
    return { error: "Segment not found." };
  }
  if (existing.slug === "sermons" && !nextActive) {
    return { error: "The core Sermons segment cannot be deactivated." };
  }

  const { error } = await supabase
    .from("word_segments")
    .update({ is_active: nextActive })
    .eq("id", segmentId);

  if (error) {
    return { error: error.message || "Could not update segment status." };
  }

  revalidateWordHubPaths();
  return {};
}

export async function reorderWordSegmentAction(
  segmentId: string,
  direction: "up" | "down"
): Promise<{ error?: string }> {
  await requireActiveAdmin();
  if (direction !== "up" && direction !== "down") {
    return { error: "Invalid reorder direction." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("reorder_word_segment", {
    p_segment_id: segmentId,
    p_direction: direction,
  });

  if (error) {
    if (error.code === "P0002") {
      return { error: "Segment not found." };
    }
    return { error: error.message || "Could not reorder segments." };
  }

  revalidateWordHubPaths();
  return {};
}

export async function deleteWordSegmentAction(
  segmentId: string
): Promise<{ error?: string }> {
  await requireActiveAdmin();
  const supabase = await createSupabaseServerClient();

  const { data: existing, error: fetchError } = await supabase
    .from("word_segments")
    .select("id, name, is_system")
    .eq("id", segmentId)
    .maybeSingle();

  if (fetchError || !existing) {
    return { error: "Segment record not found." };
  }
  if (existing.is_system) {
    return { error: "Core system segments cannot be deleted." };
  }

  const { error } = await supabase
    .from("word_segments")
    .delete()
    .eq("id", segmentId);

  if (error) {
    if (error.code === "23503") {
      return {
        error: `Cannot delete "${existing.name}" while posts are still assigned to it. Reassign or delete those entries first.`,
      };
    }
    return { error: error.message || "Could not delete segment." };
  }

  revalidateWordHubPaths();
  return {};
}
