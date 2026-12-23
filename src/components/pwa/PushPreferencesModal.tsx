"use client";

import {
  Bell,
  BellOff,
  CheckCircle2,
  PlusSquare,
  Share,
  ShieldAlert,
  WifiOff,
} from "lucide-react";
import { usePushNotifications } from "@/components/pwa/OneSignalProvider";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { PUSH_TOPIC_DEFINITIONS } from "@/lib/push/topics";

export function PushPreferencesModal() {
  const {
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
    closeModal,
    enableNotifications,
    disableNotifications,
    setTopicPreference,
  } = usePushNotifications();

  if (!isConfigured) {
    return null;
  }

  const allTopicsMuted = Object.values(topics).every((enabled) => !enabled);

  return (
    <ModalDialog
      open={modalOpen}
      onOpenChange={(open) => {
        if (!open) closeModal();
      }}
      title="Parish Alerts & Notifications"
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-5 text-sm text-[#475569]">
        {isIosNeedsInstall ? (
          <div className="space-y-4">
            <p className="leading-relaxed text-[#0b1d3a]">
              On iPhone and iPad, install the Mount Zion Parish app first to
              receive push notifications:
            </p>
            <ol className="space-y-3">
              <li className="flex items-start gap-3 rounded-xl border border-[#0b1d3a]/15 bg-[#faf9f6] p-3">
                <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-[#0b1d3a] text-xs font-bold text-[#f3e4b2]">
                  1
                </span>
                <div className="space-y-1">
                  <p className="font-semibold text-[#0b1d3a]">
                    Tap Share → Add to Home Screen
                  </p>
                  <p className="flex items-center gap-1.5 text-xs text-[#475569]">
                    <Share aria-hidden="true" className="size-4 text-[#16325c]" />
                    <span>
                      Tap Share in Safari, then choose{" "}
                      <PlusSquare
                        aria-hidden="true"
                        className="inline size-3.5 text-[#16325c]"
                      />{" "}
                      Add to Home Screen.
                    </span>
                  </p>
                </div>
              </li>
              <li className="flex items-start gap-3 rounded-xl border border-[#0b1d3a]/15 bg-[#faf9f6] p-3">
                <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-[#0b1d3a] text-xs font-bold text-[#f3e4b2]">
                  2
                </span>
                <div className="space-y-1">
                  <p className="font-semibold text-[#0b1d3a]">
                    Open the installed RCCG MZP app
                  </p>
                  <p className="text-xs text-[#475569]">
                    Launch the Home Screen app icon and tap Parish Alerts to
                    choose your devotional and service topics.
                  </p>
                </div>
              </li>
            </ol>
          </div>
        ) : !isOnline ? (
          <div className="flex items-start gap-3 rounded-xl border border-[#c59b27]/45 bg-[#faf9f6] p-4">
            <WifiOff aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-[#9a7209]" />
            <div className="space-y-1">
              <p className="font-semibold text-[#0b1d3a]">
                You are currently offline
              </p>
              <p className="text-xs leading-relaxed text-[#475569]">
                Reconnect to the internet to enable alerts or sync notification
                topic preferences.
              </p>
            </div>
          </div>
        ) : !isSupported ? (
          <div className="rounded-xl border border-[#0b1d3a]/15 bg-[#faf9f6] p-4">
            <p className="font-semibold text-[#0b1d3a]">
              Push Notifications Not Supported Here
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[#475569]">
              This browser does not expose the Web Push API. You can still read
              Open Heavens devotionals, sermons, and hymns online and offline at
              rccgmzp.com.
            </p>
          </div>
        ) : sdkState === "error" ? (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-[#8b1e2d]/35 bg-[#8b1e2d]/8 p-4"
          >
            <ShieldAlert
              aria-hidden="true"
              className="mt-0.5 size-5 shrink-0 text-[#8b1e2d]"
            />
            <div className="space-y-1">
              <p className="font-semibold text-[#0b1d3a]">
                Notification Service Blocked or Unreachable
              </p>
              <p className="text-xs leading-relaxed text-[#475569]">
                An ad-blocker, privacy shield, or strict network filter may be
                blocking <code>cdn.onesignal.com</code>. Allow notifications for{" "}
                <strong>rccgmzp.com</strong> and reload the page to subscribe.
              </p>
            </div>
          </div>
        ) : permission === "denied" ? (
          isIosStandalone ? (
            <div className="space-y-3 rounded-xl border border-[#c59b27]/45 bg-[#faf9f6] p-4">
              <div className="flex items-center gap-2 text-[#0b1d3a]">
                <BellOff aria-hidden="true" className="size-5 text-[#8b1e2d]" />
                <p className="font-semibold">
                  Notifications Are Disabled for This Home Screen App
                </p>
              </div>
              <p className="text-xs leading-relaxed text-[#475569]">
                Depending on how notifications were declined on this iPhone or
                iPad:
              </p>
              <ol className="list-decimal space-y-1.5 ps-5 text-xs text-[#0b1d3a]">
                <li>
                  If notifications were previously allowed, open iOS{" "}
                  <strong>Settings → Notifications → RCCG MZP</strong> and turn{" "}
                  <strong>Allow Notifications</strong> back on.
                </li>
                <li>
                  If you tapped Don&apos;t Allow on the initial prompt, remove
                  the <strong>RCCG MZP</strong> icon from your Home Screen,
                  reopen <strong>rccgmzp.com</strong> in Safari, and tap{" "}
                  <strong>Share → Add to Home Screen</strong> to reinstall and
                  re-enable alerts.
                </li>
              </ol>
            </div>
          ) : (
            <div className="space-y-3 rounded-xl border border-[#c59b27]/45 bg-[#faf9f6] p-4">
              <div className="flex items-center gap-2 text-[#0b1d3a]">
                <BellOff aria-hidden="true" className="size-5 text-[#8b1e2d]" />
                <p className="font-semibold">
                  Browser Notifications Are Currently Blocked
                </p>
              </div>
              <p className="text-xs leading-relaxed text-[#475569]">
                You previously blocked notification permissions for this site.
                To turn on Mount Zion Parish alerts:
              </p>
              <ol className="list-decimal space-y-1 ps-5 text-xs text-[#0b1d3a]">
                <li>
                  Open your browser&apos;s site icon or padlock beside the
                  address bar.
                </li>
                <li>
                  Change <strong>Notifications</strong> from Block to{" "}
                  <strong>Allow</strong>.
                </li>
                <li>Reload this page and reopen Parish Alerts.</li>
              </ol>
            </div>
          )
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#0b1d3a]/15 bg-[#faf9f6] p-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Badge
                    tone={isSubscribed ? "gold" : "neutral"}
                    icon={
                      isSubscribed ? (
                        <CheckCircle2 className="size-3.5" />
                      ) : (
                        <Bell className="size-3.5" />
                      )
                    }
                  >
                    {isSubscribed ? "Subscribed" : "Not Subscribed"}
                  </Badge>
                </div>
                <p className="text-xs text-[#475569]">
                  {isSubscribed
                    ? "Alerts are active on this browser."
                    : sdkState === "loading"
                      ? "Connecting to parish notification service..."
                      : "Choose your topics below, then tap Enable Parish Alerts."}
                </p>
              </div>

              {isSubscribed ? (
                <Button
                  variant="secondary"
                  disabled={isBusy || sdkState !== "ready"}
                  onClick={() => void disableNotifications()}
                >
                  <BellOff aria-hidden="true" className="size-4" />
                  <span>{isBusy ? "Updating..." : "Pause All Alerts"}</span>
                </Button>
              ) : (
                <Button
                  variant="gold"
                  disabled={isBusy || sdkState !== "ready"}
                  onClick={() => void enableNotifications()}
                >
                  <Bell aria-hidden="true" className="size-4" />
                  <span>
                    {isBusy
                      ? "Subscribing..."
                      : sdkState === "loading"
                        ? "Connecting..."
                        : "Enable Parish Alerts"}
                  </span>
                </Button>
              )}
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-bold tracking-wide text-[#16325c] uppercase">
                Topic Preferences
              </p>

              <ul className="space-y-2.5">
                {PUSH_TOPIC_DEFINITIONS.map((item) => {
                  const enabled = topics[item.tag];
                  return (
                    <li
                      key={item.tag}
                      className="flex items-center justify-between gap-4 rounded-xl border border-[#0b1d3a]/15 bg-white p-3.5"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#0b1d3a]">
                          {item.label}
                        </p>
                        <p className="text-xs text-[#475569]">
                          {item.description}
                        </p>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={enabled}
                        aria-label={`${item.label} notifications`}
                        onClick={() =>
                          void setTopicPreference(item.tag, !enabled)
                        }
                        className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-bold transition-colors ${
                          enabled
                            ? "border-[#0b1d3a] bg-[#0b1d3a] text-[#f3e4b2]"
                            : "border-[#0b1d3a]/25 bg-[#faf9f6] text-[#475569]"
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`inline-block size-3 rounded-full border ${
                            enabled
                              ? "border-[#f3e4b2] bg-[#c59b27]"
                              : "border-[#475569] bg-transparent"
                          }`}
                        />
                        <span>{enabled ? "On" : "Off"}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>

              {isSubscribed && allTopicsMuted ? (
                <p
                  role="status"
                  className="rounded-lg border border-[#c59b27]/45 bg-[#f3e4b2]/35 px-3 py-2 text-xs text-[#5c4302]"
                >
                  All topic categories are currently muted. Urgent parish-wide
                  announcements may still arrive unless you choose{" "}
                  <strong>Pause All Alerts</strong>.
                </p>
              ) : null}
            </div>
          </div>
        )}

        <div className="flex justify-end border-t border-[#0b1d3a]/10 pt-4">
          <Button variant="secondary" onClick={closeModal}>
            Done
          </Button>
        </div>
      </div>
    </ModalDialog>
  );
}
