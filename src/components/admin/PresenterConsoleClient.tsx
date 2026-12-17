"use client";

import type { RealtimeChannel } from "@supabase/supabase-js";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  ExternalLink,
  Eye,
  Keyboard,
  Languages,
  ListMusic,
  Megaphone,
  Monitor,
  Plus,
  QrCode,
  Radio,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ProjectionStage } from "@/components/projection/ProjectionStage";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { normalizeSearchText, normalizeYorubaDisplay } from "@/lib/hymns/text";
import {
  applyConflictedProjectionDiff,
  getNextSlidePosition,
  getPrevSlidePosition,
  PROJECTION_BROADCAST_EVENT,
  resolveHymnLanguageContent,
  type ProjectionBroadcastPayload,
} from "@/lib/projection/channel";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type {
  FontScale,
  HymnPublicRecord,
  LiveProjectionSnapshot,
  ProjectionLanguage,
  ProjectionMode,
  QrOverlayType,
} from "@/types/database";

interface PresenterConsoleClientProps {
  initialState: LiveProjectionSnapshot;
  hymns: HymnPublicRecord[];
  channelTopic: string;
  obsPath: string;
  showProductionSecretReminder: boolean;
  siteUrl: string;
}

const QR_SEQUENCE: ReadonlyArray<QrOverlayType> = [
  "none",
  "hymns",
  "give",
  "testimonies",
];

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

export function PresenterConsoleClient({
  initialState,
  hymns,
  channelTopic,
  obsPath,
  showProductionSecretReminder,
  siteUrl,
}: PresenterConsoleClientProps) {
  const [state, setState] = useState<LiveProjectionSnapshot>(initialState);
  const [searchQuery, setSearchQuery] = useState("");
  const [noticeOpen, setNoticeOpen] = useState(
    initialState.slide_type === "notice"
  );
  const [noticeHeading, setNoticeHeading] = useState(
    initialState.custom_notice?.heading ?? "Welcome to RCCG Mount Zion Parish"
  );
  const [noticeBody, setNoticeBody] = useState(
    initialState.custom_notice?.body ??
      "The Lord is good and His mercy endures forever."
  );
  const [noticeReference, setNoticeReference] = useState(
    initialState.custom_notice?.reference ?? "Psalm 136:1"
  );
  const [wsStatus, setWsStatus] = useState<"connecting" | "connected" | "offline">(
    "connecting"
  );
  const [persistError, setPersistError] = useState<string | null>(null);
  const [conflictedChange, setConflictedChange] = useState<{
    base: LiveProjectionSnapshot;
    pending: LiveProjectionSnapshot;
  } | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const stateRef = useRef<LiveProjectionSnapshot>(initialState);
  const revisionRef = useRef<number>(initialState.revision);
  const lastAckedRevisionRef = useRef<number>(initialState.revision);
  const lastAckedStateRef = useRef<LiveProjectionSnapshot>(initialState);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const persistTimerRef = useRef<number | null>(null);
  const latestPendingStateRef = useRef<LiveProjectionSnapshot | null>(null);

  const hymnMap = useMemo(() => {
    const map = new Map<number, HymnPublicRecord>();
    for (const h of hymns) {
      map.set(h.hymn_number, h);
    }
    return map;
  }, [hymns]);

  const activeHymn =
    state.active_hymn_number != null
      ? hymnMap.get(state.active_hymn_number) ?? null
      : null;

  const resolvedContent = useMemo(() => {
    if (!activeHymn) return null;
    return resolveHymnLanguageContent(activeHymn, state.language);
  }, [activeHymn, state.language]);

  const flushPersist = useCallback(async (payloadState: LiveProjectionSnapshot) => {
    try {
      const response = await fetch("/api/admin/presenter/state", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: payloadState.mode,
          active_hymn_number: payloadState.active_hymn_number,
          language: payloadState.language,
          slide_type: payloadState.slide_type,
          stanza_index: payloadState.stanza_index,
          custom_notice: payloadState.custom_notice,
          qr_overlay: payloadState.qr_overlay,
          font_scale: payloadState.font_scale,
          queue: payloadState.queue,
          revision: payloadState.revision,
        }),
        keepalive: true,
      });

      if (!response.ok) {
        const json = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        setPersistError(json.error ?? "Failed to save projection state.");
        return;
      }

      const json = (await response.json().catch(() => null)) as {
        stale?: boolean;
        state?: LiveProjectionSnapshot;
        error?: string;
      } | null;

      if (!json || typeof json.stale !== "boolean") {
        setPersistError("Unexpected response while saving projection state.");
        return;
      }

      if (json.stale) {
        if (json.state) {
          if (
            payloadState.revision < lastAckedRevisionRef.current &&
            json.state.revision <= lastAckedRevisionRef.current
          ) {
            return;
          }

          const preserved =
            latestPendingStateRef.current ??
            (payloadState.revision < revisionRef.current
              ? stateRef.current
              : payloadState);

          if (persistTimerRef.current !== null) {
            window.clearTimeout(persistTimerRef.current);
            persistTimerRef.current = null;
          }
          latestPendingStateRef.current = null;

          const baseSnapshot = lastAckedStateRef.current;
          lastAckedRevisionRef.current = Math.max(
            lastAckedRevisionRef.current,
            json.state.revision
          );
          lastAckedStateRef.current = json.state;
          revisionRef.current = json.state.revision;
          stateRef.current = json.state;
          setState(json.state);
          setConflictedChange((existing) =>
            existing
              ? {
                  base: existing.base,
                  pending: applyConflictedProjectionDiff(
                    existing.pending,
                    baseSnapshot,
                    preserved
                  ),
                }
              : { base: baseSnapshot, pending: preserved }
          );
          setPersistError(
            `Projection updated by another session (Rev #${json.state.revision}). Synced to live state; your pending change is preserved below.`
          );
        } else {
          setPersistError("Projection state conflict detected; reload to sync.");
        }
        return;
      }

      const ackRevision = json.state?.revision ?? payloadState.revision;
      if (ackRevision >= lastAckedRevisionRef.current) {
        lastAckedRevisionRef.current = ackRevision;
        lastAckedStateRef.current = json.state ?? payloadState;
      }
      if (payloadState.revision >= revisionRef.current) {
        setPersistError(null);
      }
    } catch {
      setPersistError("Network issue saving projection state.");
    }
  }, []);

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    const channel = supabase.channel(channelTopic, {
      config: {
        broadcast: { ack: false, self: false },
      },
    });

    channelRef.current = channel;
    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") {
        setWsStatus("connected");
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        setWsStatus("offline");
      } else {
        setWsStatus("connecting");
      }
    });

    return () => {
      if (persistTimerRef.current !== null) {
        window.clearTimeout(persistTimerRef.current);
        persistTimerRef.current = null;
        if (latestPendingStateRef.current) {
          void flushPersist(latestPendingStateRef.current);
        }
      }
      channelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [channelTopic, flushPersist]);

  const commitStateChange = useCallback(
    (
      updater: (prev: LiveProjectionSnapshot) => LiveProjectionSnapshot,
      immediatePersist = false
    ) => {
      revisionRef.current += 1;
      const nextRevision = revisionRef.current;
      const prev = stateRef.current;
      const updated = {
        ...updater(prev),
        revision: nextRevision,
        updated_at: new Date().toISOString(),
      };

      stateRef.current = updated;
      setState(updated);

      const targetHymn =
        updated.active_hymn_number != null
          ? hymnMap.get(updated.active_hymn_number) ?? null
          : null;

      const broadcastPayload: ProjectionBroadcastPayload = {
        state: updated,
        activeHymn: targetHymn,
      };

      if (channelRef.current) {
        void channelRef.current.send({
          type: "broadcast",
          event: PROJECTION_BROADCAST_EVENT,
          payload: broadcastPayload,
        });
      }

      latestPendingStateRef.current = updated;
      if (persistTimerRef.current !== null) {
        window.clearTimeout(persistTimerRef.current);
        persistTimerRef.current = null;
      }

      if (immediatePersist) {
        latestPendingStateRef.current = null;
        void flushPersist(updated);
      } else {
        persistTimerRef.current = window.setTimeout(() => {
          persistTimerRef.current = null;
          const pending = latestPendingStateRef.current;
          latestPendingStateRef.current = null;
          if (pending) {
            void flushPersist(pending);
          }
        }, 150);
      }
    },
    [flushPersist, hymnMap]
  );

  const handleNextSlide = useCallback(() => {
    const current = stateRef.current;
    const hymn =
      current.active_hymn_number != null
        ? hymnMap.get(current.active_hymn_number) ?? null
        : null;
    if (!hymn) return;

    const content = resolveHymnLanguageContent(hymn, current.language);
    const nextPos = getNextSlidePosition(
      { slide_type: current.slide_type, stanza_index: current.stanza_index },
      content.stanzas.length,
      Boolean(content.chorus?.length)
    );

    commitStateChange((prev) => ({
      ...prev,
      slide_type: nextPos.slide_type,
      stanza_index: nextPos.stanza_index,
      mode:
        prev.mode === "logo" || prev.mode === "blank"
          ? "fullscreen"
          : prev.mode,
    }));
  }, [commitStateChange, hymnMap]);

  const handlePrevSlide = useCallback(() => {
    const current = stateRef.current;
    const hymn =
      current.active_hymn_number != null
        ? hymnMap.get(current.active_hymn_number) ?? null
        : null;
    if (!hymn) return;

    const content = resolveHymnLanguageContent(hymn, current.language);
    const prevPos = getPrevSlidePosition(
      { slide_type: current.slide_type, stanza_index: current.stanza_index },
      content.stanzas.length,
      Boolean(content.chorus?.length)
    );

    commitStateChange((prev) => ({
      ...prev,
      slide_type: prevPos.slide_type,
      stanza_index: prevPos.stanza_index,
    }));
  }, [commitStateChange, hymnMap]);

  const handleJumpChorus = useCallback(() => {
    const current = stateRef.current;
    const hymn =
      current.active_hymn_number != null
        ? hymnMap.get(current.active_hymn_number) ?? null
        : null;
    if (!hymn) return;

    const content = resolveHymnLanguageContent(hymn, current.language);
    if (!content.chorus?.length) return;

    commitStateChange((prev) => ({
      ...prev,
      slide_type: "chorus",
      mode:
        prev.mode === "logo" || prev.mode === "blank"
          ? "fullscreen"
          : prev.mode,
    }));
  }, [commitStateChange, hymnMap]);

  // Media Desk Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isEditableElement(event.target)) return;

      const key = event.key;
      if (key === "ArrowRight" || key === " ") {
        event.preventDefault();
        handleNextSlide();
      } else if (key === "ArrowLeft") {
        event.preventDefault();
        handlePrevSlide();
      } else if (key === "c" || key === "C") {
        event.preventDefault();
        handleJumpChorus();
      } else if (key === "l" || key === "L") {
        event.preventDefault();
        commitStateChange((prev) => ({ ...prev, mode: "logo" }), true);
      } else if (key === "b" || key === "B") {
        event.preventDefault();
        commitStateChange((prev) => ({ ...prev, mode: "blank" }), true);
      } else if (key === "m" || key === "M") {
        event.preventDefault();
        commitStateChange(
          (prev) => ({
            ...prev,
            mode: prev.mode === "lower_third" ? "fullscreen" : "lower_third",
          }),
          true
        );
      } else if (key === "e" || key === "E") {
        event.preventDefault();
        commitStateChange((prev) => ({ ...prev, language: "en" }));
      } else if (key === "y" || key === "Y") {
        event.preventDefault();
        commitStateChange((prev) => ({ ...prev, language: "yo" }));
      } else if (key === "q" || key === "Q") {
        event.preventDefault();
        commitStateChange((prev) => {
          const idx = QR_SEQUENCE.indexOf(prev.qr_overlay);
          const nextQr = QR_SEQUENCE[(idx + 1) % QR_SEQUENCE.length] ?? "none";
          return { ...prev, qr_overlay: nextQr };
        }, true);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [commitStateChange, handleJumpChorus, handleNextSlide, handlePrevSlide]);

  const filteredSearchHymns = useMemo(() => {
    const q = normalizeSearchText(searchQuery);
    const list = !q
      ? hymns
      : hymns.filter((h) => {
          const hay = normalizeSearchText(
            `${h.hymn_number} ${h.title_en} ${h.title_yo ?? ""}`
          );
          return hay.includes(q);
        });
    return list.slice(0, 20);
  }, [hymns, searchQuery]);

  function loadHymnLive(hymnNumber: number) {
    commitStateChange(
      (prev) => ({
        ...prev,
        active_hymn_number: hymnNumber,
        slide_type: "title",
        stanza_index: 0,
        mode:
          prev.mode === "logo" || prev.mode === "blank"
            ? "fullscreen"
            : prev.mode,
      }),
      true
    );
  }

  function addToQueue(hymnNumber: number) {
    commitStateChange(
      (prev) => ({
        ...prev,
        queue: prev.queue.includes(hymnNumber)
          ? prev.queue
          : [...prev.queue, hymnNumber],
      }),
      true
    );
  }

  function moveQueueItem(index: number, delta: -1 | 1) {
    commitStateChange((prev) => {
      const targetIndex = index + delta;
      if (targetIndex < 0 || targetIndex >= prev.queue.length) return prev;
      const nextQueue = [...prev.queue];
      const [moved] = nextQueue.splice(index, 1);
      if (moved === undefined) return prev;
      nextQueue.splice(targetIndex, 0, moved);
      return { ...prev, queue: nextQueue };
    }, true);
  }

  function removeFromQueue(hymnNumber: number) {
    commitStateChange(
      (prev) => ({
        ...prev,
        queue: prev.queue.filter((n) => n !== hymnNumber),
      }),
      true
    );
  }

  function projectCustomNotice(event: React.FormEvent) {
    event.preventDefault();
    const heading = noticeHeading.trim();
    const body = noticeBody.trim();
    if (!heading || !body) return;

    commitStateChange(
      (prev) => ({
        ...prev,
        slide_type: "notice",
        custom_notice: {
          heading,
          body,
          reference: noticeReference.trim() || null,
        },
        mode:
          prev.mode === "logo" || prev.mode === "blank"
            ? "fullscreen"
            : prev.mode,
      }),
      true
    );
  }

  async function handleCopyObsUrl() {
    const fullUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}${obsPath}`
        : `${siteUrl}${obsPath}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // Ignore clipboard failures.
    }
  }

  return (
    <div className="space-y-5">
      {showProductionSecretReminder ? (
        <div
          role="note"
          className="rounded-xl border border-[#c59b27]/50 bg-[#f3e4b2]/35 px-4 py-2.5 text-xs text-[#5c4302]"
        >
          <strong>Optional Production Tip:</strong> Set{" "}
          <code>PROJECTION_CHANNEL_SECRET</code> in Vercel environment variables
          to restrict OBS Broadcast topics with a private URL key.
        </div>
      ) : null}

      {persistError || conflictedChange ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#8b1e2d]/30 bg-[#8b1e2d]/10 px-4 py-2.5 text-xs font-semibold text-[#8b1e2d]"
        >
          <span>
            {persistError ??
              "An earlier projection change conflicted with another session and is preserved below."}
          </span>
          {conflictedChange ? (
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="md"
                onClick={() => {
                  const conflict = conflictedChange;
                  setConflictedChange(null);
                  setPersistError(null);
                  commitStateChange(
                    (prev) =>
                      applyConflictedProjectionDiff(
                        prev,
                        conflict.base,
                        conflict.pending
                      ),
                    true
                  );
                }}
                className="min-h-8 px-3 py-1 text-xs"
              >
                Re-apply My Change
              </Button>
              <Button
                variant="secondary"
                size="md"
                onClick={() => {
                  setConflictedChange(null);
                  setPersistError(null);
                }}
                className="min-h-8 px-3 py-1 text-xs"
              >
                Dismiss
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Top Live Control Strip */}
      <Card className="sticky top-[116px] z-20 space-y-3 border-[#c59b27]/45 bg-white/95 p-4 shadow-md backdrop-blur">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              tone={wsStatus === "connected" ? "navy" : "crimson"}
              icon={<Radio className="size-3.5" />}
            >
              {wsStatus === "connected"
                ? "Realtime Broadcast Active"
                : wsStatus === "connecting"
                  ? "Connecting Broadcast..."
                  : "Broadcast Reconnecting"}
            </Badge>
            <Badge tone="neutral">Rev #{state.revision}</Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="md"
              onClick={() => void handleCopyObsUrl()}
              className="min-h-9 px-3 py-1.5 text-xs"
            >
              {copiedUrl ? (
                <Check aria-hidden="true" className="size-3.5 text-[#15803d]" />
              ) : (
                <Copy aria-hidden="true" className="size-3.5" />
              )}
              <span>{copiedUrl ? "OBS URL Copied" : "Copy OBS URL"}</span>
            </Button>

            <a
              href={obsPath}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#0b1d3a] px-3.5 py-1.5 text-xs font-bold text-[#f3e4b2] hover:bg-[#16325c]"
            >
              <Monitor aria-hidden="true" className="size-3.5" />
              <span>Open OBS Screen</span>
              <ExternalLink aria-hidden="true" className="size-3" />
            </a>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 border-t border-[#0b1d3a]/10 pt-3">
          {/* Mode Switcher */}
          <div
            role="group"
            aria-label="Projection mode"
            className="flex flex-wrap items-center gap-1 rounded-xl border border-[#0b1d3a]/15 bg-[#faf9f6] p-1"
          >
            {(
              [
                { id: "fullscreen", label: "Full-Screen" },
                { id: "lower_third", label: "Lower-Third" },
                { id: "logo", label: "Logo (L)" },
                { id: "blank", label: "Blackout (B)" },
              ] as ReadonlyArray<{ id: ProjectionMode; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={state.mode === opt.id}
                onClick={() =>
                  commitStateChange((prev) => ({ ...prev, mode: opt.id }), true)
                }
                className={`min-h-9 rounded-lg px-3 py-1 text-xs font-bold transition ${
                  state.mode === opt.id
                    ? opt.id === "blank"
                      ? "bg-black text-[#f3e4b2]"
                      : "bg-[#0b1d3a] text-[#f3e4b2]"
                    : "text-[#0b1d3a] hover:bg-white"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Language Switcher */}
          <div
            role="group"
            aria-label="Projection language"
            className="flex items-center gap-1 rounded-xl border border-[#0b1d3a]/15 bg-[#faf9f6] p-1"
          >
            {(
              [
                { id: "en", label: "EN" },
                { id: "yo", label: "YO" },
              ] as ReadonlyArray<{ id: ProjectionLanguage; label: string }>
            ).map((lang) => (
              <button
                key={lang.id}
                type="button"
                aria-pressed={state.language === lang.id}
                onClick={() =>
                  commitStateChange((prev) => ({ ...prev, language: lang.id }))
                }
                className={`inline-flex min-h-9 items-center gap-1 rounded-lg px-3 py-1 text-xs font-bold ${
                  state.language === lang.id
                    ? "bg-[#c59b27] text-[#0b1d3a]"
                    : "text-[#0b1d3a] hover:bg-white"
                }`}
              >
                <Languages aria-hidden="true" className="size-3.5" />
                <span>{lang.label}</span>
              </button>
            ))}
          </div>

          {/* Font Scale */}
          <div
            role="group"
            aria-label="Projection font scale"
            className="flex items-center gap-1 rounded-xl border border-[#0b1d3a]/15 bg-[#faf9f6] p-1"
          >
            {(
              [
                { id: "normal", label: "Normal" },
                { id: "large", label: "Large" },
                { id: "xlarge", label: "XL" },
              ] as ReadonlyArray<{ id: FontScale; label: string }>
            ).map((scale) => (
              <button
                key={scale.id}
                type="button"
                aria-pressed={state.font_scale === scale.id}
                onClick={() =>
                  commitStateChange(
                    (prev) => ({ ...prev, font_scale: scale.id }),
                    true
                  )
                }
                className={`min-h-9 rounded-lg px-2.5 py-1 text-xs font-bold ${
                  state.font_scale === scale.id
                    ? "bg-[#0b1d3a] text-[#f3e4b2]"
                    : "text-[#0b1d3a] hover:bg-white"
                }`}
              >
                {scale.label}
              </button>
            ))}
          </div>

          {/* QR Overlay Selector */}
          <div
            role="group"
            aria-label="QR code overlay"
            className="flex flex-wrap items-center gap-1 rounded-xl border border-[#0b1d3a]/15 bg-[#faf9f6] p-1"
          >
            <span className="inline-flex items-center gap-1 px-2 text-xs font-semibold text-[#475569]">
              <QrCode aria-hidden="true" className="size-3.5" />
              <span>QR:</span>
            </span>
            {(
              [
                { id: "none", label: "Off" },
                { id: "hymns", label: "Hymns" },
                { id: "give", label: "Give" },
                { id: "testimonies", label: "Testimonies" },
              ] as ReadonlyArray<{ id: QrOverlayType; label: string }>
            ).map((qr) => (
              <button
                key={qr.id}
                type="button"
                aria-pressed={state.qr_overlay === qr.id}
                onClick={() =>
                  commitStateChange(
                    (prev) => ({ ...prev, qr_overlay: qr.id }),
                    true
                  )
                }
                className={`min-h-9 rounded-lg px-2.5 py-1 text-xs font-bold ${
                  state.qr_overlay === qr.id
                    ? "bg-[#0b1d3a] text-[#f3e4b2]"
                    : "text-[#0b1d3a] hover:bg-white"
                }`}
              >
                {qr.label}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {/* 3-Zone Workspace Grid */}
      <div className="grid gap-5 lg:grid-cols-[310px_1fr_340px]">
        {/* Left Column: Sunday Service Queue & Quick Hymn Search */}
        <div className="space-y-4">
          <Card className="space-y-3 p-4">
            <h2 className="flex items-center gap-2 font-display text-xl font-bold text-[#0b1d3a]">
              <ListMusic aria-hidden="true" className="size-5 text-[#9a7209]" />
              <span>Sunday Queue ({state.queue.length})</span>
            </h2>

            {state.queue.length === 0 ? (
              <p className="text-xs leading-relaxed text-[#475569]">
                Search hymns below and click <strong>+ Queue</strong> to
                pre-load your Sunday worship order.
              </p>
            ) : (
              <ul className="space-y-2">
                {state.queue.map((num, idx) => {
                  const h = hymnMap.get(num);
                  const isLive = state.active_hymn_number === num;
                  return (
                    <li
                      key={num}
                      className={`rounded-xl border p-2.5 transition ${
                        isLive
                          ? "border-[#c59b27] bg-[#0b1d3a] text-white"
                          : "border-[#0b1d3a]/15 bg-[#faf9f6] text-[#0b1d3a]"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => loadHymnLive(num)}
                          className="min-w-0 flex-1 text-start"
                        >
                          <p className="text-xs font-bold">
                            #{num} · {h?.title_en ?? "Hymn not found"}
                          </p>
                          {h?.title_yo ? (
                            <p
                              className={`truncate text-[11px] ${
                                isLive ? "text-[#f3e4b2]" : "text-[#475569]"
                              }`}
                            >
                              {normalizeYorubaDisplay(h.title_yo)}
                            </p>
                          ) : null}
                        </button>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => moveQueueItem(idx, -1)}
                            disabled={idx === 0}
                            aria-label={`Move Hymn #${num} up`}
                            className="inline-flex size-7 items-center justify-center rounded border border-current/20 disabled:opacity-30"
                          >
                            <ArrowUp aria-hidden="true" className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveQueueItem(idx, 1)}
                            disabled={idx === state.queue.length - 1}
                            aria-label={`Move Hymn #${num} down`}
                            className="inline-flex size-7 items-center justify-center rounded border border-current/20 disabled:opacity-30"
                          >
                            <ArrowDown aria-hidden="true" className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeFromQueue(num)}
                            aria-label={`Remove Hymn #${num} from queue`}
                            className="inline-flex size-7 items-center justify-center rounded border border-current/20 hover:bg-[#8b1e2d] hover:text-white"
                          >
                            <Trash2 aria-hidden="true" className="size-3.5" />
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Card className="space-y-3 p-4">
            <h2 className="font-display text-xl font-bold text-[#0b1d3a]">
              Find Hymn
            </h2>
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#475569]"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Number or title..."
                aria-label="Search hymns for presenter"
                className="min-h-10 w-full rounded-lg border border-[#475569] bg-white py-1.5 pr-3 pl-9 text-sm text-[#0b1d3a]"
              />
            </div>

            <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
              {filteredSearchHymns.map((h) => (
                <div
                  key={h.hymn_number}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#0b1d3a]/12 bg-[#faf9f6] p-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-[#0b1d3a]">
                      #{h.hymn_number} · {h.title_en}
                    </p>
                    {h.title_yo ? (
                      <p className="truncate text-[11px] text-[#475569]">
                        {normalizeYorubaDisplay(h.title_yo)}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => addToQueue(h.hymn_number)}
                      title="Add to Sunday Queue"
                      className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[#0b1d3a]/20 bg-white px-2 py-1 text-[11px] font-semibold text-[#0b1d3a] hover:bg-[#f2eee6]"
                    >
                      <Plus aria-hidden="true" className="size-3" />
                      <span>Queue</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => loadHymnLive(h.hymn_number)}
                      className="inline-flex min-h-8 items-center rounded-lg bg-[#0b1d3a] px-2.5 py-1 text-[11px] font-bold text-[#f3e4b2] hover:bg-[#16325c]"
                    >
                      Live
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>

        {/* Center Column: Slide Deck Grid & Custom Notice */}
        <div className="space-y-4">
          <Card className="space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#0b1d3a]">
                  {activeHymn
                    ? `Hymn #${activeHymn.hymn_number} — ${resolvedContent?.title ?? activeHymn.title_en}`
                    : "No Active Hymn Selected"}
                </h2>
                {resolvedContent?.fallbackToEnglish ? (
                  <p className="mt-1 text-xs font-semibold text-[#9a7209]">
                    Yorùbá lyrics not yet added for Hymn #
                    {activeHymn?.hymn_number} — displaying English safely on
                    sanctuary screens.
                  </p>
                ) : null}
              </div>

              {activeHymn ? (
                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={handlePrevSlide}
                    className="min-h-10 px-3 text-xs"
                  >
                    ← Prev
                  </Button>
                  <Button
                    variant="gold"
                    size="md"
                    onClick={handleNextSlide}
                    className="min-h-10 px-3 text-xs"
                  >
                    Next →
                  </Button>
                </div>
              ) : null}
            </div>

            {activeHymn && resolvedContent ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {/* Title Slide Card */}
                <button
                  type="button"
                  onClick={() =>
                    commitStateChange((prev) => ({
                      ...prev,
                      slide_type: "title",
                      stanza_index: 0,
                      mode:
                        prev.mode === "logo" || prev.mode === "blank"
                          ? "fullscreen"
                          : prev.mode,
                    }))
                  }
                  className={`rounded-xl border p-4 text-start transition ${
                    state.slide_type === "title"
                      ? "border-[#c59b27] bg-[#0b1d3a] text-white ring-2 ring-[#c59b27]"
                      : "border-[#0b1d3a]/15 bg-[#faf9f6] text-[#0b1d3a] hover:border-[#0b1d3a]/40"
                  }`}
                >
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="text-xs font-bold tracking-wider uppercase">
                      Title Slide
                    </span>
                    {state.slide_type === "title" ? (
                      <Badge tone="gold">ON AIR</Badge>
                    ) : null}
                  </div>
                  <p className="font-display text-lg font-bold">
                    {resolvedContent.effectiveLanguage === "yo"
                      ? normalizeYorubaDisplay(resolvedContent.title)
                      : resolvedContent.title}
                  </p>
                </button>

                {/* Chorus Card */}
                {resolvedContent.chorus && resolvedContent.chorus.length > 0 ? (
                  <button
                    type="button"
                    onClick={handleJumpChorus}
                    className={`rounded-xl border p-4 text-start transition ${
                      state.slide_type === "chorus"
                        ? "border-[#c59b27] bg-[#0b1d3a] text-white ring-2 ring-[#c59b27]"
                        : "border-[#c59b27]/40 bg-[#f3e4b2]/25 text-[#0b1d3a] hover:border-[#c59b27]"
                    }`}
                  >
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="text-xs font-bold tracking-wider uppercase">
                        Chorus (C)
                      </span>
                      {state.slide_type === "chorus" ? (
                        <Badge tone="gold">ON AIR</Badge>
                      ) : null}
                    </div>
                    <div className="space-y-0.5 text-xs leading-snug font-semibold">
                      {resolvedContent.chorus.map((line, i) => (
                        <p key={i}>
                          {resolvedContent.effectiveLanguage === "yo"
                            ? normalizeYorubaDisplay(line)
                            : line}
                        </p>
                      ))}
                    </div>
                  </button>
                ) : null}

                {/* Stanza Cards */}
                {resolvedContent.stanzas.map((stanza, idx) => {
                  const isLive =
                    state.slide_type === "stanza" && state.stanza_index === idx;
                  return (
                    <button
                      key={stanza.number}
                      type="button"
                      onClick={() =>
                        commitStateChange((prev) => ({
                          ...prev,
                          slide_type: "stanza",
                          stanza_index: idx,
                          mode:
                            prev.mode === "logo" || prev.mode === "blank"
                              ? "fullscreen"
                              : prev.mode,
                        }))
                      }
                      className={`rounded-xl border p-4 text-start transition ${
                        isLive
                          ? "border-[#c59b27] bg-[#0b1d3a] text-white ring-2 ring-[#c59b27]"
                          : "border-[#0b1d3a]/15 bg-white text-[#0b1d3a] hover:border-[#0b1d3a]/40"
                      }`}
                    >
                      <div className="mb-1.5 flex items-center justify-between">
                        <span className="text-xs font-bold tracking-wider uppercase">
                          Verse {stanza.number}
                        </span>
                        {isLive ? <Badge tone="gold">ON AIR</Badge> : null}
                      </div>
                      <div className="space-y-0.5 text-xs leading-snug font-medium">
                        {stanza.lines.map((line, i) => (
                          <p key={i}>
                            {resolvedContent.effectiveLanguage === "yo"
                              ? normalizeYorubaDisplay(line)
                              : line}
                          </p>
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[#0b1d3a]/25 bg-[#faf9f6] p-8 text-center text-sm text-[#475569]">
                Pick a hymn from the <strong>Sunday Queue</strong> or{" "}
                <strong>Find Hymn</strong> panel on the left to start live
                projection.
              </div>
            )}
          </Card>

          {/* Collapsible Custom Notice / Scripture Slide */}
          <Card className="p-4">
            <button
              type="button"
              onClick={() => setNoticeOpen((prev) => !prev)}
              aria-expanded={noticeOpen}
              className="flex w-full items-center justify-between text-start"
            >
              <span className="flex items-center gap-2 font-display text-xl font-bold text-[#0b1d3a]">
                <Megaphone
                  aria-hidden="true"
                  className="size-5 text-[#9a7209]"
                />
                <span>Custom Notice / Scripture Slide</span>
              </span>
              <span className="text-xs font-semibold text-[#16325c]">
                {noticeOpen ? "Hide" : "Expand"}
              </span>
            </button>

            {noticeOpen ? (
              <form onSubmit={projectCustomNotice} className="mt-4 space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <label
                      htmlFor="notice-heading"
                      className="text-xs font-semibold text-[#0b1d3a]"
                    >
                      Heading
                    </label>
                    <input
                      id="notice-heading"
                      type="text"
                      required
                      value={noticeHeading}
                      onChange={(e) => setNoticeHeading(e.target.value)}
                      className="min-h-10 w-full rounded-lg border border-[#475569] bg-white px-3 py-1.5 text-sm text-[#0b1d3a]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="notice-ref"
                      className="text-xs font-semibold text-[#0b1d3a]"
                    >
                      Reference / Subtitle (Optional)
                    </label>
                    <input
                      id="notice-ref"
                      type="text"
                      value={noticeReference}
                      onChange={(e) => setNoticeReference(e.target.value)}
                      className="min-h-10 w-full rounded-lg border border-[#475569] bg-white px-3 py-1.5 text-sm text-[#0b1d3a]"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="notice-body"
                    className="text-xs font-semibold text-[#0b1d3a]"
                  >
                    Body Text
                  </label>
                  <textarea
                    id="notice-body"
                    rows={3}
                    required
                    value={noticeBody}
                    onChange={(e) => setNoticeBody(e.target.value)}
                    className="w-full rounded-lg border border-[#475569] bg-white px-3 py-2 text-sm text-[#0b1d3a]"
                  />
                </div>

                <Button type="submit" variant="primary" size="md">
                  <Sparkles aria-hidden="true" className="size-4" />
                  <span>Project Notice</span>
                </Button>
              </form>
            ) : null}
          </Card>
        </div>

        {/* Right Column: Live Preview Mirror & Hotkeys */}
        <div className="space-y-4">
          <Card className="space-y-3 p-4">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-display text-xl font-bold text-[#0b1d3a]">
                <Eye aria-hidden="true" className="size-5 text-[#9a7209]" />
                <span>Live Preview Mirror</span>
              </h2>
              <Badge tone="gold">{state.mode.replace("_", " ")}</Badge>
            </div>

            <div
              className="overflow-hidden rounded-xl border border-[#0b1d3a]/25 shadow-inner"
              style={
                state.mode === "lower_third"
                  ? {
                      backgroundImage:
                        "linear-gradient(45deg, #cbd5e1 25%, transparent 25%), linear-gradient(-45deg, #cbd5e1 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #cbd5e1 75%), linear-gradient(-45deg, transparent 75%, #cbd5e1 75%)",
                      backgroundSize: "16px 16px",
                      backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0px",
                      backgroundColor: "#e2e8f0",
                    }
                  : undefined
              }
            >
              <ProjectionStage
                state={state}
                activeHymn={activeHymn}
                preview
                siteUrl={siteUrl}
              />
            </div>

            <p className="text-[11px] leading-snug text-[#475569]">
              {state.mode === "lower_third"
                ? "Checkerboard indicates transparent alpha channel for OBS Browser Source camera overlays."
                : "Exact 16:9 sanctuary screen mirror."}
            </p>
          </Card>

          <Card tinted className="space-y-2.5 p-4">
            <h2 className="flex items-center gap-2 font-display text-lg font-bold text-[#0b1d3a]">
              <Keyboard aria-hidden="true" className="size-4 text-[#9a7209]" />
              <span>Keyboard Shortcuts</span>
            </h2>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
              <div>
                <dt className="inline font-bold text-[#0b1d3a]">→ / Space:</dt>{" "}
                <dd className="inline text-[#475569]">Next slide</dd>
              </div>
              <div>
                <dt className="inline font-bold text-[#0b1d3a]">←:</dt>{" "}
                <dd className="inline text-[#475569]">Prev slide</dd>
              </div>
              <div>
                <dt className="inline font-bold text-[#0b1d3a]">C:</dt>{" "}
                <dd className="inline text-[#475569]">Chorus</dd>
              </div>
              <div>
                <dt className="inline font-bold text-[#0b1d3a]">M:</dt>{" "}
                <dd className="inline text-[#475569]">Lower-3rd</dd>
              </div>
              <div>
                <dt className="inline font-bold text-[#0b1d3a]">L:</dt>{" "}
                <dd className="inline text-[#475569]">Logo</dd>
              </div>
              <div>
                <dt className="inline font-bold text-[#0b1d3a]">B:</dt>{" "}
                <dd className="inline text-[#475569]">Blackout</dd>
              </div>
              <div>
                <dt className="inline font-bold text-[#0b1d3a]">E / Y:</dt>{" "}
                <dd className="inline text-[#475569]">EN / YO</dd>
              </div>
              <div>
                <dt className="inline font-bold text-[#0b1d3a]">Q:</dt>{" "}
                <dd className="inline text-[#475569]">Cycle QR</dd>
              </div>
            </dl>
          </Card>
        </div>
      </div>
    </div>
  );
}
