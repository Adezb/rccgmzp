"use server";

import { revalidatePath } from "next/cache";
import { requireActiveAdmin } from "@/lib/auth/admin";
import {
  dispatchAndLogPushNotification,
  getOneSignalServerStatus,
} from "@/lib/push/onesignal";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { broadcastNotificationSchema } from "@/lib/validators/push";

export interface BroadcastActionState {
  ok?: boolean;
  message?: string;
  warning?: string;
  error?: string;
  fieldErrors?: Record<string, string[]>;
  timestamp?: number;
}

export async function sendBroadcastNotificationAction(
  _prevState: BroadcastActionState,
  formData: FormData
): Promise<BroadcastActionState> {
  const admin = await requireActiveAdmin();
  const status = getOneSignalServerStatus();

  if (!status.configured) {
    return {
      error:
        "OneSignal push credentials are not configured yet. Add NEXT_PUBLIC_ONESIGNAL_APP_ID and ONESIGNAL_REST_API_KEY in environment settings.",
      timestamp: Date.now(),
    };
  }

  const parsed = broadcastNotificationSchema.safeParse({
    topic: formData.get("topic"),
    title: formData.get("title"),
    body: formData.get("body"),
    target_path: formData.get("target_path"),
  });

  if (!parsed.success) {
    return {
      error: "Please fix the highlighted notification fields before sending.",
      fieldErrors: parsed.error.flatten().fieldErrors,
      timestamp: Date.now(),
    };
  }

  const supabase = await createSupabaseServerClient();
  const delivery = await dispatchAndLogPushNotification(supabase, admin.id, {
    topic: parsed.data.topic,
    title: parsed.data.title,
    body: parsed.data.body,
    targetPath: parsed.data.target_path,
    sourceType: "manual",
    sourceId: null,
  });

  revalidatePath("/admin/notifications");
  revalidatePath("/admin");

  if (!delivery.ok) {
    return {
      error: delivery.error || "Could not send push notification.",
      timestamp: Date.now(),
    };
  }

  if (delivery.auditError) {
    return {
      ok: true,
      message: delivery.warning
        ? "Broadcast processed (no matching subscribers), but delivery history could not be logged. Do not resend."
        : "Push broadcast was sent to subscribers, but delivery history could not be logged. Do not resend.",
      warning: delivery.warning
        ? `${delivery.warning} Audit log error: ${delivery.auditError}`
        : `Audit log error: ${delivery.auditError}`,
      timestamp: Date.now(),
    };
  }

  return {
    ok: true,
    message: delivery.warning
      ? "Broadcast recorded — no active subscribers matched this audience yet."
      : "Push broadcast sent to matching subscribers.",
    warning: delivery.warning,
    timestamp: Date.now(),
  };
}
