"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireActiveAdmin } from "@/lib/auth/admin";
import { extractStorageObjectPath } from "@/lib/media/storage";
import {
  dispatchAndLogPushNotification,
  getOneSignalServerStatus,
} from "@/lib/push/onesignal";
import { composeEventPushDraft } from "@/lib/push/topics";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { eventFormSchema } from "@/lib/validators/event";
import { slugifyText } from "@/lib/validators/sermon";

export interface EventActionState {
  error?: string;
  fieldErrors?: Record<string, string[]>;
}

function parseEventFormData(formData: FormData) {
  return eventFormSchema.safeParse({
    title: formData.get("title"),
    slug: formData.get("slug"),
    theme: formData.get("theme"),
    description: formData.get("description"),
    start_at: formData.get("start_at"),
    end_at: formData.get("end_at"),
    location: formData.get("location"),
    flyer_image_url: formData.get("flyer_image_url"),
    is_featured: formData.get("is_featured") === "on",
    is_published: formData.get("is_published") === "on",
  });
}

async function cleanupOldEventFlyer(
  oldFlyerUrl: string | null,
  newFlyerUrl: string | null
) {
  if (!oldFlyerUrl || oldFlyerUrl === newFlyerUrl) return;
  const path = extractStorageObjectPath(oldFlyerUrl, "event-flyers");
  if (!path) return;
  const supabase = await createSupabaseServerClient();
  await supabase.storage.from("event-flyers").remove([path]);
}

async function maybeNotifyEventSubscribers(params: {
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>;
  adminId: string;
  eventId: string;
  title: string;
  theme: string | null;
  startAt: string;
  location: string;
}): Promise<"sent" | "zero" | "failed" | "unconfigured"> {
  const status = getOneSignalServerStatus();
  if (!status.configured) {
    return "unconfigured";
  }

  try {
    const draft = composeEventPushDraft({
      title: params.title,
      theme: params.theme,
      startAtIso: params.startAt,
      location: params.location,
    });

    const result = await dispatchAndLogPushNotification(
      params.supabase,
      params.adminId,
      {
        topic: draft.topic,
        title: draft.title,
        body: draft.body,
        targetPath: draft.targetPath,
        sourceType: "event",
        sourceId: params.eventId,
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

export async function createEventAction(
  _prevState: EventActionState,
  formData: FormData
): Promise<EventActionState> {
  const admin = await requireActiveAdmin();
  const parsed = parseEventFormData(formData);

  if (!parsed.success) {
    return {
      error: "Please fix the highlighted event fields before saving.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const baseSlug = parsed.data.slug || slugifyText(parsed.data.title) || "event";
  const isManualSlug = Boolean(parsed.data.slug);
  const supabase = await createSupabaseServerClient();

  const notifySubscribers = formData.get("notify_subscribers") === "on";

  let targetSlug = baseSlug;
  let attempt = 0;

  while (attempt < 3) {
    const { data: created, error } = await supabase
      .from("events")
      .insert({
        slug: targetSlug,
        title: parsed.data.title,
        theme: parsed.data.theme,
        description: parsed.data.description,
        start_at: parsed.data.start_at,
        end_at: parsed.data.end_at,
        location: parsed.data.location,
        flyer_image_url: parsed.data.flyer_image_url,
        is_featured: parsed.data.is_featured,
        is_published: parsed.data.is_published,
        created_by: admin.id,
      })
      .select("id")
      .single();

    if (!error && created) {
      let pushStatus: string | null = null;
      if (notifySubscribers && parsed.data.is_published) {
        pushStatus = await maybeNotifyEventSubscribers({
          supabase,
          adminId: admin.id,
          eventId: created.id,
          title: parsed.data.title,
          theme: parsed.data.theme,
          startAt: parsed.data.start_at,
          location: parsed.data.location,
        });
      }

      revalidatePath("/events");
      revalidatePath("/admin");
      revalidatePath("/admin/events");
      redirect(
        pushStatus ? `/admin/events?push=${pushStatus}` : "/admin/events"
      );
    }

    if (error?.code === "23505") {
      if (isManualSlug) {
        return {
          error: "An event with this URL slug already exists.",
          fieldErrors: { slug: ["Choose a unique URL slug."] },
        };
      }
      attempt += 1;
      targetSlug = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;
      continue;
    }

    return { error: error?.message || "Could not create event." };
  }

  return { error: "Could not generate a unique URL slug. Please enter one manually." };
}

export async function updateEventAction(
  eventId: string,
  _prevState: EventActionState,
  formData: FormData
): Promise<EventActionState> {
  const admin = await requireActiveAdmin();
  const parsed = parseEventFormData(formData);

  if (!parsed.success) {
    return {
      error: "Please fix the highlighted event fields before saving.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data: existing, error: fetchError } = await supabase
    .from("events")
    .select("slug, flyer_image_url")
    .eq("id", eventId)
    .maybeSingle();

  if (fetchError || !existing) {
    return { error: "Event record not found." };
  }

  const nextSlug =
    parsed.data.slug || slugifyText(parsed.data.title) || existing.slug;

  const { error } = await supabase
    .from("events")
    .update({
      slug: nextSlug,
      title: parsed.data.title,
      theme: parsed.data.theme,
      description: parsed.data.description,
      start_at: parsed.data.start_at,
      end_at: parsed.data.end_at,
      location: parsed.data.location,
      flyer_image_url: parsed.data.flyer_image_url,
      is_featured: parsed.data.is_featured,
      is_published: parsed.data.is_published,
    })
    .eq("id", eventId);

  if (error) {
    if (error.code === "23505") {
      return {
        error: "Another event already uses this URL slug.",
        fieldErrors: { slug: ["Choose a unique URL slug."] },
      };
    }
    return { error: error.message || "Could not update event." };
  }

  await cleanupOldEventFlyer(
    existing.flyer_image_url,
    parsed.data.flyer_image_url
  );

  const notifySubscribers = formData.get("notify_subscribers") === "on";
  let pushStatus: string | null = null;
  if (notifySubscribers && parsed.data.is_published) {
    pushStatus = await maybeNotifyEventSubscribers({
      supabase,
      adminId: admin.id,
      eventId,
      title: parsed.data.title,
      theme: parsed.data.theme,
      startAt: parsed.data.start_at,
      location: parsed.data.location,
    });
  }

  revalidatePath("/events");
  revalidatePath("/admin");
  revalidatePath("/admin/events");
  redirect(pushStatus ? `/admin/events?push=${pushStatus}` : "/admin/events");
}

export async function toggleEventPublishAction(formData: FormData): Promise<void> {
  await requireActiveAdmin();
  const id = formData.get("id");
  const nextPublished = formData.get("nextPublished") === "true";
  if (typeof id !== "string" || !id) return;

  const supabase = await createSupabaseServerClient();
  await supabase
    .from("events")
    .update({ is_published: nextPublished })
    .eq("id", id);

  revalidatePath("/events");
  revalidatePath("/admin");
  revalidatePath("/admin/events");
}

export async function deleteEventAction(formData: FormData): Promise<void> {
  await requireActiveAdmin();
  const id = formData.get("id");
  if (typeof id !== "string" || !id) return;

  const supabase = await createSupabaseServerClient();
  const { data: existing } = await supabase
    .from("events")
    .select("flyer_image_url")
    .eq("id", id)
    .maybeSingle();

  const { error } = await supabase.from("events").delete().eq("id", id);
  if (error) return;

  if (existing?.flyer_image_url) {
    await cleanupOldEventFlyer(existing.flyer_image_url, null);
  }

  revalidatePath("/events");
  revalidatePath("/admin");
  revalidatePath("/admin/events");
}
