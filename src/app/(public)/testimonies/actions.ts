"use server";

import { enforcePublicRateLimit } from "@/lib/security/rate-limit";
import { isHoneypotTriggered } from "@/lib/security/rate-limit-helpers";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { testimonyFormSchema } from "@/lib/validators/testimony";

export type TestimonySubmissionStatus = "idle" | "success" | "error";

export interface TestimonyFormDraftValues {
  author_name: string;
  author_email: string;
  author_phone: string;
  category: string;
  title: string;
  body: string;
  is_anonymous: boolean;
  consent_read_in_service: boolean;
  consent_publish_online: boolean;
}

export interface TestimonyActionState {
  status: TestimonySubmissionStatus;
  submissionCount?: number;
  message?: string;
  fieldErrors?: Partial<Record<string, string[]>>;
  values?: TestimonyFormDraftValues;
}

export async function submitTestimonyAction(
  prevState: TestimonyActionState,
  formData: FormData
): Promise<TestimonyActionState> {
  const nextCount = (prevState.submissionCount ?? 0) + 1;

  // Silent neutral success when AT-hidden honeypot is filled so bots cannot probe validation.
  if (isHoneypotTriggered(formData.get("website_hp"))) {
    return {
      status: "success",
      submissionCount: nextCount,
      message:
        "Thank you for sharing what the Lord has done. Your testimony has been received by the Parish Pastorate.",
    };
  }

  const rawValues: TestimonyFormDraftValues = {
    author_name: String(formData.get("author_name") ?? ""),
    author_email: String(formData.get("author_email") ?? ""),
    author_phone: String(formData.get("author_phone") ?? ""),
    category: String(formData.get("category") ?? ""),
    title: String(formData.get("title") ?? ""),
    body: String(formData.get("body") ?? ""),
    is_anonymous: formData.get("is_anonymous") === "on",
    consent_read_in_service: formData.get("consent_read_in_service") === "on",
    consent_publish_online: formData.get("consent_publish_online") === "on",
  };

  const parsed = testimonyFormSchema.safeParse(rawValues);

  if (!parsed.success) {
    return {
      status: "error",
      submissionCount: nextCount,
      message: "Please review the highlighted fields before submitting.",
      fieldErrors: parsed.error.flatten().fieldErrors,
      values: rawValues,
    };
  }

  const rateLimit = await enforcePublicRateLimit("testimony", 5, 900);
  if (!rateLimit.allowed) {
    return {
      status: "error",
      submissionCount: nextCount,
      message:
        "Too many submissions were received from this network recently. Please wait a few minutes before trying again.",
      values: rawValues,
    };
  }

  const supabase = createSupabasePublicClient();
  if (!supabase) {
    return {
      status: "error",
      submissionCount: nextCount,
      message:
        "Testimony submissions are temporarily unavailable until parish backend configuration is completed.",
      values: rawValues,
    };
  }

  // ADR-0002: `anon` has INSERT-only privileges on `testimonies`; never chain `.select()`.
  const { error } = await supabase.from("testimonies").insert({
    author_name: parsed.data.author_name,
    author_email: parsed.data.author_email,
    author_phone: parsed.data.author_phone,
    category: parsed.data.category,
    title: parsed.data.title,
    body: parsed.data.body,
    is_anonymous: parsed.data.is_anonymous,
    consent_read_in_service: parsed.data.consent_read_in_service,
    consent_publish_online: parsed.data.consent_publish_online,
    status: "pending",
    is_read_in_service: false,
  });

  if (error) {
    console.error("[testimony] anon insert failed:", error.message);
    return {
      status: "error",
      submissionCount: nextCount,
      message:
        "We could not submit your testimony right now. Please try again in a moment.",
      values: rawValues,
    };
  }

  return {
    status: "success",
    submissionCount: nextCount,
    message: parsed.data.consent_publish_online
      ? "Praise the Lord! Your testimony has been submitted and will appear online once reviewed by the Pastorate."
      : "Praise the Lord! Your testimony has been received confidentially for our Sunday Thanksgiving Service.",
  };
}
