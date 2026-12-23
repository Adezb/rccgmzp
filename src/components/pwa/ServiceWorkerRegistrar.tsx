"use client";

import { useEffect } from "react";

const WARMED_SESSION_KEY = "mzp_sw_warmed_v3";
const CORE_WARM_ROUTES = [
  "/",
  "/about",
  "/departments",
  "/give",
  "/sermons",
  "/hymns",
  "/contact",
  "/prayer-request",
] as const;

type NetworkInfo = { saveData?: boolean };

/**
 * Registers the production Service Worker (/sw.js) and triggers once-per-session
 * post-load idle warming of core public routes and static JS/CSS bundles.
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
    let idleHandle: number | null = null;
    let timeoutHandle: number | null = null;
    let loadHandler: (() => void) | null = null;

    async function runIdleWarming(registration: ServiceWorkerRegistration) {
      if (cancelled) return;
      if (!navigator.onLine) return;

      const conn = (navigator as Navigator & { connection?: NetworkInfo })
        .connection;
      if (conn?.saveData) return;

      try {
        if (window.sessionStorage.getItem(WARMED_SESSION_KEY) === "1") {
          return;
        }
      } catch {
        // Proceed even if sessionStorage is restricted.
      }

      const readyReg = await navigator.serviceWorker.ready.catch(
        () => registration
      );
      if (cancelled) return;

      const targetWorker =
        readyReg.active ?? navigator.serviceWorker.controller;
      if (!targetWorker) return;

      try {
        const channel = new MessageChannel();
        channel.port1.onmessage = (
          event: MessageEvent<{ type?: string; ok?: boolean }>
        ) => {
          if (event.data?.ok !== false) {
            try {
              window.sessionStorage.setItem(WARMED_SESSION_KEY, "1");
            } catch {
              // Ignore storage errors.
            }
          }
          channel.port1.close();
        };
        targetWorker.postMessage(
          { type: "WARM_CORE_ASSETS", routes: Array.from(CORE_WARM_ROUTES) },
          [channel.port2]
        );
      } catch {
        targetWorker.postMessage({
          type: "WARM_CORE_ASSETS",
          routes: Array.from(CORE_WARM_ROUTES),
        });
      }
    }

    function scheduleIdleWarming(registration: ServiceWorkerRegistration) {
      const startWarm = () => {
        if (cancelled) return;
        const win = window as Window & {
          requestIdleCallback?: (
            cb: () => void,
            opts?: { timeout: number }
          ) => number;
          cancelIdleCallback?: (id: number) => void;
        };

        if (typeof win.requestIdleCallback === "function") {
          idleHandle = win.requestIdleCallback(
            () => void runIdleWarming(registration),
            { timeout: 3000 }
          );
        } else {
          timeoutHandle = window.setTimeout(
            () => void runIdleWarming(registration),
            1200
          );
        }
      };

      if (document.readyState === "complete") {
        startWarm();
      } else {
        loadHandler = () => startWarm();
        window.addEventListener("load", loadHandler, { once: true });
      }
    }

    async function register() {
      try {
        const registration = await navigator.serviceWorker.register("/sw.js", {
          scope: "/",
          updateViaCache: "none",
        });
        if (!cancelled) {
          void registration.update().catch(() => undefined);
          scheduleIdleWarming(registration);
        }
      } catch {
        // Non-fatal: app remains fully functional online without SW registration.
      }
    }

    void register();

    return () => {
      cancelled = true;
      if (loadHandler) {
        window.removeEventListener("load", loadHandler);
      }
      if (timeoutHandle !== null) {
        window.clearTimeout(timeoutHandle);
      }
      const win = window as Window & {
        cancelIdleCallback?: (id: number) => void;
      };
      if (idleHandle !== null && typeof win.cancelIdleCallback === "function") {
        win.cancelIdleCallback(idleHandle);
      }
    };
  }, []);

  return null;
}
