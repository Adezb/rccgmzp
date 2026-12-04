"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireActiveAdmin } from "@/lib/auth/admin";
import { extractStorageObjectPath } from "@/lib/media/storage";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { sermonFormSchema, slugifyText } from "@/lib/validators/sermon";

export interface SermonActionState {
  error?: string;
  fieldErrors?: Record<string, string[]>;
}

function parseFormPayload(formData: FormData) {
  return sermonFormSchema.safeParse({
    title: formData.get("title"),
    slug: formData.get("slug"),
    preacher: formData.get("preacher"),
    scripture_reference: formData.get("scripture_reference"),
    sermon_date: formData.get("sermon_date"),
    devotional_text: formData.get("devotional_text"),
    youtube_url: formData.get("youtube_url"),
    cover_image_url: formData.get("cover_image_url"),
    audio_mp3_url: formData.get("audio_mp3_url"),
    is_published: formData.get("is_published") === "on",
  });
}

async function cleanupReplacedAssets(
  oldCoverUrl: string | null,
  newCoverUrl: string | null,
  oldAudioUrl: string | null,
  newAudioUrl: string | null
) {
  const supabase = await createSupabaseServerClient();
  if (oldCoverUrl && oldCoverUrl !== newCoverUrl) {
    const coverPath = extractStorageObjectPath(oldCoverUrl, "sermon-covers");
    if (coverPath) {
      await supabase.storage.from("sermon-covers").remove([coverPath]);
    }
  }
  if (oldAudioUrl && oldAudioUrl !== newAudioUrl) {
    const audioPath = extractStorageObjectPath(oldAudioUrl, "sermon-audio");
    if (audioPath) {
      await supabase.storage.from("sermon-audio").remove([audioPath]);
    }
  }
}

export async function createSermonAction(
  _prevState: SermonActionState,
  formData: FormData
): Promise<SermonActionState> {
  const admin = await requireActiveAdmin();
  const parsed = parseFormPayload(formData);

  if (!parsed.success) {
    return {
      error: "Please fix the highlighted sermon fields before saving.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const baseSlug = parsed.data.slug || slugifyText(parsed.data.title) || "sermon";
  const isManualSlug = Boolean(parsed.data.slug);
  const supabase = await createSupabaseServerClient();

  let targetSlug = baseSlug;
  let attempt = 0;

  while (attempt < 3) {
    const { error } = await supabase.from("sermons").insert({
      slug: targetSlug,
      title: parsed.data.title,
      preacher: parsed.data.preacher,
      scripture_reference: parsed.data.scripture_reference,
      sermon_date: parsed.data.sermon_date,
      devotional_text: parsed.data.devotional_text,
      youtube_url: parsed.data.youtube_url,
      cover_image_url: parsed.data.cover_image_url,
      audio_mp3_url: parsed.data.audio_mp3_url,
      is_published: parsed.data.is_published,
      created_by: admin.id,
    });

    if (!error) {
      revalidatePath("/");
      revalidatePath("/sermons");
      revalidatePath(`/sermons/${targetSlug}`);
      revalidatePath("/admin");
      revalidatePath("/admin/sermons");
      redirect("/admin/sermons");
    }

    if (error.code === "23505") {
      if (isManualSlug) {
        return {
          error: "A sermon with this URL slug already exists.",
          fieldErrors: { slug: ["Choose a unique URL slug."] },
        };
      }
      attempt += 1;
      targetSlug = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;
      continue;
    }

    return { error: error.message || "Could not save sermon." };
  }

  return { error: "Could not generate a unique URL slug. Please set one manually." };
}

export async function updateSermonAction(
  sermonId: string,
  _prevState: SermonActionState,
  formData: FormData
): Promise<SermonActionState> {
  await requireActiveAdmin();
  const parsed = parseFormPayload(formData);

  if (!parsed.success) {
    return {
      error: "Please fix the highlighted sermon fields before saving.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data: existing, error: fetchError } = await supabase
    .from("sermons")
    .select("slug, cover_image_url, audio_mp3_url")
    .eq("id", sermonId)
    .maybeSingle();

  if (fetchError || !existing) {
    return { error: "Sermon record not found." };
  }

  const nextSlug =
    parsed.data.slug || slugifyText(parsed.data.title) || existing.slug;

  const { error } = await supabase
    .from("sermons")
    .update({
      slug: nextSlug,
      title: parsed.data.title,
      preacher: parsed.data.preacher,
      scripture_reference: parsed.data.scripture_reference,
      sermon_date: parsed.data.sermon_date,
      devotional_text: parsed.data.devotional_text,
      youtube_url: parsed.data.youtube_url,
      cover_image_url: parsed.data.cover_image_url,
      audio_mp3_url: parsed.data.audio_mp3_url,
      is_published: parsed.data.is_published,
    })
    .eq("id", sermonId);

  if (error) {
    if (error.code === "23505") {
      return {
        error: "Another sermon already uses this URL slug.",
        fieldErrors: { slug: ["Choose a unique URL slug."] },
      };
    }
    return { error: error.message || "Could not update sermon." };
  }

  await cleanupReplacedAssets(
    existing.cover_image_url,
    parsed.data.cover_image_url,
    existing.audio_mp3_url,
    parsed.data.audio_mp3_url
  );

  revalidatePath("/");
  revalidatePath("/sermons");
  revalidatePath(`/sermons/${existing.slug}`);
  revalidatePath(`/sermons/${nextSlug}`);
  revalidatePath("/admin");
  revalidatePath("/admin/sermons");
  redirect("/admin/sermons");
}

export async function toggleSermonPublishAction(formData: FormData): Promise<void> {
  await requireActiveAdmin();
  const id = formData.get("id");
  const nextPublished = formData.get("nextPublished") === "true";
  if (typeof id !== "string" || !id) return;

  const supabase = await createSupabaseServerClient();
  const { data: existing } = await supabase
    .from("sermons")
    .select("slug")
    .eq("id", id)
    .maybeSingle();

  await supabase
    .from("sermons")
    .update({ is_published: nextPublished })
    .eq("id", id);

  revalidatePath("/");
  revalidatePath("/sermons");
  if (existing?.slug) {
    revalidatePath(`/sermons/${existing.slug}`);
  }
  revalidatePath("/admin");
  revalidatePath("/admin/sermons");
}

export async function deleteSermonAction(formData: FormData): Promise<void> {
  await requireActiveAdmin();
  const id = formData.get("id");
  if (typeof id !== "string" || !id) return;

  const supabase = await createSupabaseServerClient();
  const { data: existing } = await supabase
    .from("sermons")
    .select("slug, cover_image_url, audio_mp3_url")
    .eq("id", id)
    .maybeSingle();

  const { error } = await supabase.from("sermons").delete().eq("id", id);
  if (error) return;

  if (existing) {
    await cleanupReplacedAssets(
      existing.cover_image_url,
      null,
      existing.audio_mp3_url,
      null
    );
    revalidatePath(`/sermons/${existing.slug}`);
  }

  revalidatePath("/");
  revalidatePath("/sermons");
  revalidatePath("/admin");
  revalidatePath("/admin/sermons");
}
