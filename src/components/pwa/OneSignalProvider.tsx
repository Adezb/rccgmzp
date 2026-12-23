"use client";

import Script from "next/script";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { PushPreferencesModal } from "@/components/pwa/PushPreferencesModal";
import { useToast } from "@/components/ui/ToastRegion";
import { useOnlineStatus } from "@/lib/offline/use-online-status";
import { getOneSignalPublicAppId } from "@/lib/push/config";
import {
  DEFAULT_PUSH_TOPIC_PREFERENCES,
  PUSH_TOPIC_DEFINITIONS,
  serializeTopicPreferences,
  type PushTopicPreferences,
  type PushTopicTag,
} from "@/lib/push/topics";
import { isIosDevice, isStandaloneMode } from "@/lib/pwa/device";

export const PUSH_TOPICS_STORAGE_KEY = "mzp_push_topics_v1";

interface OneSignalPushSubscriptionChangeEvent {
  previous?: { optedIn?: boolean };
  current?: { optedIn?: boolean };
}

interface OneSignalInstance {
  init: (options: Record<string, unknown>) => Promise<void>;
  Notifications: {
    permission: boolean;
    permissionNative?: NotificationPermission;
    requestPermission: () => Promise<boolean>;
    addEventListener: (
      event: "permissionChange",
      handler: (granted: boolean) => void
    ) => void;
    removeEventListener?: (
      event: "permissionChange",
      handler: (granted: boolean) => void
    ) => void;
  };
  User: {
    PushSubscription: {
      optedIn?: boolean;
      optIn: () => Promise<void>;
      optOut: () => Promise<void>;
      addEventListener: (
        event: "change",
        handler: (event: OneSignalPushSubscriptionChangeEvent) => void
      ) => void;
      removeEventListener?: (
        event: "change",
        handler: (event: OneSignalPushSubscriptionChangeEvent) => void
      ) => void;
    };
    addTags: (tags: Record<string, string>) => void;
    getTags: () => Record<string, string>;
  };
}

declare global {
  interface Window {
    OneSignalDeferred?: Array<
      (oneSignal: OneSignalInstance) => void | Promise<void>
    >;
  }
}

export type PushSdkState = "idle" | "loading" | "ready" | "error";

export interface PushNotificationsContextValue {
  clientReady: boolean;
  isConfigured: boolean;
  isOnline: boolean;
  isSupported: boolean;
  isIosNeedsInstall: boolean;
  isIosStandalone: boolean;
  sdkState: PushSdkState;
  permission: NotificationPermission | "unsupported";
  isSubscribed: boolean;
  isBusy: boolean;
  topics: PushTopicPreferences;
  modalOpen: boolean;
  openModal: () => void;
  closeModal: () => void;
  enableNotifications: () => Promise<void>;
  disableNotifications: () => Promise<void>;
  setTopicPreference: (tag: PushTopicTag, enabled: boolean) => void;
}

const PushNotificationsContext =
  createContext<PushNotificationsContextValue | null>(null);

export function usePushNotifications(): PushNotificationsContextValue {
  const ctx = useContext(PushNotificationsContext);
  if (!ctx) {
    throw new Error(
      "usePushNotifications must be used within a OneSignalProvider."
    );
  }
  return ctx;
}

function readStoredTopicPreferences(): PushTopicPreferences {
  if (typeof window === "undefined") {
    return { ...DEFAULT_PUSH_TOPIC_PREFERENCES };
  }
  try {
    const raw = window.localStorage.getItem(PUSH_TOPICS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PUSH_TOPIC_PREFERENCES };
    const parsed = JSON.parse(raw) as Partial<
      Record<PushTopicTag, boolean | string>
    >;
    const next = { ...DEFAULT_PUSH_TOPIC_PREFERENCES };
    for (const def of PUSH_TOPIC_DEFINITIONS) {
      const val = parsed[def.tag];
      if (typeof val === "boolean") {
        next[def.tag] = val;
      } else if (val === "1" || val === "0") {
        next[def.tag] = val === "1";
      }
    }
    return next;
  } catch {
    return { ...DEFAULT_PUSH_TOPIC_PREFERENCES };
  }
}

function writeStoredTopicPreferences(prefs: PushTopicPreferences): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PUSH_TOPICS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors in private browsing.
  }
}

function mergeTagsWithLocal(
  remoteTags: Record<string, string> | undefined,
  localPrefs: PushTopicPreferences,
  pendingEdits: Partial<Record<PushTopicTag, boolean>>
): PushTopicPreferences {
  const merged = { ...localPrefs };
  for (const def of PUSH_TOPIC_DEFINITIONS) {
    const pendingVal = pendingEdits[def.tag];
    if (typeof pendingVal === "boolean") {
      merged[def.tag] = pendingVal;
      continue;
    }
    const remoteVal = remoteTags?.[def.tag];
    if (remoteVal === "1") merged[def.tag] = true;
    if (remoteVal === "0") merged[def.tag] = false;
  }
  return merged;
}

function readBrowserPermission(
  os?: OneSignalInstance | null
): NotificationPermission | "unsupported" {
  if (typeof window === "undefined") return "default";
  if (os?.Notifications.permissionNative) {
    return os.Notifications.permissionNative;
  }
  if (typeof Notification !== "undefined") {
    return Notification.permission;
  }
  return os?.Notifications.permission ? "granted" : "unsupported";
}

// Module-level singleton guard prevents duplicate OneSignal.init() under React 19 StrictMode.
let sharedInitPromise: Promise<OneSignalInstance> | null = null;

function ensureOneSignalInitialized(appId: string): Promise<OneSignalInstance> {
  if (sharedInitPromise) {
    return sharedInitPromise;
  }

  sharedInitPromise = new Promise<OneSignalInstance>((resolve, reject) => {
    window.OneSignalDeferred = window.OneSignalDeferred || [];
    window.OneSignalDeferred.push(async (OneSignal) => {
      try {
        await OneSignal.init({
          appId,
          serviceWorkerPath: "push/onesignal/OneSignalSDKWorker.js",
          serviceWorkerParam: { scope: "/push/onesignal/" },
          notifyButton: { enable: false },
          welcomeNotification: {
            title: "RCCG Mount Zion Parish",
            message:
              "You're subscribed to parish devotionals and service alerts.",
          },
          allowLocalhostAsSecureOrigin: process.env.NODE_ENV !== "production",
        });
        resolve(OneSignal);
      } catch (err) {
        sharedInitPromise = null;
        reject(err);
      }
    });
  });

  return sharedInitPromise;
}

export function OneSignalProvider({ children }: { children: ReactNode }) {
  const { showToast } = useToast();
  const isOnline = useOnlineStatus();
  const appId = getOneSignalPublicAppId();
  const isConfigured = Boolean(appId);

  const [clientReady, setClientReady] = useState(false);
  const [isSupported, setIsSupported] = useState(false);
  const [isIosNeedsInstall, setIsIosNeedsInstall] = useState(false);
  const [isIosStandalone, setIsIosStandalone] = useState(false);
  const [sdkState, setSdkState] = useState<PushSdkState>("idle");
  const [permission, setPermission] = useState<
    NotificationPermission | "unsupported"
  >("default");
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [topics, setTopics] = useState<PushTopicPreferences>(
    DEFAULT_PUSH_TOPIC_PREFERENCES
  );
  const [modalOpen, setModalOpen] = useState(false);

  const oneSignalRef = useRef<OneSignalInstance | null>(null);
  const topicsRef = useRef<PushTopicPreferences>(topics);
  const pendingTopicEditsRef = useRef<Partial<Record<PushTopicTag, boolean>>>(
    {}
  );
  const prevOptedInRef = useRef(false);

  const syncPendingTopicEdits = useCallback(
    (os: OneSignalInstance, tagsFilter?: PushTopicTag[]) => {
      const entries = Object.entries(pendingTopicEditsRef.current) as Array<
        [PushTopicTag, boolean | undefined]
      >;
      const snapshot = entries.filter(
        (entry): entry is [PushTopicTag, boolean] =>
          typeof entry[1] === "boolean" &&
          (!tagsFilter || tagsFilter.includes(entry[0]))
      );
      if (snapshot.length === 0) return;

      const payload: Record<string, string> = {};
      for (const [tag, enabled] of snapshot) {
        payload[tag] = enabled ? "1" : "0";
      }

      os.User.addTags(payload);

      for (const [tag, syncedValue] of snapshot) {
        if (pendingTopicEditsRef.current[tag] === syncedValue) {
          delete pendingTopicEditsRef.current[tag];
        }
      }
    },
    []
  );

  useEffect(() => {
    topicsRef.current = topics;
  }, [topics]);

  useEffect(() => {
    const stored = readStoredTopicPreferences();
    const mergedStored = mergeTagsWithLocal(
      undefined,
      stored,
      pendingTopicEditsRef.current
    );
    setTopics(mergedStored);
    topicsRef.current = mergedStored;

    const standalone = isStandaloneMode();
    const iosDevice = isIosDevice();
    const hasPushApi =
      typeof window !== "undefined" &&
      "serviceWorker" in navigator &&
      "Notification" in window &&
      "PushManager" in window;

    const iosNeedsInstall = iosDevice && !standalone && !("PushManager" in window);
    setIsIosNeedsInstall(iosNeedsInstall);
    setIsIosStandalone(iosDevice && standalone);
    setIsSupported(hasPushApi);
    setPermission(hasPushApi ? Notification.permission : "unsupported");
    setClientReady(true);
  }, []);

  const shouldLoadSdk =
    clientReady &&
    Boolean(appId) &&
    isOnline &&
    isSupported &&
    !isIosNeedsInstall &&
    sdkState !== "error";

  useEffect(() => {
    if (!shouldLoadSdk || !appId) {
      return;
    }

    let cancelled = false;
    setSdkState((prev) => (prev === "ready" ? "ready" : "loading"));

    let boundOs: OneSignalInstance | null = null;
    let subscriptionHandler:
      | ((evt: OneSignalPushSubscriptionChangeEvent) => void)
      | null = null;
    let permissionHandler: ((granted: boolean) => void) | null = null;

    void ensureOneSignalInitialized(appId)
      .then((OneSignal) => {
        if (cancelled) return;
        oneSignalRef.current = OneSignal;
        boundOs = OneSignal;

        const currentOptedIn = Boolean(OneSignal.User.PushSubscription.optedIn);
        prevOptedInRef.current = currentOptedIn;
        setIsSubscribed(currentOptedIn);
        setPermission(readBrowserPermission(OneSignal));

        const merged = mergeTagsWithLocal(
          OneSignal.User.getTags(),
          topicsRef.current,
          pendingTopicEditsRef.current
        );
        setTopics(merged);
        topicsRef.current = merged;
        writeStoredTopicPreferences(merged);
        setSdkState("ready");

        if (
          currentOptedIn &&
          Object.keys(pendingTopicEditsRef.current).length > 0
        ) {
          try {
            syncPendingTopicEdits(OneSignal);
          } catch {
            // Retain pending topic edits for retry when sync becomes available.
          }
        }

        subscriptionHandler = (evt) => {
          const nextOptedIn = Boolean(
            evt?.current?.optedIn ?? OneSignal.User.PushSubscription.optedIn
          );
          const becameOptedIn = nextOptedIn && !prevOptedInRef.current;
          prevOptedInRef.current = nextOptedIn;
          setIsSubscribed(nextOptedIn);
          setPermission(readBrowserPermission(OneSignal));

          if (becameOptedIn) {
            const snapshot = { ...topicsRef.current };
            try {
              OneSignal.User.addTags(serializeTopicPreferences(snapshot));
              for (const def of PUSH_TOPIC_DEFINITIONS) {
                if (pendingTopicEditsRef.current[def.tag] === snapshot[def.tag]) {
                  delete pendingTopicEditsRef.current[def.tag];
                }
              }
            } catch {
              // Keep pending edits intact if OneSignal rejects tag updates synchronously.
            }
          }
        };

        permissionHandler = (granted) => {
          setPermission(granted ? "granted" : readBrowserPermission(OneSignal));
          if (!granted) {
            prevOptedInRef.current = false;
            setIsSubscribed(false);
          }
        };

        OneSignal.User.PushSubscription.addEventListener(
          "change",
          subscriptionHandler
        );
        OneSignal.Notifications.addEventListener(
          "permissionChange",
          permissionHandler
        );
      })
      .catch(() => {
        if (!cancelled) {
          setSdkState("error");
        }
      });

    return () => {
      cancelled = true;
      if (boundOs) {
        if (subscriptionHandler) {
          boundOs.User.PushSubscription.removeEventListener?.(
            "change",
            subscriptionHandler
          );
        }
        if (permissionHandler) {
          boundOs.Notifications.removeEventListener?.(
            "permissionChange",
            permissionHandler
          );
        }
      }
    };
  }, [shouldLoadSdk, appId, syncPendingTopicEdits]);

  const openModal = useCallback(() => setModalOpen(true), []);
  const closeModal = useCallback(() => setModalOpen(false), []);

  const enableNotifications = useCallback(async () => {
    const os = oneSignalRef.current;
    if (!os || sdkState !== "ready") {
      showToast({
        title: "Parish Alerts Unavailable",
        description:
          sdkState === "error"
            ? "Notifications could not connect. Check your network or content blocker settings."
            : "Notification service is still connecting. Please try again in a moment.",
        tone: "error",
      });
      return;
    }

    setIsBusy(true);
    try {
      const currentPerm = readBrowserPermission(os);
      if (currentPerm !== "granted") {
        await os.Notifications.requestPermission();
      }

      const nextPerm = readBrowserPermission(os);
      setPermission(nextPerm);

      if (nextPerm !== "granted") {
        if (nextPerm === "denied") {
          showToast({
            title: "Notifications Blocked",
            description: isIosStandalone
              ? "Open iOS Settings → Notifications → RCCG MZP (if previously allowed), or remove and re-add the Home Screen app if declined on first prompt."
              : "Allow notifications for rccgmzp.com in your browser site settings.",
            tone: "info",
          });
        }
        return;
      }

      // Always invoke optIn() so previously paused (opted-out) members re-subscribe cleanly.
      await os.User.PushSubscription.optIn();
      prevOptedInRef.current = true;
      setIsSubscribed(true);

      const latestTopics = { ...topicsRef.current };
      os.User.addTags(serializeTopicPreferences(latestTopics));
      for (const def of PUSH_TOPIC_DEFINITIONS) {
        if (pendingTopicEditsRef.current[def.tag] === latestTopics[def.tag]) {
          delete pendingTopicEditsRef.current[def.tag];
        }
      }
      writeStoredTopicPreferences(latestTopics);

      showToast({
        title: "Parish Alerts Enabled",
        description:
          "You're subscribed to RCCG Mount Zion Parish alerts for your chosen topics.",
        tone: "success",
      });
    } catch (err) {
      showToast({
        title: "Could Not Enable Alerts",
        description:
          err instanceof Error ? err.message : "Please try again shortly.",
        tone: "error",
      });
    } finally {
      setIsBusy(false);
    }
  }, [isIosStandalone, sdkState, showToast]);

  const disableNotifications = useCallback(async () => {
    const os = oneSignalRef.current;
    if (!os || sdkState !== "ready") return;

    setIsBusy(true);
    try {
      await os.User.PushSubscription.optOut();
      prevOptedInRef.current = false;
      setIsSubscribed(false);
      showToast({
        title: "Parish Alerts Paused",
        description:
          "You can turn Mount Zion Parish notifications back on anytime.",
        tone: "info",
      });
    } catch (err) {
      showToast({
        title: "Could Not Pause Alerts",
        description:
          err instanceof Error ? err.message : "Please try again shortly.",
        tone: "error",
      });
    } finally {
      setIsBusy(false);
    }
  }, [sdkState, showToast]);

  const setTopicPreference = useCallback(
    (tag: PushTopicTag, enabled: boolean) => {
      pendingTopicEditsRef.current[tag] = enabled;

      const nextTopics: PushTopicPreferences = {
        ...topicsRef.current,
        [tag]: enabled,
      };
      topicsRef.current = nextTopics;
      setTopics(nextTopics);
      writeStoredTopicPreferences(nextTopics);

      const os = oneSignalRef.current;
      if (os && sdkState === "ready" && isSubscribed) {
        try {
          syncPendingTopicEdits(os, [tag]);
        } catch {
          showToast({
            title: "Preference Sync Delayed",
            description:
              "Saved locally — reopen Parish Alerts when online to finish syncing.",
            tone: "info",
          });
        }
      }
    },
    [isSubscribed, sdkState, showToast, syncPendingTopicEdits]
  );

  return (
    <PushNotificationsContext.Provider
      value={{
        clientReady,
        isConfigured,
        isOnline,
        isSupported,
        isIosNeedsInstall,
        isIosStandalone,
        sdkState,
        permission,
        isSubscribed,
        isBusy,
        topics,
        modalOpen,
        openModal,
        closeModal,
        enableNotifications,
        disableNotifications,
        setTopicPreference,
      }}
    >
      {children}
      {shouldLoadSdk ? (
        <Script
          src="https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js"
          strategy="afterInteractive"
          onError={() => {
            sharedInitPromise = null;
            setSdkState("error");
          }}
        />
      ) : null}
      <PushPreferencesModal />
    </PushNotificationsContext.Provider>
  );
}
