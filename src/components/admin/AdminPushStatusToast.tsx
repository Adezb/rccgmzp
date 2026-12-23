"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { useToast } from "@/components/ui/ToastRegion";

const PUSH_MESSAGES: Record<
  string,
  { title: string; description: string; tone: "success" | "info" | "error" }
> = {
  sent: {
    title: "Saved & Subscribers Notified",
    description:
      "Your published entry is live and a push notification was dispatched.",
    tone: "success",
  },
  zero: {
    title: "Saved — No Matching Subscribers Yet",
    description:
      "Your published entry is live; no devices are currently subscribed to this topic.",
    tone: "info",
  },
  failed: {
    title: "Entry Saved, Push Alert Failed",
    description:
      "Your entry was saved cleanly, but push delivery failed. Check Notifications for details.",
    tone: "error",
  },
  unconfigured: {
    title: "Entry Saved (Push Not Configured)",
    description:
      "Configure OneSignal credentials to send web push alerts on publish.",
    tone: "info",
  },
};

export function AdminPushStatusToast() {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const { showToast } = useToast();
  const lastConsumedRef = useRef<string | null>(null);

  const pushParam = searchParams.get("push");

  useEffect(() => {
    if (!pushParam) {
      lastConsumedRef.current = null;
      return;
    }

    const msg = PUSH_MESSAGES[pushParam];
    const signature = `${pathname}:${searchParams.toString()}`;
    if (msg && lastConsumedRef.current !== signature) {
      lastConsumedRef.current = signature;
      showToast(msg);
    }

    const nextParams = new URLSearchParams(searchParams.toString());
    nextParams.delete("push");
    const qs = nextParams.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [pushParam, pathname, router, searchParams, showToast]);

  return null;
}
