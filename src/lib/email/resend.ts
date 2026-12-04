import "server-only";

import {
  buildContactNotificationPayload,
  buildPrayerNotificationPayload,
  type ContactNotificationInput,
  type PrayerNotificationInput,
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

async function postToResendApi(payload: {
  to: string[];
  subject: string;
  text: string;
  html: string;
  reply_to?: string;
}): Promise<EmailSendResult> {
  const apiKey = getConfiguredResendApiKey();
  if (!apiKey) {
    return { sent: false, skipped: true };
  }

  const from = process.env.RESEND_FROM_EMAIL?.trim() || DEFAULT_FROM_EMAIL;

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
      cache: "no-store",
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => response.statusText);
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
  }
}

export async function sendPrayerNotificationEmail(
  input: PrayerNotificationInput
): Promise<EmailSendResult> {
  const toAddress =
    process.env.PRAYER_INBOX_EMAIL?.trim() || DEFAULT_PRAYER_INBOX;
  const formatted = buildPrayerNotificationPayload(input);

  return postToResendApi({
    to: [toAddress],
    subject: formatted.subject,
    text: formatted.text,
    html: formatted.html,
    reply_to:
      !input.is_anonymous && input.requester_email
        ? input.requester_email
        : undefined,
  });
}

export async function sendContactNotificationEmail(
  input: ContactNotificationInput
): Promise<EmailSendResult> {
  const toAddress = process.env.INFO_INBOX_EMAIL?.trim() || DEFAULT_INFO_INBOX;
  const formatted = buildContactNotificationPayload(input);

  return postToResendApi({
    to: [toAddress],
    subject: formatted.subject,
    text: formatted.text,
    html: formatted.html,
    reply_to: formatted.replyTo,
  });
}
