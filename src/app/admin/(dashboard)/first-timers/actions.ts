"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireActiveAdmin } from "@/lib/auth/admin";
import { sendFirstTimerWelcomeEmail } from "@/lib/email/resend";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  firstTimerNotesSchema,
  firstTimerStatusSchema,
  paperCardFirstTimerSchema,
  type FirstTimerFollowUpStatus,
} from "@/lib/validators/first-timer";

const uuidSchema = z.string().uuid("Invalid first-timer identifier.");

export async function updateFirstTimerStatusAction(
  id: string,
  status: FirstTimerFollowUpStatus
): Promise<{ ok: boolean; error?: string }> {
  const admin = await requireActiveAdmin();

  const parsedId = uuidSchema.safeParse(id);
  const parsedStatus = firstTimerStatusSchema.safeParse(status);

  if (!parsedId.success || !parsedStatus.success) {
    return { ok: false, error: "Invalid follow-up status update payload." };
  }

  const supabase = await createSupabaseServerClient();
  // DB trigger `trg_first_timers_contacted_at` atomically applies
  // `COALESCE(OLD.contacted_at, NEW.contacted_at, now())` when moving out of 'new'.
  const { data: updatedRows, error } = await supabase
    .from("first_timers")
    .update({
      follow_up_status: parsedStatus.data,
      handled_by: admin.id,
    })
    .eq("id", parsedId.data)
    .select("id");

  if (error) {
    return { ok: false, error: error.message };
  }
  if (!updatedRows || updatedRows.length === 0) {
    return {
      ok: false,
      error: "First-timer record could not be updated or no longer exists.",
    };
  }

  revalidatePath("/admin/first-timers");
  revalidatePath("/admin");

  return { ok: true };
}

export async function saveFirstTimerNotesAction(
  id: string,
  notes: string
): Promise<{ ok: boolean; error?: string }> {
  const admin = await requireActiveAdmin();

  const parsedId = uuidSchema.safeParse(id);
  const parsedNotes = firstTimerNotesSchema.safeParse(notes);

  if (!parsedId.success || !parsedNotes.success) {
    return {
      ok: false,
      error:
        parsedNotes.success
          ? "Invalid first-timer identifier."
          : parsedNotes.error.errors[0]?.message ?? "Invalid follow-up notes.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { data: updatedRows, error } = await supabase
    .from("first_timers")
    .update({
      follow_up_notes: parsedNotes.data,
      handled_by: admin.id,
    })
    .eq("id", parsedId.data)
    .select("id");

  if (error) {
    return { ok: false, error: error.message };
  }
  if (!updatedRows || updatedRows.length === 0) {
    return {
      ok: false,
      error: "First-timer record could not be updated or no longer exists.",
    };
  }

  revalidatePath("/admin/first-timers");
  revalidatePath("/admin");

  return { ok: true };
}

export async function deleteFirstTimerAction(
  id: string
): Promise<{ ok: boolean; error?: string; notFound?: boolean }> {
  await requireActiveAdmin();

  const parsedId = uuidSchema.safeParse(id);
  if (!parsedId.success) {
    return { ok: false, error: "Invalid first-timer identifier." };
  }

  const supabase = await createSupabaseServerClient();
  const { data: deletedRows, error } = await supabase
    .from("first_timers")
    .delete()
    .eq("id", parsedId.data)
    .select("id");

  if (error) {
    return { ok: false, error: error.message };
  }
  if (!deletedRows || deletedRows.length === 0) {
    return {
      ok: false,
      notFound: true,
      error: "First-timer record could not be deleted or no longer exists.",
    };
  }

  revalidatePath("/admin/first-timers");
  revalidatePath("/admin");

  return { ok: true };
}

export interface PaperCardCreateInput {
  visit_type: string;
  visit_date: string;
  title: string;
  full_name: string;
  phone: string;
  email: string;
  birth_month: string;
  birth_day: string;
  age_group: string;
  marital_status: string;
  occupation: string;
  home_address: string;
  nearest_bus_stop: string;
  time_available_at_home: string;
  needs_counseling: boolean;
  is_born_again: string;
  born_again_when: string;
  born_again_where: string;
  follow_up_notes: string;
  send_welcome_email: boolean;
}

export async function createPaperCardFirstTimerAction(
  input: PaperCardCreateInput
): Promise<{
  ok: boolean;
  error?: string;
  fieldErrors?: Partial<Record<string, string[]>>;
  emailSent?: boolean;
}> {
  const admin = await requireActiveAdmin();

  const parsed = paperCardFirstTimerSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: "Please review the highlighted fields on the paper card.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("first_timers").insert({
    visit_type: parsed.data.visit_type,
    visit_date: parsed.data.visit_date,
    title: parsed.data.title,
    full_name: parsed.data.full_name,
    phone: parsed.data.phone,
    email: parsed.data.email,
    birth_month: parsed.data.birth_month,
    birth_day: parsed.data.birth_day,
    age_group: parsed.data.age_group,
    marital_status: parsed.data.marital_status,
    occupation: parsed.data.occupation,
    home_address: parsed.data.home_address,
    nearest_bus_stop: parsed.data.nearest_bus_stop,
    time_available_at_home: parsed.data.time_available_at_home,
    needs_counseling: parsed.data.needs_counseling,
    is_born_again: parsed.data.is_born_again,
    born_again_when: parsed.data.born_again_when,
    born_again_where: parsed.data.born_again_where,
    follow_up_notes: parsed.data.follow_up_notes,
    entry_source: "paper_card",
    follow_up_status: "new",
    handled_by: admin.id,
  });

  if (error) {
    return { ok: false, error: error.message };
  }

  let emailSent = false;
  if (parsed.data.send_welcome_email && parsed.data.email) {
    const emailResult = await sendFirstTimerWelcomeEmail({
      email: parsed.data.email,
      title: parsed.data.title,
      full_name: parsed.data.full_name,
      visit_type: parsed.data.visit_type,
      needs_counseling: parsed.data.needs_counseling,
    });
    emailSent = emailResult.sent;
  }

  revalidatePath("/admin/first-timers");
  revalidatePath("/admin");

  return { ok: true, emailSent };
}
