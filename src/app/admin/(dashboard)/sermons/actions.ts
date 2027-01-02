"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireActiveAdmin } from "@/lib/auth/admin";
import { extractStorageObjectPath } from "@/lib/media/storage";
import {
  dispatchAndLogPushNotification,
  getOneSignalServerStatus,
} from "@/lib/push/onesignal";
import { composeSermonPushDraft } from "@/lib/push/topics";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { sermonFormSchema, slugifyText } from "@/lib/validators/sermon";
import type { Json } from "@/types/database";

export interface SermonActionState {
  error?: string;
  fieldErrors?: Record<string, string[]>;
}

function parseFormPayload(formData: FormData) {
  return sermonFormSchema.safeParse({
    segment_id: formData.get("segment_id"),
    title: formData.get("title"),
    slug: formData.get("slug"),
    preacher: formData.get("preacher"),
    scripture_reference: formData.get("scripture_reference"),
    memory_verse: formData.get("memory_verse"),
    attribution: formData.get("attribution"),
    linked_hymn_number: formData.get("linked_hymn_number"),
    sermon_date: formData.get("sermon_date"),
    // Never persist client-supplied plain text unchanged; always derive from validated content_json.
    devotional_text: "",
    content_json: formData.get("content_json"),
    youtube_url: formData.get("youtube_url"),
    cover_image_url: formData.get("cover_image_url"),
    audio_mp3_url: formData.get("audio_mp3_url"),
    is_published: formData.get("is_published") === "on",
  });
}

async function resolveDefaultSegmentId(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>
): Promise<string | null> {
  const { data } = await supabase
    .from("word_segments")
    .select("id")
    .eq("slug", "sermons")
    .maybeSingle();
  return data?.id ?? null;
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

async function resolveSegmentSlugBounded(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  segmentId: string
): Promise<{ slug: string | null; errorMessage?: string }> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const res = await Promise.race([
      Promise.resolve(
        supabase
          .from("word_segments")
          .select("slug")
          .eq("id", segmentId)
          .maybeSingle()
      ),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error("Timed out resolving word segment slug."));
        }, 2000);
      }),
    ]);

    if (res.error || !res.data?.slug) {
      return {
        slug: null,
        errorMessage: res.error?.message ?? "Segment not found.",
      };
    }

    return { slug: res.data.slug };
  } catch (err) {
    return {
      slug: null,
      errorMessage:
        err instanceof Error ? err.message : "Segment lookup failed.",
    };
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

async function maybeNotifySermonSubscribers(params: {
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>;
  adminId: string;
  sermonId: string;
  segmentId: string;
  slug: string;
  title: string;
  preacher: string;
  scriptureReference: string | null;
  memoryVerse: string | null;
  devotionalText: string;
}): Promise<"sent" | "zero" | "failed" | "unconfigured"> {
  const status = getOneSignalServerStatus();
  if (!status.configured) {
    return "unconfigured";
  }

  try {
    const segmentResolution = await resolveSegmentSlugBounded(
      params.supabase,
      params.segmentId
    );
    if (!segmentResolution.slug) {
      console.error(
        "[push] Skipping sermon push: could not resolve segment slug",
        {
          segmentId: params.segmentId,
          error: segmentResolution.errorMessage,
        }
      );
      return "failed";
    }

    const draft = composeSermonPushDraft({
      segmentSlug: segmentResolution.slug,
      title: params.title,
      preacher: params.preacher,
      scriptureReference: params.scriptureReference,
      memoryVerse: params.memoryVerse,
      devotionalText: params.devotionalText,
      slug: params.slug,
    });

    const result = await dispatchAndLogPushNotification(
      params.supabase,
      params.adminId,
      {
        topic: draft.topic,
        title: draft.title,
        body: draft.body,
        targetPath: draft.targetPath,
        sourceType: "sermon",
        sourceId: params.sermonId,
      }
    );

    revalidatePath("/admin/notifications");
    if (result.skipped) return "unconfigured";
    if (!result.ok) return "failed";
    if (result.recipients === 0) return "zero";
    return "sent";
  } catch {
    return "failed";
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
      error: "Please fix the highlighted fields before saving.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  if (!parsed.data.content_json) {
    return {
      error: "Please fix the highlighted fields before saving.",
      fieldErrors: {
        content_json: [
          "Devotional / sermon notes must be at least 20 characters.",
        ],
        devotional_text: [
          "Devotional / sermon notes must be at least 20 characters.",
        ],
      },
    };
  }

  const supabase = await createSupabaseServerClient();
  const segmentId =
    parsed.data.segment_id ?? (await resolveDefaultSegmentId(supabase));

  if (!segmentId) {
    return {
      error: "Selected content segment could not be resolved.",
      fieldErrors: { segment_id: ["Please select a valid segment."] },
    };
  }

  const baseSlug = parsed.data.slug || slugifyText(parsed.data.title) || "sermon";
  const isManualSlug = Boolean(parsed.data.slug);

  const notifySubscribers = formData.get("notify_subscribers") === "on";

  let targetSlug = baseSlug;
  let attempt = 0;

  while (attempt < 3) {
    const { data: created, error } = await supabase
      .from("sermons")
      .insert({
        segment_id: segmentId,
        slug: targetSlug,
        title: parsed.data.title,
        preacher: parsed.data.preacher,
        scripture_reference: parsed.data.scripture_reference,
        memory_verse: parsed.data.memory_verse,
        attribution: parsed.data.attribution,
        linked_hymn_number: parsed.data.linked_hymn_number,
        sermon_date: parsed.data.sermon_date,
        devotional_text: parsed.data.devotional_text,
        content_json: parsed.data.content_json as unknown as Json,
        youtube_url: parsed.data.youtube_url,
        cover_image_url: parsed.data.cover_image_url,
        audio_mp3_url: parsed.data.audio_mp3_url,
        is_published: parsed.data.is_published,
        created_by: admin.id,
      })
      .select("id")
      .single();

    if (!error && created) {
      let pushStatus: string | null = null;
      if (notifySubscribers && parsed.data.is_published) {
        pushStatus = await maybeNotifySermonSubscribers({
          supabase,
          adminId: admin.id,
          sermonId: created.id,
          segmentId,
          slug: targetSlug,
          title: parsed.data.title,
          preacher: parsed.data.preacher,
          scriptureReference: parsed.data.scripture_reference,
          memoryVerse: parsed.data.memory_verse,
          devotionalText: parsed.data.devotional_text,
        });
      }

      revalidatePath("/");
      revalidatePath("/sermons");
      revalidatePath(`/sermons/${targetSlug}`);
      revalidatePath("/admin");
      revalidatePath("/admin/sermons");
      revalidatePath("/admin/sermons/segments");
      redirect(
        pushStatus ? `/admin/sermons?push=${pushStatus}` : "/admin/sermons"
      );
    }

    if (error?.code === "23505") {
      if (isManualSlug) {
        return {
          error: "An entry with this URL slug already exists.",
          fieldErrors: { slug: ["Choose a unique URL slug."] },
        };
      }
      attempt += 1;
      targetSlug = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;
      continue;
    }

    if (
      error?.code === "23503" &&
      `${error.message ?? ""} ${error.details ?? ""}`.includes("linked_hymn_number")
    ) {
      return {
        error: "Selected hymn could not be found in the hymnal.",
        fieldErrors: {
          linked_hymn_number: ["Please choose an existing hymn from the hymnal."],
        },
      };
    }

    return { error: error?.message || "Could not save entry." };
  }

  return {
    error: "Could not generate a unique URL slug. Please set one manually.",
  };
}

export async function updateSermonAction(
  sermonId: string,
  _prevState: SermonActionState,
  formData: FormData
): Promise<SermonActionState> {
  const admin = await requireActiveAdmin();
  const parsed = parseFormPayload(formData);

  if (!parsed.success) {
    return {
      error: "Please fix the highlighted fields before saving.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  if (!parsed.data.content_json) {
    return {
      error: "Please fix the highlighted fields before saving.",
      fieldErrors: {
        content_json: [
          "Devotional / sermon notes must be at least 20 characters.",
        ],
        devotional_text: [
          "Devotional / sermon notes must be at least 20 characters.",
        ],
      },
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data: existing, error: fetchError } = await supabase
    .from("sermons")
    .select("slug, segment_id, cover_image_url, audio_mp3_url")
    .eq("id", sermonId)
    .maybeSingle();

  if (fetchError || !existing) {
    return { error: "Sermon or devotional record not found." };
  }

  const nextSlug =
    parsed.data.slug || slugifyText(parsed.data.title) || existing.slug;
  const nextSegmentId = parsed.data.segment_id ?? existing.segment_id;

  const { error } = await supabase
    .from("sermons")
    .update({
      segment_id: nextSegmentId,
      slug: nextSlug,
      title: parsed.data.title,
      preacher: parsed.data.preacher,
      scripture_reference: parsed.data.scripture_reference,
      memory_verse: parsed.data.memory_verse,
      attribution: parsed.data.attribution,
      linked_hymn_number: parsed.data.linked_hymn_number,
      sermon_date: parsed.data.sermon_date,
      devotional_text: parsed.data.devotional_text,
      content_json: parsed.data.content_json as unknown as Json,
      youtube_url: parsed.data.youtube_url,
      cover_image_url: parsed.data.cover_image_url,
      audio_mp3_url: parsed.data.audio_mp3_url,
      is_published: parsed.data.is_published,
    })
    .eq("id", sermonId);

  if (error) {
    if (error.code === "23505") {
      return {
        error: "Another entry already uses this URL slug.",
        fieldErrors: { slug: ["Choose a unique URL slug."] },
      };
    }
    if (
      error.code === "23503" &&
      `${error.message ?? ""} ${error.details ?? ""}`.includes("linked_hymn_number")
    ) {
      return {
        error: "Selected hymn could not be found in the hymnal.",
        fieldErrors: {
          linked_hymn_number: ["Please choose an existing hymn from the hymnal."],
        },
      };
    }
    return { error: error.message || "Could not update entry." };
  }

  await cleanupReplacedAssets(
    existing.cover_image_url,
    parsed.data.cover_image_url,
    existing.audio_mp3_url,
    parsed.data.audio_mp3_url
  );

  const notifySubscribers = formData.get("notify_subscribers") === "on";
  let pushStatus: string | null = null;
  if (notifySubscribers && parsed.data.is_published) {
    pushStatus = await maybeNotifySermonSubscribers({
      supabase,
      adminId: admin.id,
      sermonId,
      segmentId: nextSegmentId,
      slug: nextSlug,
      title: parsed.data.title,
      preacher: parsed.data.preacher,
      scriptureReference: parsed.data.scripture_reference,
      memoryVerse: parsed.data.memory_verse,
      devotionalText: parsed.data.devotional_text,
    });
  }

  revalidatePath("/");
  revalidatePath("/sermons");
  revalidatePath(`/sermons/${existing.slug}`);
  revalidatePath(`/sermons/${nextSlug}`);
  revalidatePath("/admin");
  revalidatePath("/admin/sermons");
  revalidatePath("/admin/sermons/segments");
  redirect(pushStatus ? `/admin/sermons?push=${pushStatus}` : "/admin/sermons");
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
  revalidatePath("/admin/sermons/segments");
}
