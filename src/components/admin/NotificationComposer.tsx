"use client";

import { AlertTriangle, Bell, CheckCircle2, Send, Sparkles } from "lucide-react";
import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  sendBroadcastNotificationAction,
  type BroadcastActionState,
} from "@/app/admin/(dashboard)/notifications/actions";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { useToast } from "@/components/ui/ToastRegion";
import {
  BROADCAST_PRESETS,
  CURATED_PUSH_PATHS,
  PUSH_AUDIENCE_OPTIONS,
  PUSH_BODY_MAX_LENGTH,
  PUSH_TITLE_MAX_LENGTH,
  getAudienceLabel,
  type PushAudience,
} from "@/lib/push/topics";
import { broadcastNotificationSchema } from "@/lib/validators/push";

interface NotificationComposerProps {
  isConfigured: boolean;
  hasAppId: boolean;
  hasRestApiKey: boolean;
}

const CUSTOM_PATH_OPTION = "__custom__";
type ComposerField = "topic" | "title" | "body" | "target_path";

export function NotificationComposer({
  isConfigured,
  hasAppId,
  hasRestApiKey,
}: NotificationComposerProps) {
  const { showToast } = useToast();
  const [state, formAction, isPending] = useActionState<
    BroadcastActionState,
    FormData
  >(sendBroadcastNotificationAction, {});

  const lastToastTimestampRef = useRef<number | undefined>(undefined);

  const [topic, setTopic] = useState<PushAudience>("announcements");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [pathOption, setPathOption] = useState<string>("/");
  const [customPath, setCustomPath] = useState<string>("/sermons");
  const [clientErrors, setClientErrors] = useState<Record<string, string[]>>(
    {}
  );
  const [clientAlert, setClientAlert] = useState<string | null>(null);
  const [clearedServerFields, setClearedServerFields] = useState<{
    timestamp?: number;
    fields: Partial<Record<ComposerField, boolean>>;
  }>({ fields: {} });
  const [dismissedServerBannerTs, setDismissedServerBannerTs] = useState<
    number | undefined
  >(undefined);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const effectiveTargetPath =
    pathOption === CUSTOM_PATH_OPTION ? customPath : pathOption;

  useEffect(() => {
    if (!state.timestamp || lastToastTimestampRef.current === state.timestamp) {
      return;
    }
    lastToastTimestampRef.current = state.timestamp;

    if (state.ok) {
      showToast({
        title: state.warning
          ? state.warning.includes("Audit log error")
            ? "Broadcast Sent — History Log Failed"
            : "Broadcast Processed (0 Subscribers)"
          : "Push Broadcast Sent",
        description: state.message,
        tone: state.warning ? "info" : "success",
      });
    } else if (state.error) {
      showToast({
        title: "Broadcast Failed",
        description: state.error,
        tone: "error",
      });
    }
  }, [state, showToast]);

  function clearFieldError(field: ComposerField) {
    setClientErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    setClientAlert(null);
    setDismissedServerBannerTs(state.timestamp);
    setClearedServerFields((prev) =>
      prev.timestamp === state.timestamp
        ? {
            timestamp: state.timestamp,
            fields: { ...prev.fields, [field]: true },
          }
        : {
            timestamp: state.timestamp,
            fields: { [field]: true },
          }
    );
  }

  function clearAllErrors() {
    setClientErrors({});
    setClientAlert(null);
    setDismissedServerBannerTs(state.timestamp);
    setClearedServerFields({
      timestamp: state.timestamp,
      fields: {
        topic: true,
        title: true,
        body: true,
        target_path: true,
      },
    });
  }

  function applyPreset(presetId: string) {
    const preset = BROADCAST_PRESETS.find((item) => item.id === presetId);
    if (!preset) return;

    setTopic(preset.topic);
    setTitle(preset.title.slice(0, PUSH_TITLE_MAX_LENGTH));
    setBody(preset.body.slice(0, PUSH_BODY_MAX_LENGTH));

    const isCurated = CURATED_PUSH_PATHS.some(
      (item) => item.value === preset.targetPath
    );
    if (isCurated) {
      setPathOption(preset.targetPath);
    } else {
      setPathOption(CUSTOM_PATH_OPTION);
      setCustomPath(preset.targetPath);
    }

    clearAllErrors();
  }

  function handleReviewBeforeSend() {
    clearAllErrors();

    const parsed = broadcastNotificationSchema.safeParse({
      topic,
      title,
      body,
      target_path: effectiveTargetPath,
    });

    if (!parsed.success) {
      setClientAlert("Please fix the highlighted notification fields.");
      setClientErrors(parsed.error.flatten().fieldErrors);
      return;
    }

    setConfirmOpen(true);
  }

  function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isConfigured || isPending) {
      return;
    }
    handleReviewBeforeSend();
  }

  function handleConfirmedSend() {
    if (!isConfigured || isPending) return;
    clearAllErrors();

    const parsed = broadcastNotificationSchema.safeParse({
      topic,
      title,
      body,
      target_path: effectiveTargetPath,
    });

    if (!parsed.success) {
      setConfirmOpen(false);
      setClientAlert("Please fix the highlighted notification fields.");
      setClientErrors(parsed.error.flatten().fieldErrors);
      return;
    }

    setConfirmOpen(false);
    const payload = new FormData();
    payload.set("topic", parsed.data.topic);
    payload.set("title", parsed.data.title);
    payload.set("body", parsed.data.body);
    payload.set("target_path", parsed.data.target_path);

    startTransition(() => {
      formAction(payload);
    });
  }

  const missingEnvLabels: string[] = [];
  if (!hasAppId) missingEnvLabels.push("NEXT_PUBLIC_ONESIGNAL_APP_ID");
  if (!hasRestApiKey) missingEnvLabels.push("ONESIGNAL_REST_API_KEY");

  const activeServerFieldErrors: Record<string, string[] | undefined> =
    clearedServerFields.timestamp === state.timestamp
      ? Object.fromEntries(
          Object.entries(state.fieldErrors ?? {}).filter(
            ([key]) => !clearedServerFields.fields[key as ComposerField]
          )
        )
      : (state.fieldErrors ?? {});

  const fieldErrors: Record<string, string[] | undefined> = {
    ...activeServerFieldErrors,
    ...clientErrors,
  };
  const activeServerBanner =
    dismissedServerBannerTs === state.timestamp ? undefined : state.error;
  const bannerError = clientAlert ?? activeServerBanner;

  return (
    <div className="space-y-6 rounded-2xl border border-[#0b1d3a]/15 bg-white p-6 shadow-xs sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#0b1d3a]/10 pb-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#0b1d3a]">
            Broadcast Composer
          </h2>
          <p className="text-xs text-[#475569]">
            Send instant web push alerts to subscribers or filter by parish
            topic tag.
          </p>
        </div>

        <Badge
          tone={isConfigured ? "gold" : "crimson"}
          icon={
            isConfigured ? (
              <CheckCircle2 className="size-3.5" />
            ) : (
              <AlertTriangle className="size-3.5" />
            )
          }
        >
          {isConfigured
            ? "OneSignal Ready"
            : `Setup Pending (${missingEnvLabels.join(", ")})`}
        </Badge>
      </div>

      {!isConfigured ? (
        <div
          role="status"
          className="rounded-xl border border-[#c59b27]/45 bg-[#f3e4b2]/35 px-4 py-3 text-sm text-[#5c4302]"
        >
          <strong>Configuration Required:</strong> Set{" "}
          <code>{missingEnvLabels.join(" & ")}</code> in your Vercel / local
          environment before broadcasting push notifications.
        </div>
      ) : null}

      <div className="space-y-2">
        <p className="text-xs font-bold tracking-wide text-[#16325c] uppercase">
          Quick Sunday &amp; Midweek Presets
        </p>
        <div className="flex flex-wrap gap-2">
          {BROADCAST_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPreset(preset.id)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#0b1d3a]/20 bg-[#faf9f6] px-3 py-1.5 text-xs font-semibold text-[#0b1d3a] transition-colors hover:bg-[#f2eee6]"
            >
              <Sparkles aria-hidden="true" className="size-3.5 text-[#9a7209]" />
              <span>{preset.label}</span>
            </button>
          ))}
        </div>
      </div>

      {bannerError ? (
        <div
          role="alert"
          className="rounded-lg border border-[#8b1e2d]/35 bg-[#8b1e2d]/10 px-4 py-3 text-sm font-semibold text-[#8b1e2d]"
        >
          {bannerError}
        </div>
      ) : null}

      {state.ok && state.message ? (
        <div
          role="status"
          className="rounded-lg border border-[#c59b27]/45 bg-[#f3e4b2]/35 px-4 py-3 text-sm font-semibold text-[#5c4302]"
        >
          {state.message}
        </div>
      ) : null}

      <form
        onSubmit={handleFormSubmit}
        className="grid gap-6 lg:grid-cols-5"
        noValidate
      >
        <input type="hidden" name="target_path" value={effectiveTargetPath} />

        <div className="space-y-5 lg:col-span-3">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="broadcast-topic"
              className="text-sm font-semibold text-[#0b1d3a]"
            >
              Audience / Topic <span aria-hidden="true">*</span>
            </label>
            <select
              id="broadcast-topic"
              name="topic"
              value={topic}
              onChange={(e) => {
                setTopic(e.target.value as PushAudience);
                clearFieldError("topic");
              }}
              className="min-h-12 w-full rounded-lg border border-[#475569] bg-white px-3.5 py-2.5 text-base text-[#0b1d3a]"
            >
              {PUSH_AUDIENCE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <span className="text-xs text-[#64748b]">
              {
                PUSH_AUDIENCE_OPTIONS.find((item) => item.value === topic)
                  ?.description
              }
            </span>
            {fieldErrors.topic?.[0] ? (
              <p role="alert" className="text-xs font-medium text-[#8b1e2d]">
                {fieldErrors.topic[0]}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="broadcast-title"
                className="text-sm font-semibold text-[#0b1d3a]"
              >
                Notification Title <span aria-hidden="true">*</span>
              </label>
              <span className="text-xs font-medium text-[#64748b] tabular-nums">
                {title.length} / {PUSH_TITLE_MAX_LENGTH}
              </span>
            </div>
            <input
              id="broadcast-title"
              name="title"
              type="text"
              required
              maxLength={PUSH_TITLE_MAX_LENGTH}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                clearFieldError("title");
              }}
              placeholder="e.g. Sunday Worship at Mount Zion Parish"
              className="min-h-12 w-full rounded-lg border border-[#475569] bg-white px-3.5 py-2.5 text-base text-[#0b1d3a]"
            />
            {fieldErrors.title?.[0] ? (
              <p role="alert" className="text-xs font-medium text-[#8b1e2d]">
                {fieldErrors.title[0]}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="broadcast-body"
                className="text-sm font-semibold text-[#0b1d3a]"
              >
                Message Body <span aria-hidden="true">*</span>
              </label>
              <span className="text-xs font-medium text-[#64748b] tabular-nums">
                {body.length} / {PUSH_BODY_MAX_LENGTH}
              </span>
            </div>
            <textarea
              id="broadcast-body"
              name="body"
              rows={3}
              required
              maxLength={PUSH_BODY_MAX_LENGTH}
              value={body}
              onChange={(e) => {
                setBody(e.target.value);
                clearFieldError("body");
              }}
              placeholder="Write a concise, clear alert for parishioners..."
              className="w-full rounded-lg border border-[#475569] bg-white px-3.5 py-2.5 text-sm leading-relaxed text-[#0b1d3a]"
            />
            {fieldErrors.body?.[0] ? (
              <p role="alert" className="text-xs font-medium text-[#8b1e2d]">
                {fieldErrors.body[0]}
              </p>
            ) : null}
          </div>

          <div className="space-y-3">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="broadcast-path-select"
                className="text-sm font-semibold text-[#0b1d3a]"
              >
                Destination Page on Click <span aria-hidden="true">*</span>
              </label>
              <select
                id="broadcast-path-select"
                value={pathOption}
                onChange={(e) => {
                  setPathOption(e.target.value);
                  clearFieldError("target_path");
                }}
                className="min-h-12 w-full rounded-lg border border-[#475569] bg-white px-3.5 py-2.5 text-base text-[#0b1d3a]"
              >
                {CURATED_PUSH_PATHS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
                <option value={CUSTOM_PATH_OPTION}>
                  Custom same-origin path...
                </option>
              </select>
            </div>

            {pathOption === CUSTOM_PATH_OPTION ? (
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="broadcast-custom-path"
                  className="text-xs font-semibold text-[#0b1d3a]"
                >
                  Custom Parish Path (must start with /)
                </label>
                <input
                  id="broadcast-custom-path"
                  type="text"
                  value={customPath}
                  onChange={(e) => {
                    setCustomPath(e.target.value);
                    clearFieldError("target_path");
                  }}
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="/sermons/walking-in-grace"
                  className="min-h-11 w-full rounded-lg border border-[#475569] bg-white px-3.5 py-2 text-sm text-[#0b1d3a]"
                />
              </div>
            ) : null}

            {fieldErrors.target_path?.[0] ? (
              <p role="alert" className="text-xs font-medium text-[#8b1e2d]">
                {fieldErrors.target_path[0]}
              </p>
            ) : null}
          </div>

          <div className="pt-2">
            <Button
              type="submit"
              size="lg"
              disabled={!isConfigured || isPending}
            >
              <Send aria-hidden="true" className="size-4" />
              <span>
                {isPending ? "Sending Alert..." : "Review & Send Alert"}
              </span>
            </Button>
          </div>
        </div>

        <div className="space-y-3 rounded-xl border border-[#0b1d3a]/15 bg-[#faf9f6] p-5 lg:col-span-2">
          <p className="text-xs font-bold tracking-wide text-[#16325c] uppercase">
            Device Notification Preview
          </p>

          <div className="rounded-xl border border-[#0b1d3a]/15 bg-white p-4 shadow-sm">
            <div className="flex items-start gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/icons/icon-192.png"
                alt=""
                className="size-10 shrink-0 rounded-lg border border-[#0b1d3a]/10 object-cover"
              />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center justify-between gap-2 text-[11px] text-[#64748b]">
                  <span className="font-semibold text-[#0b1d3a]">
                    RCCG Mount Zion Parish
                  </span>
                  <span>now</span>
                </div>
                <p className="text-sm font-bold text-[#0b1d3a]">
                  {title.trim() || "Notification Title Preview"}
                </p>
                <p className="text-xs leading-relaxed text-[#475569]">
                  {body.trim() ||
                    "Your push message preview will appear here as you type."}
                </p>
                <p className="truncate pt-1 text-[11px] font-medium text-[#9a7209]">
                  rccgmzp.com{effectiveTargetPath || "/"}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-1.5 rounded-lg border border-[#0b1d3a]/10 bg-white px-3.5 py-3 text-xs text-[#475569]">
            <div className="flex items-center gap-2 font-semibold text-[#0b1d3a]">
              <Bell aria-hidden="true" className="size-3.5 text-[#9a7209]" />
              <span>Target Audience: {getAudienceLabel(topic)}</span>
            </div>
            <p>
              {topic === "all"
                ? "Delivered to all devices in Total Subscriptions."
                : `Filtered strictly to members opted into ${getAudienceLabel(topic)}.`}
            </p>
          </div>
        </div>
      </form>

      <ModalDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Confirm Push Broadcast"
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-4 text-sm text-[#475569]">
          <p className="text-[#0b1d3a]">
            Review these details before sending this notification to subscribed
            parish devices:
          </p>

          <dl className="space-y-2.5 rounded-xl border border-[#0b1d3a]/15 bg-[#faf9f6] p-4 text-xs">
            <div>
              <dt className="font-bold text-[#16325c] uppercase">Audience</dt>
              <dd className="mt-0.5 text-sm font-semibold text-[#0b1d3a]">
                {getAudienceLabel(topic)}
              </dd>
            </div>
            <div>
              <dt className="font-bold text-[#16325c] uppercase">Title</dt>
              <dd className="mt-0.5 text-sm font-semibold text-[#0b1d3a]">
                {title.trim()}
              </dd>
            </div>
            <div>
              <dt className="font-bold text-[#16325c] uppercase">Message</dt>
              <dd className="mt-0.5 text-sm text-[#0b1d3a]">{body.trim()}</dd>
            </div>
            <div>
              <dt className="font-bold text-[#16325c] uppercase">
                Destination Link
              </dt>
              <dd className="mt-0.5 font-mono text-xs text-[#9a7209]">
                https://rccgmzp.com{effectiveTargetPath}
              </dd>
            </div>
          </dl>

          <div className="flex flex-wrap justify-end gap-2.5 pt-2">
            <Button variant="secondary" onClick={() => setConfirmOpen(false)}>
              Back to Edit
            </Button>
            <Button
              variant="primary"
              disabled={isPending}
              onClick={handleConfirmedSend}
            >
              <Send aria-hidden="true" className="size-4" />
              <span>Confirm &amp; Send Now</span>
            </Button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}
