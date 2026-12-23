import "server-only";

import { getSiteUrl } from "@/lib/metadata";
import {
  getOneSignalPublicAppId,
  isConfiguredPushValue,
} from "@/lib/push/config";
import {
  topicToTag,
  truncatePushText,
  PUSH_BODY_MAX_LENGTH,
  PUSH_TITLE_MAX_LENGTH,
  type PushAudience,
} from "@/lib/push/topics";
import {
  buildCanonicalPushUrl,
  normalizeSafeParishPath,
} from "@/lib/validators/push";
import type { createSupabaseServerClient } from "@/lib/supabase/server";

const ONESIGNAL_NOTIFICATIONS_ENDPOINT =
  "https://api.onesignal.com/notifications?c=push";
const ONESIGNAL_TIMEOUT_MS = 5000;
const AUDIT_LOG_TIMEOUT_MS = 2500;

async function withTimeout<T>(
  promise: PromiseLike<T>,
  ms: number,
  timeoutMessage: string
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Promise.resolve(promise),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error(timeoutMessage));
        }, ms);
      }),
    ]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

export interface OneSignalServerStatus {
  configured: boolean;
  hasAppId: boolean;
  hasRestApiKey: boolean;
}

export function getOneSignalServerStatus(): OneSignalServerStatus {
  const hasAppId = Boolean(getOneSignalPublicAppId());
  const hasRestApiKey = isConfiguredPushValue(
    process.env.ONESIGNAL_REST_API_KEY
  );
  return {
    configured: hasAppId && hasRestApiKey,
    hasAppId,
    hasRestApiKey,
  };
}

export interface SendPushNotificationInput {
  topic: PushAudience;
  title: string;
  body: string;
  targetPath: string;
}

export interface PushDeliveryResult {
  ok: boolean;
  skipped?: boolean;
  notificationId: string | null;
  recipients: number | null;
  warning?: string;
  error?: string;
  auditError?: string;
}

interface OneSignalApiResponse {
  id?: string;
  recipients?: number;
  errors?: string[] | Record<string, unknown>;
}

function extractOneSignalErrorMessages(
  errors: OneSignalApiResponse["errors"]
): string[] {
  if (!errors) return [];
  if (Array.isArray(errors)) {
    return errors.map((item) => String(item));
  }
  return Object.values(errors).map((item) =>
    typeof item === "string" ? item : JSON.stringify(item)
  );
}

/**
 * Dispatches a push notification via OneSignal REST API v16 (`api.onesignal.com/notifications?c=push`).
 * Never throws unhandled exceptions so upstream CMS saves cannot fail due to push network issues.
 */
export async function sendPushNotification(
  input: SendPushNotificationInput
): Promise<PushDeliveryResult> {
  const appId = getOneSignalPublicAppId();
  const restApiKey = isConfiguredPushValue(process.env.ONESIGNAL_REST_API_KEY)
    ? process.env.ONESIGNAL_REST_API_KEY.trim()
    : null;

  if (!appId || !restApiKey) {
    return {
      ok: false,
      skipped: true,
      notificationId: null,
      recipients: null,
      error: "OneSignal push credentials are not configured.",
    };
  }

  const safePath = normalizeSafeParishPath(input.targetPath);
  const canonicalUrl = safePath ? buildCanonicalPushUrl(safePath) : null;
  if (!safePath || !canonicalUrl) {
    return {
      ok: false,
      notificationId: null,
      recipients: null,
      error: "Destination URL must resolve to a safe same-origin parish path.",
    };
  }

  const siteOrigin = getSiteUrl().origin;
  const iconUrl = `${siteOrigin}/icons/icon-192.png`;
  const title = truncatePushText(input.title, PUSH_TITLE_MAX_LENGTH);
  const body = truncatePushText(input.body, PUSH_BODY_MAX_LENGTH);

  const audienceClause =
    input.topic === "all"
      ? { included_segments: ["Total Subscriptions"] }
      : {
          filters: [
            {
              field: "tag",
              key: topicToTag(input.topic),
              relation: "=",
              value: "1",
            },
          ],
        };

  const payload = {
    app_id: appId,
    target_channel: "push",
    headings: { en: title },
    contents: { en: body },
    url: canonicalUrl,
    chrome_web_icon: iconUrl,
    firefox_icon: iconUrl,
    ...audienceClause,
  };

  try {
    const startedAt = Date.now();
    const response = await fetch(ONESIGNAL_NOTIFICATIONS_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Key ${restApiKey}`,
        "Content-Type": "application/json; charset=utf-8",
      },
      body: JSON.stringify(payload),
      cache: "no-store",
      signal: AbortSignal.timeout(ONESIGNAL_TIMEOUT_MS),
    });

    const remainingMs = Math.max(250, ONESIGNAL_TIMEOUT_MS - (Date.now() - startedAt));
    const rawText = await withTimeout(
      response.text(),
      remainingMs,
      "Timed out reading OneSignal API response."
    );
    let parsed: OneSignalApiResponse | null = null;
    try {
      parsed = rawText ? (JSON.parse(rawText) as OneSignalApiResponse) : null;
    } catch {
      parsed = null;
    }

    const errorMessages = extractOneSignalErrorMessages(parsed?.errors);

    if (!response.ok) {
      const detail =
        errorMessages[0] ||
        (rawText ? rawText.slice(0, 180) : response.statusText);
      return {
        ok: false,
        notificationId: null,
        recipients: null,
        error: `OneSignal API error (${response.status}): ${detail}`,
      };
    }

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {
        ok: false,
        notificationId: null,
        recipients: null,
        error: "OneSignal API returned an invalid response body.",
      };
    }

    const trimmedId = typeof parsed.id === "string" ? parsed.id.trim() : "";

    const isZeroSubscribersError = errorMessages.some((msg) =>
      /not subscribed|no subscribed players|0 recipients/i.test(msg)
    );

    if (isZeroSubscribersError || (trimmedId === "" && parsed.recipients === 0)) {
      return {
        ok: true,
        notificationId: trimmedId || null,
        recipients: 0,
        warning: "No active subscribers matched this audience yet.",
      };
    }

    if (errorMessages.length > 0 && !trimmedId) {
      return {
        ok: false,
        notificationId: null,
        recipients: null,
        error: errorMessages.join("; "),
      };
    }

    if (!trimmedId) {
      return {
        ok: false,
        notificationId: null,
        recipients: null,
        error: "OneSignal did not create a notification (empty notification ID).",
      };
    }

    return {
      ok: true,
      notificationId: trimmedId,
      recipients:
        typeof parsed.recipients === "number" ? parsed.recipients : null,
    };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Unknown OneSignal network error";
    return {
      ok: false,
      notificationId: null,
      recipients: null,
      error: message,
    };
  }
}

export interface DispatchAndLogInput extends SendPushNotificationInput {
  sourceType: "manual" | "sermon" | "event";
  sourceId: string | null;
}

/**
 * Dispatches a push alert via OneSignal and records an immutable audit row
 * in `public.push_notification_logs` using the authenticated admin Supabase client.
 */
export async function dispatchAndLogPushNotification(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  adminId: string,
  input: DispatchAndLogInput
): Promise<PushDeliveryResult> {
  const result = await sendPushNotification(input);

  if (result.skipped) {
    return result;
  }

  const safePath = normalizeSafeParishPath(input.targetPath) ?? "/";
  const logErrorMessage = result.ok
    ? result.warning
      ? "0 matching subscribers"
      : null
    : (result.error ?? "Push dispatch failed").slice(0, 500);

  try {
    const { error: insertError } = await withTimeout(
      supabase.from("push_notification_logs").insert({
        topic: input.topic,
        title: truncatePushText(input.title, PUSH_TITLE_MAX_LENGTH),
        body: truncatePushText(input.body, PUSH_BODY_MAX_LENGTH),
        target_url: safePath,
        source_type: input.sourceType,
        source_id: input.sourceId,
        onesignal_notification_id: result.notificationId,
        status: result.ok ? "sent" : "failed",
        error_message: logErrorMessage,
        sent_by: adminId,
      }),
      AUDIT_LOG_TIMEOUT_MS,
      "Timed out writing push notification audit log."
    );

    if (insertError) {
      const auditErrorMessage =
        insertError.message || "Could not record push notification audit log.";
      console.error(
        "[push] Failed to write push_notification_logs:",
        auditErrorMessage
      );
      return { ...result, auditError: auditErrorMessage };
    }
  } catch (logErr) {
    const auditErrorMessage =
      logErr instanceof Error
        ? logErr.message
        : "Could not record push notification audit log.";
    console.error(
      "[push] Failed to write push_notification_logs:",
      auditErrorMessage
    );
    return { ...result, auditError: auditErrorMessage };
  }

  return result;
}
