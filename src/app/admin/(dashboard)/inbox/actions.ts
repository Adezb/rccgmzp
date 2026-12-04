"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireActiveAdmin } from "@/lib/auth/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  CONTACT_MESSAGE_STATUSES,
  PRAYER_REQUEST_STATUSES,
  type ContactMessageStatus,
  type PrayerRequestStatus,
} from "@/lib/validators/pastoral";

const uuidSchema = z.string().uuid("Invalid item identifier.");
const prayerStatusSchema = z.enum(PRAYER_REQUEST_STATUSES);
const contactStatusSchema = z.enum(CONTACT_MESSAGE_STATUSES);

export async function updatePrayerRequestStatusAction(
  id: string,
  status: PrayerRequestStatus
): Promise<{ ok: boolean; error?: string }> {
  await requireActiveAdmin();

  const parsedId = uuidSchema.safeParse(id);
  const parsedStatus = prayerStatusSchema.safeParse(status);

  if (!parsedId.success || !parsedStatus.success) {
    return { ok: false, error: "Invalid prayer request update payload." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("prayer_requests")
    .update({ status: parsedStatus.data })
    .eq("id", parsedId.data);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/admin/inbox");
  revalidatePath("/admin");

  return { ok: true };
}

export async function deletePrayerRequestAction(
  id: string
): Promise<{ ok: boolean; error?: string }> {
  await requireActiveAdmin();

  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) {
    return { ok: false, error: "Invalid prayer request identifier." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("prayer_requests")
    .delete()
    .eq("id", parsedId.data);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/admin/inbox");
  revalidatePath("/admin");

  return { ok: true };
}

export async function updateContactMessageStatusAction(
  id: string,
  status: ContactMessageStatus
): Promise<{ ok: boolean; error?: string }> {
  await requireActiveAdmin();

  const parsedId = uuidSchema.safeParse(id);
  const parsedStatus = contactStatusSchema.safeParse(status);

  if (!parsedId.success || !parsedStatus.success) {
    return { ok: false, error: "Invalid contact message update payload." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("contact_messages")
    .update({ status: parsedStatus.data })
    .eq("id", parsedId.data);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/admin/inbox");
  revalidatePath("/admin");

  return { ok: true };
}

export async function deleteContactMessageAction(
  id: string
): Promise<{ ok: boolean; error?: string }> {
  await requireActiveAdmin();

  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) {
    return { ok: false, error: "Invalid contact message identifier." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("contact_messages")
    .delete()
    .eq("id", parsedId.data);

  if (error) {
    return { ok: false, error: error.message };
  }

  revalidatePath("/admin/inbox");
  revalidatePath("/admin");

  return { ok: true };
}
