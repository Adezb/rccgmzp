"use server";

import { sendPrayerNotificationEmail } from "@/lib/email/resend";
import { enforcePublicRateLimit } from "@/lib/security/rate-limit";
import { isHoneypotTriggered } from "@/lib/security/rate-limit-helpers";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { prayerRequestFormSchema } from "@/lib/validators/pastoral";

export type PrayerSubmissionStatus = "idle" | "success" | "error";

export interface PrayerFormDraftValues {
  is_anonymous: boolean;
  requester_name: string;
  requester_email: string;
  requester_phone: string;
  request_body: string;
}

export interface PrayerActionState {
  status: PrayerSubmissionStatus;
  submissionCount?: number;
  message?: string;
  fieldErrors?: Partial<Record<string, string[]>>;
  values?: PrayerFormDraftValues;
}

export async function submitPrayerRequestAction(
  prevState: PrayerActionState,
  formData: FormData
): Promise<PrayerActionState> {
  const nextCount = (prevState.submissionCount ?? 0) + 1;

  // Silent neutral acceptance when AT-hidden honeypot is filled so bots do not adapt.
  if (isHoneypotTriggered(formData.get("website_hp"))) {
    return {
      status: "success",
      submissionCount: nextCount,
      message:
        "Your prayer request has been received confidentially by our Parish Pastorate and Prayer Team.",
    };
  }

  const rawValues: PrayerFormDraftValues = {
    is_anonymous: formData.get("is_anonymous") === "on",
    requester_name: String(formData.get("requester_name") ?? ""),
    requester_email: String(formData.get("requester_email") ?? ""),
    requester_phone: String(formData.get("requester_phone") ?? ""),
    request_body: String(formData.get("request_body") ?? ""),
  };

  const parsed = prayerRequestFormSchema.safeParse(rawValues);
  if (!parsed.success) {
    return {
      status: "error",
      submissionCount: nextCount,
      message: "Please review the highlighted fields before submitting.",
      fieldErrors: parsed.error.flatten().fieldErrors,
      values: rawValues,
    };
  }

  const rateLimit = await enforcePublicRateLimit("prayer", 5, 900);
  if (!rateLimit.allowed) {
    return {
      status: "error",
      submissionCount: nextCount,
      message:
        "Too many prayer requests were sent from this network recently. Please wait a few minutes and try again.",
      values: rawValues,
    };
  }

  const supabase = createSupabasePublicClient();
  if (!supabase) {
    return {
      status: "error",
      submissionCount: nextCount,
      message:
        "Prayer submissions are temporarily unavailable until parish backend configuration is completed.",
      values: rawValues,
    };
  }

  // ADR-0002: `anon` holds INSERT-only privileges on `prayer_requests`; never chain `.select()`.
  const { error } = await supabase.from("prayer_requests").insert({
    requester_name: parsed.data.requester_name,
    requester_email: parsed.data.requester_email,
    requester_phone: parsed.data.requester_phone,
    is_anonymous: parsed.data.is_anonymous,
    request_body: parsed.data.request_body,
    is_confidential: true,
    status: "new",
  });

  if (error) {
    console.error("[prayer-request] anon insert failed:", error.message);
    return {
      status: "error",
      submissionCount: nextCount,
      message:
        "We could not submit your prayer request right now. Please try again shortly.",
      values: rawValues,
    };
  }

  // Graceful non-blocking notification dispatch: DB insert stays durable even if email fails.
  try {
    await sendPrayerNotificationEmail({
      requester_name: parsed.data.requester_name,
      requester_email: parsed.data.requester_email,
      requester_phone: parsed.data.requester_phone,
      is_anonymous: parsed.data.is_anonymous,
      request_body: parsed.data.request_body,
    });
  } catch (emailErr) {
    console.error(
      "[prayer-request] Notification email dispatch threw unexpectedly:",
      emailErr instanceof Error ? emailErr.message : emailErr
    );
  }

  return {
    status: "success",
    submissionCount: nextCount,
    message:
      "The Lord hears and answers. Your prayer request has been received in strict confidence by our Parish Pastorate and Prayer Team.",
  };
}
