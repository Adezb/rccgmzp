"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { requireActiveAdmin } from "@/lib/auth/admin";
import { HYMNS_CACHE_TAG } from "@/lib/hymns/queries";
import { parseChorusText, parseStanzasText } from "@/lib/hymns/text";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { singleHymnSchema } from "@/lib/validators/hymn";
import type { Json } from "@/types/database";

export interface HymnActionState {
  error?: string;
  fieldErrors?: Record<string, string[]>;
}

function parseHymnFormData(formData: FormData) {
  const stanzasEn = parseStanzasText(String(formData.get("stanzas_en_text") ?? ""));
  const chorusEn = parseChorusText(String(formData.get("chorus_en_text") ?? ""));
  const stanzasYo = parseStanzasText(String(formData.get("stanzas_yo_text") ?? ""));
  const chorusYo = parseChorusText(String(formData.get("chorus_yo_text") ?? ""));

  return singleHymnSchema.safeParse({
    hymn_number: formData.get("hymn_number"),
    category: formData.get("category"),
    author: formData.get("author"),
    tune: formData.get("tune"),
    title_en: formData.get("title_en"),
    stanzas_en: stanzasEn,
    chorus_en: chorusEn,
    title_yo: formData.get("title_yo"),
    stanzas_yo: stanzasYo.length > 0 ? stanzasYo : null,
    chorus_yo: chorusYo,
    is_published: formData.get("is_published") === "on",
  });
}

function revalidateHymnPaths(hymnNumber?: number) {
  revalidateTag(HYMNS_CACHE_TAG);
  revalidatePath("/api/hymns/version");
  revalidatePath("/api/hymns/catalog");
  revalidatePath("/hymns");
  if (hymnNumber !== undefined) {
    revalidatePath(`/hymns/${hymnNumber}`);
  }
  revalidatePath("/admin");
  revalidatePath("/admin/hymns");
  revalidatePath("/admin/presenter");
}

export async function createHymnAction(
  _prevState: HymnActionState,
  formData: FormData
): Promise<HymnActionState> {
  const admin = await requireActiveAdmin();
  const parsed = parseHymnFormData(formData);

  if (!parsed.success) {
    return {
      error: "Please fix the highlighted hymn fields before saving.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("hymns").insert({
    hymn_number: parsed.data.hymn_number,
    category: parsed.data.category,
    author: parsed.data.author,
    tune: parsed.data.tune,
    title_en: parsed.data.title_en,
    stanzas_en: parsed.data.stanzas_en as unknown as Json,
    chorus_en: parsed.data.chorus_en as unknown as Json | null,
    title_yo: parsed.data.title_yo,
    stanzas_yo: parsed.data.stanzas_yo as unknown as Json | null,
    chorus_yo: parsed.data.chorus_yo as unknown as Json | null,
    is_published: parsed.data.is_published,
    created_by: admin.id,
  });

  if (error) {
    if (error.code === "23505") {
      return {
        error: `Hymn #${parsed.data.hymn_number} already exists.`,
        fieldErrors: {
          hymn_number: ["This hymn number is already in use."],
        },
      };
    }
    return { error: error.message || "Could not save hymn." };
  }

  revalidateHymnPaths(parsed.data.hymn_number);
  redirect("/admin/hymns");
}

export async function updateHymnAction(
  hymnId: string,
  _prevState: HymnActionState,
  formData: FormData
): Promise<HymnActionState> {
  await requireActiveAdmin();
  const parsed = parseHymnFormData(formData);

  if (!parsed.success) {
    return {
      error: "Please fix the highlighted hymn fields before saving.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data: existing, error: fetchError } = await supabase
    .from("hymns")
    .select("hymn_number")
    .eq("id", hymnId)
    .maybeSingle();

  if (fetchError || !existing) {
    return { error: "Hymn record not found." };
  }

  const { error } = await supabase
    .from("hymns")
    .update({
      hymn_number: parsed.data.hymn_number,
      category: parsed.data.category,
      author: parsed.data.author,
      tune: parsed.data.tune,
      title_en: parsed.data.title_en,
      stanzas_en: parsed.data.stanzas_en as unknown as Json,
      chorus_en: parsed.data.chorus_en as unknown as Json | null,
      title_yo: parsed.data.title_yo,
      stanzas_yo: parsed.data.stanzas_yo as unknown as Json | null,
      chorus_yo: parsed.data.chorus_yo as unknown as Json | null,
      is_published: parsed.data.is_published,
    })
    .eq("id", hymnId);

  if (error) {
    if (error.code === "23505") {
      return {
        error: `Another record already uses Hymn #${parsed.data.hymn_number}.`,
        fieldErrors: {
          hymn_number: ["Choose a unique hymn number."],
        },
      };
    }
    return { error: error.message || "Could not update hymn." };
  }

  revalidateHymnPaths(existing.hymn_number);
  if (existing.hymn_number !== parsed.data.hymn_number) {
    revalidateHymnPaths(parsed.data.hymn_number);
  }
  redirect("/admin/hymns");
}

export async function toggleHymnPublishAction(formData: FormData): Promise<void> {
  await requireActiveAdmin();
  const id = formData.get("id");
  const nextPublished = formData.get("nextPublished") === "true";
  if (typeof id !== "string" || !id) return;

  const supabase = await createSupabaseServerClient();
  const { data: existing } = await supabase
    .from("hymns")
    .select("hymn_number")
    .eq("id", id)
    .maybeSingle();

  await supabase
    .from("hymns")
    .update({ is_published: nextPublished })
    .eq("id", id);

  revalidateHymnPaths(existing?.hymn_number);
}

export async function deleteHymnAction(formData: FormData): Promise<void> {
  await requireActiveAdmin();
  const id = formData.get("id");
  if (typeof id !== "string" || !id) return;

  const supabase = await createSupabaseServerClient();
  const { data: existing } = await supabase
    .from("hymns")
    .select("hymn_number")
    .eq("id", id)
    .maybeSingle();

  const { error } = await supabase.from("hymns").delete().eq("id", id);
  if (error) return;

  revalidateHymnPaths(existing?.hymn_number);
}
