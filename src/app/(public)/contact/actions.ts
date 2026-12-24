"use server";

import { sendContactNotificationEmail } from "@/lib/email/resend";
import { enforcePublicRateLimit } from "@/lib/security/rate-limit";
import { isHoneypotTriggered } from "@/lib/security/rate-limit-helpers";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { contactMessageFormSchema } from "@/lib/validators/pastoral";

export type ContactSubmissionStatus = "idle" | "success" | "error";

export interface ContactFormDraftValues {
  sender_name: string;
  sender_email: string;
  sender_phone: string;
  subject: string;
  message_body: string;
}

export interface ContactActionState {
  status: ContactSubmissionStatus;
  submissionCount?: number;
  message?: string;
  fieldErrors?: Partial<Record<string, string[]>>;
  values?: ContactFormDraftValues;
}

export async function submitContactMessageAction(
  prevState: ContactActionState,
  formData: FormData
): Promise<ContactActionState> {
  const nextCount = (prevState.submissionCount ?? 0) + 1;

  // Silent neutral acceptance when AT-hidden honeypot is filled so bots cannot probe validation.
  if (isHoneypotTriggered(formData.get("website_hp"))) {
    return {
      status: "success",
      submissionCount: nextCount,
      message:
        "Thank you for reaching out to RCCG Mount Zion Parish. Our Parish Office has received your message.",
    };
  }

  const rawValues: ContactFormDraftValues = {
    sender_name: String(formData.get("sender_name") ?? ""),
    sender_email: String(formData.get("sender_email") ?? ""),
    sender_phone: String(formData.get("sender_phone") ?? ""),
    subject: String(formData.get("subject") ?? ""),
    message_body: String(formData.get("message_body") ?? ""),
  };

  const parsed = contactMessageFormSchema.safeParse(rawValues);
  if (!parsed.success) {
    return {
      status: "error",
      submissionCount: nextCount,
      message: "Please review the highlighted fields before sending.",
      fieldErrors: parsed.error.flatten().fieldErrors,
      values: rawValues,
    };
  }

  const rateLimit = await enforcePublicRateLimit("contact", 5, 900);
  if (!rateLimit.allowed) {
    return {
      status: "error",
      submissionCount: nextCount,
      message:
        "Too many messages were submitted from this network recently. Please wait a few minutes or email info@rccgmzp.com directly.",
      values: rawValues,
    };
  }

  const supabase = createSupabasePublicClient();
  if (!supabase) {
    return {
      status: "error",
      submissionCount: nextCount,
      message:
        "Contact submissions are temporarily unavailable until parish backend configuration is completed.",
      values: rawValues,
    };
  }

  // ADR-0002: `anon` holds INSERT-only privileges on `contact_messages`; never chain `.select()`.
  const { error } = await supabase.from("contact_messages").insert({
    sender_name: parsed.data.sender_name,
    sender_email: parsed.data.sender_email,
    sender_phone: parsed.data.sender_phone,
    subject: parsed.data.subject,
    message_body: parsed.data.message_body,
    status: "new",
  });

  if (error) {
    console.error("[contact] anon insert failed:", error.message);
    return {
      status: "error",
      submissionCount: nextCount,
      message:
        "We could not send your message right now. Please try again shortly or email info@rccgmzp.com.",
      values: rawValues,
    };
  }

  // Graceful non-blocking notification dispatch: DB insert stays durable even if email fails.
  try {
    await sendContactNotificationEmail({
      sender_name: parsed.data.sender_name,
      sender_email: parsed.data.sender_email,
      sender_phone: parsed.data.sender_phone,
      subject: parsed.data.subject,
      message_body: parsed.data.message_body,
    });
  } catch (emailErr) {
    console.error(
      "[contact] Notification email dispatch threw unexpectedly:",
      emailErr instanceof Error ? emailErr.message : emailErr
    );
  }

  return {
    status: "success",
    submissionCount: nextCount,
    message:
      "Thank you for contacting RCCG Mount Zion Parish. Our parish office will respond to your email shortly.",
  };
}
