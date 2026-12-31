"use client";

import { useEffect } from "react";

const EXPECTED_SW_CACHE_VERSION = "v4";
const WARMED_SESSION_KEY = "mzp_sw_warmed_v4";
const CORE_WARM_ROUTES = [
  "/",
  "/about",
  "/departments",
  "/give",
  "/sermons",
  "/hymns",
  "/contact",
  "/prayer-request",
  "/welcome",
  "/saved",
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
    let controllerChangeHandler: (() => void) | null = null;
    let swMessageHandler: ((event: MessageEvent) => void) | null = null;
    let currentRegistration: ServiceWorkerRegistration | null = null;
    let warmedWorker: ServiceWorker | null = null;
    let inFlightWorker: ServiceWorker | null = null;

    function announceClientVersion(worker: ServiceWorker | null | undefined) {
      if (!worker || cancelled) return;
      try {
        worker.postMessage({
          type: "CLIENT_VERSION_HELLO",
          cacheVersion: EXPECTED_SW_CACHE_VERSION,
        });
      } catch {
        // Ignore postMessage failure if worker is transitioning.
      }
    }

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
        navigator.serviceWorker.controller ?? readyReg.active;
      if (
        !targetWorker ||
        targetWorker === warmedWorker ||
        targetWorker === inFlightWorker
      ) {
        return;
      }

      inFlightWorker = targetWorker;
      try {
        const channel = new MessageChannel();
        channel.port1.onmessage = (
          event: MessageEvent<{
            type?: string;
            ok?: boolean;
            cacheVersion?: string;
          }>
        ) => {
          if (inFlightWorker === targetWorker) {
            inFlightWorker = null;
          }
          if (
            event.data?.ok !== false &&
            event.data?.cacheVersion === EXPECTED_SW_CACHE_VERSION
          ) {
            warmedWorker = targetWorker;
            try {
              window.sessionStorage.setItem(WARMED_SESSION_KEY, "1");
            } catch {
              // Ignore storage errors.
            }
          }
          channel.port1.close();
        };
        targetWorker.postMessage(
          {
            type: "WARM_CORE_ASSETS",
            clientVersion: EXPECTED_SW_CACHE_VERSION,
            routes: Array.from(CORE_WARM_ROUTES),
          },
          [channel.port2]
        );
      } catch {
        if (inFlightWorker === targetWorker) {
          inFlightWorker = null;
        }
        targetWorker.postMessage({
          type: "WARM_CORE_ASSETS",
          clientVersion: EXPECTED_SW_CACHE_VERSION,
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
        controllerChangeHandler = () => {
          if (cancelled) return;
          announceClientVersion(
            navigator.serviceWorker.controller ?? currentRegistration?.active
          );
          if (currentRegistration) {
            void runIdleWarming(currentRegistration);
          } else {
            void navigator.serviceWorker.ready
              .then((readyReg) => runIdleWarming(readyReg))
              .catch(() => undefined);
          }
        };
        navigator.serviceWorker.addEventListener(
          "controllerchange",
          controllerChangeHandler
        );

        swMessageHandler = (event: MessageEvent<{ type?: string }>) => {
          if (cancelled) return;
          if (event.data?.type === "REQUEST_CLIENT_VERSION") {
            const targetWorker =
              (event.source as ServiceWorker | null) ??
              navigator.serviceWorker.controller ??
              currentRegistration?.active;
            announceClientVersion(targetWorker);
          }
        };
        navigator.serviceWorker.addEventListener("message", swMessageHandler);

        const registration = await navigator.serviceWorker.register("/sw.js", {
          scope: "/",
          updateViaCache: "none",
        });
        currentRegistration = registration;
        if (!cancelled) {
          announceClientVersion(
            navigator.serviceWorker.controller ?? registration.active
          );
          void navigator.serviceWorker.ready
            .then((readyReg) =>
              announceClientVersion(
                navigator.serviceWorker.controller ?? readyReg.active
              )
            )
            .catch(() => undefined);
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
      if (controllerChangeHandler) {
        navigator.serviceWorker.removeEventListener(
          "controllerchange",
          controllerChangeHandler
        );
      }
      if (swMessageHandler) {
        navigator.serviceWorker.removeEventListener(
          "message",
          swMessageHandler
        );
      }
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
