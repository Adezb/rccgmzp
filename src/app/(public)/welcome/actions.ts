"use server";

import {
  sendFirstTimerPastorAlertEmail,
  sendFirstTimerWelcomeEmail,
} from "@/lib/email/resend";
import { enforcePublicRateLimit } from "@/lib/security/rate-limit";
import { isHoneypotTriggered } from "@/lib/security/rate-limit-helpers";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  publicFirstTimerSchema,
  type FirstTimerVisitType,
} from "@/lib/validators/first-timer";

export type FirstTimerSubmissionStatus = "idle" | "success" | "error";

export interface FirstTimerFormDraftValues {
  visit_type: string;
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
}

export interface FirstTimerActionState {
  status: FirstTimerSubmissionStatus;
  submissionCount?: number;
  message?: string;
  submittedName?: string;
  submittedVisitType?: FirstTimerVisitType;
  emailSent?: boolean;
  fieldErrors?: Partial<Record<string, string[]>>;
  values?: FirstTimerFormDraftValues;
}

export async function submitFirstTimerAction(
  prevState: FirstTimerActionState,
  formData: FormData
): Promise<FirstTimerActionState> {
  const nextCount = (prevState.submissionCount ?? 0) + 1;

  // Silent neutral acceptance when AT-hidden honeypot is populated so bots cannot probe validation.
  if (isHoneypotTriggered(formData.get("website_hp"))) {
    return {
      status: "success",
      submissionCount: nextCount,
      submittedName: "Beloved Guest",
      submittedVisitType: "first_timer",
      emailSent: false,
      message:
        "Thank you for connecting with RCCG Mount Zion Parish. Our pastoral team looks forward to welcoming you.",
    };
  }

  const rawValues: FirstTimerFormDraftValues = {
    visit_type: String(formData.get("visit_type") ?? ""),
    title: String(formData.get("title") ?? ""),
    full_name: String(formData.get("full_name") ?? ""),
    phone: String(formData.get("phone") ?? ""),
    email: String(formData.get("email") ?? ""),
    birth_month: String(formData.get("birth_month") ?? ""),
    birth_day: String(formData.get("birth_day") ?? ""),
    age_group: String(formData.get("age_group") ?? ""),
    marital_status: String(formData.get("marital_status") ?? ""),
    occupation: String(formData.get("occupation") ?? ""),
    home_address: String(formData.get("home_address") ?? ""),
    nearest_bus_stop: String(formData.get("nearest_bus_stop") ?? ""),
    time_available_at_home: String(formData.get("time_available_at_home") ?? ""),
    needs_counseling: formData.get("needs_counseling") === "on",
    is_born_again: String(formData.get("is_born_again") ?? ""),
    born_again_when: String(formData.get("born_again_when") ?? ""),
    born_again_where: String(formData.get("born_again_where") ?? ""),
  };

  const parsed = publicFirstTimerSchema.safeParse(rawValues);
  if (!parsed.success) {
    return {
      status: "error",
      submissionCount: nextCount,
      message: "Please review the highlighted fields before submitting.",
      fieldErrors: parsed.error.flatten().fieldErrors,
      values: rawValues,
    };
  }

  // Higher threshold (12 / 15 min) accommodates families & guests sharing sanctuary Wi-Fi.
  const rateLimit = await enforcePublicRateLimit("first_timer", 12, 900);
  const rateLimitUnavailableInProd =
    process.env.NODE_ENV === "production" && Boolean(rateLimit.skipped);
  if (!rateLimit.allowed || rateLimitUnavailableInProd) {
    return {
      status: "error",
      submissionCount: nextCount,
      message:
        rateLimit.misconfigured || rateLimitUnavailableInProd
          ? "Digital welcome cards are temporarily unavailable right now. Please complete a physical welcome card with an usher."
          : "Too many welcome cards were sent from this network recently. Please wait a few minutes or complete a physical welcome card with an usher.",
      values: rawValues,
    };
  }

  let supabase: ReturnType<typeof createSupabaseAdminClient>;
  try {
    supabase = createSupabaseAdminClient();
  } catch {
    return {
      status: "error",
      submissionCount: nextCount,
      message:
        "Digital welcome cards are temporarily unavailable until parish backend configuration is completed.",
      values: rawValues,
    };
  }

  // Public /welcome writes execute server-side via service_role strictly after
  // honeypot validation, Zod validation, and enforcePublicRateLimit("first_timer", 12, 900).
  // `anon` holds ZERO table privileges on `public.first_timers` (migration 0010).
  // Omit `visit_date` so PostgreSQL sets today's Africa/Lagos date automatically.
  const { error } = await supabase.from("first_timers").insert({
    visit_type: parsed.data.visit_type,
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
    entry_source: "web_qr",
    follow_up_status: "new",
    follow_up_notes: null,
    handled_by: null,
    contacted_at: null,
  });

  if (error) {
    console.error("[welcome] insert failed:", error.message);
    return {
      status: "error",
      submissionCount: nextCount,
      message:
        "We could not save your welcome card right now. Please try again shortly.",
      values: rawValues,
    };
  }

  // Non-blocking Resend notifications: DB persistence succeeds even if email fails or times out.
  const emailPayload = {
    ...parsed.data,
    entry_source: "web_qr" as const,
  };
  const [welcomeEmailResult] = await Promise.all([
    parsed.data.email
      ? sendFirstTimerWelcomeEmail(emailPayload)
      : Promise.resolve({ sent: false, skipped: true }),
    sendFirstTimerPastorAlertEmail(emailPayload),
  ]);

  return {
    status: "success",
    submissionCount: nextCount,
    submittedName: parsed.data.full_name,
    submittedVisitType: parsed.data.visit_type,
    emailSent: Boolean(welcomeEmailResult.sent),
    message:
      parsed.data.visit_type === "new_convert" ||
      parsed.data.visit_type === "both"
        ? "We rejoice with you! Your details have been received by our Pastorate and Follow-Up Team."
        : "Thank you for worshipping with us today! Your details have been received by our Pastorate and Follow-Up Team.",
  };
}
