import "server-only";

import {
  buildContactNotificationPayload,
  buildFirstTimerPastorAlertPayload,
  buildFirstTimerWelcomeEmailPayload,
  buildPrayerNotificationPayload,
  buildTestimonyNotificationPayload,
  type ContactNotificationInput,
  type FirstTimerEmailInput,
  type PrayerNotificationInput,
  type TestimonyNotificationInput,
} from "./format";

export interface EmailSendResult {
  sent: boolean;
  skipped?: boolean;
  error?: string;
}

const DEFAULT_FROM_EMAIL =
  "RCCG Mount Zion Parish <notifications@send.rccgmzp.com>";
const DEFAULT_PRAYER_INBOX = "prayer@rccgmzp.com";
const DEFAULT_INFO_INBOX = "info@rccgmzp.com";

function getConfiguredResendApiKey(): string | null {
  const key = process.env.RESEND_API_KEY?.trim();
  if (
    !key ||
    key.startsWith("re_your_") ||
    key.startsWith("your-") ||
    key.includes("replace-with-")
  ) {
    return null;
  }
  return key;
}

export const RESEND_REQUEST_TIMEOUT_MS = 5000;
export const TESTIMONY_RESEND_TIMEOUT_MS = 8000;

async function readTextWithAbort(
  response: Response,
  signal: AbortSignal
): Promise<string> {
  if (signal.aborted) {
    void response.body?.cancel().catch(() => undefined);
    const err = new Error("Aborted");
    err.name = "AbortError";
    throw err;
  }

  if (!response.body) {
    return response.text();
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let result = "";

  const onAbort = () => {
    void reader.cancel().catch(() => undefined);
  };

  signal.addEventListener("abort", onAbort, { once: true });

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (signal.aborted) {
        const err = new Error("Aborted");
        err.name = "AbortError";
        throw err;
      }
      if (done) {
        break;
      }
      if (value) {
        result += decoder.decode(value, { stream: true });
      }
    }
    result += decoder.decode();
    return result;
  } finally {
    signal.removeEventListener("abort", onAbort);
    try {
      reader.releaseLock();
    } catch {
      // Ignore if stream is already closed or cancelled.
    }
  }
}

async function postToResendApi(payload: {
  to: string[];
  subject: string;
  text: string;
  html: string;
  reply_to?: string;
  timeoutMs?: number;
  useSignalTimeout?: boolean;
}): Promise<EmailSendResult> {
  const apiKey = getConfiguredResendApiKey();
  if (!apiKey) {
    return { sent: false, skipped: true };
  }

  const from = process.env.RESEND_FROM_EMAIL?.trim() || DEFAULT_FROM_EMAIL;
  const effectiveTimeoutMs = payload.timeoutMs ?? RESEND_REQUEST_TIMEOUT_MS;
  const controller = new AbortController();
  const timeoutId = setTimeout(
    () => controller.abort(),
    effectiveTimeoutMs
  );
  const requestSignal =
    payload.useSignalTimeout &&
    typeof AbortSignal !== "undefined" &&
    typeof AbortSignal.timeout === "function" &&
    typeof AbortSignal.any === "function"
      ? AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(effectiveTimeoutMs),
        ])
      : controller.signal;

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: payload.to,
        subject: payload.subject,
        text: payload.text,
        html: payload.html,
        ...(payload.reply_to ? { reply_to: payload.reply_to } : {}),
      }),
      signal: requestSignal,
      cache: "no-store",
    });

    if (!response.ok) {
      let errorText = response.statusText;
      try {
        errorText = await readTextWithAbort(response, requestSignal);
      } catch (readErr) {
        if (requestSignal.aborted) {
          throw readErr;
        }
      }
      console.error(
        `[resend] Email dispatch failed (${response.status}):`,
        errorText
      );
      return {
        sent: false,
        error: `Resend responded with status ${response.status}.`,
      };
    }

    return { sent: true };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Unknown network error";
    console.error("[resend] Email dispatch exception:", message);
    return { sent: false, error: message };
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function sendPrayerNotificationEmail(
  input: PrayerNotificationInput
): Promise<EmailSendResult> {
  try {
    const toAddress =
      process.env.PRAYER_INBOX_EMAIL?.trim() || DEFAULT_PRAYER_INBOX;
    const formatted = buildPrayerNotificationPayload(input);

    return await postToResendApi({
      to: [toAddress],
      subject: formatted.subject,
      text: formatted.text,
      html: formatted.html,
      reply_to:
        !input.is_anonymous && input.requester_email
          ? input.requester_email
          : undefined,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to prepare prayer email.";
    console.error("[resend] Prayer notification preparation failed:", message);
    return { sent: false, error: message };
  }
}

export async function sendContactNotificationEmail(
  input: ContactNotificationInput
): Promise<EmailSendResult> {
  try {
    const toAddress = process.env.INFO_INBOX_EMAIL?.trim() || DEFAULT_INFO_INBOX;
    const formatted = buildContactNotificationPayload(input);

    return await postToResendApi({
      to: [toAddress],
      subject: formatted.subject,
      text: formatted.text,
      html: formatted.html,
      reply_to: formatted.replyTo,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to prepare contact email.";
    console.error("[resend] Contact notification preparation failed:", message);
    return { sent: false, error: message };
  }
}

export async function sendFirstTimerWelcomeEmail(
  input: Pick<
    FirstTimerEmailInput,
    "email" | "title" | "full_name" | "visit_type" | "needs_counseling"
  >,
  options?: { timeoutMs?: number }
): Promise<EmailSendResult> {
  try {
    const recipient = input.email?.trim();
    if (!recipient) {
      return { sent: false, skipped: true };
    }

    const infoInbox =
      process.env.INFO_INBOX_EMAIL?.trim() || DEFAULT_INFO_INBOX;
    const formatted = buildFirstTimerWelcomeEmailPayload({
      title: input.title,
      full_name: input.full_name,
      visit_type: input.visit_type,
      needs_counseling: input.needs_counseling,
    });

    return await postToResendApi({
      to: [recipient],
      subject: formatted.subject,
      text: formatted.text,
      html: formatted.html,
      reply_to: infoInbox,
      timeoutMs: options?.timeoutMs,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to prepare welcome email.";
    console.error("[resend] Welcome email preparation failed:", message);
    return { sent: false, error: message };
  }
}

export async function sendTestimonyNotificationEmail(
  input: TestimonyNotificationInput,
  options?: { timeoutMs?: number }
): Promise<EmailSendResult> {
  try {
    const toAddress =
      process.env.TESTIMONY_INBOX_EMAIL?.trim() ||
      process.env.INFO_INBOX_EMAIL?.trim() ||
      DEFAULT_INFO_INBOX;
    const formatted = buildTestimonyNotificationPayload(input);

    return await postToResendApi({
      to: [toAddress],
      subject: formatted.subject,
      text: formatted.text,
      html: formatted.html,
      reply_to: input.author_email?.trim() || undefined,
      timeoutMs: options?.timeoutMs ?? TESTIMONY_RESEND_TIMEOUT_MS,
      useSignalTimeout: true,
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Failed to prepare testimony notification email.";
    console.error("[resend] Testimony notification preparation failed:", message);
    return { sent: false, error: message };
  }
}

export async function sendFirstTimerPastorAlertEmail(
  input: FirstTimerEmailInput,
  options?: { timeoutMs?: number }
): Promise<EmailSendResult> {
  try {
    const toAddress =
      process.env.WELCOME_INBOX_EMAIL?.trim() ||
      process.env.INFO_INBOX_EMAIL?.trim() ||
      DEFAULT_INFO_INBOX;
    const formatted = buildFirstTimerPastorAlertPayload(input);

    return await postToResendApi({
      to: [toAddress],
      subject: formatted.subject,
      text: formatted.text,
      html: formatted.html,
      reply_to: input.email?.trim() || undefined,
      timeoutMs: options?.timeoutMs,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to prepare pastor alert email.";
    console.error("[resend] Pastor alert preparation failed:", message);
    return { sent: false, error: message };
  }
}
