"use client";

import { useEffect } from "react";

/**
 * Registers the production Service Worker (/sw.js) without interfering with Next.js dev HMR.
 */
export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") {
      return;
    }
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
      return;
    }

    let cancelled = false;

    async function register() {
      try {
        const registration = await navigator.serviceWorker.register("/sw.js", {
          scope: "/",
          updateViaCache: "none",
        });
        if (!cancelled) {
          void registration.update().catch(() => undefined);
        }
      } catch {
        // Non-fatal: app remains fully functional online without SW registration.
      }
    }

    void register();

    return () => {
      cancelled = true;
    };
  }, []);

  return null;
}
