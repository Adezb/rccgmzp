"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireActiveAdmin } from "@/lib/auth/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const uuidSchema = z.string().uuid("Invalid testimony identifier.");
const statusSchema = z.enum(["pending", "approved", "archived"]);
const markReadIdsSchema = z
  .array(uuidSchema)
  .min(1, "Select at least one service-consented testimony.");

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

export async function deleteTestimonyAction(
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
