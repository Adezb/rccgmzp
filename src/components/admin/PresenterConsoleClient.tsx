"use client";

import type { RealtimeChannel } from "@supabase/supabase-js";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  ExternalLink,
  Eye,
  Film,
  Keyboard,
  Languages,
  Layers,
  ListMusic,
  Monitor,
  Music,
  Plus,
  Power,
  QrCode,
  Radio,
  Search,
  Trash2,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  EndOfServiceCleanupBanner,
  formatBytesAsMb,
} from "@/components/admin/presenter/EndOfServiceCleanupBanner";
import { ServiceSlidesTab } from "@/components/admin/presenter/ServiceSlidesTab";
import { VideoAnnouncementTab } from "@/components/admin/presenter/VideoAnnouncementTab";
import { ProjectionStage } from "@/components/projection/ProjectionStage";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { useToast } from "@/components/ui/ToastRegion";
import { normalizeSearchText, normalizeYorubaDisplay } from "@/lib/hymns/text";
import {
  applyConflictedProjectionDiff,
  getNextSlidePosition,
  getPrevSlidePosition,
  PROJECTION_BROADCAST_EVENT,
  resolveHymnLanguageContent,
  type ProjectionBroadcastPayload,
} from "@/lib/projection/channel";
import {
  clampChurchAnthemIndex,
  getNextChurchAnthemIndex,
  getPrevChurchAnthemIndex,
} from "@/lib/projection/church-anthem";
import {
  getNextCustomSlideId,
  getPrevCustomSlideId,
} from "@/lib/projection/slides";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type {
  CustomSlide,
  FontScale,
  HymnPublicRecord,
  LiveProjectionSnapshot,
  ProjectionLanguage,
  ProjectionMode,
  QrOverlayType,
  VideoAnnouncement,
} from "@/types/database";

interface PresenterConsoleClientProps {
  initialState: LiveProjectionSnapshot;
  hymns: HymnPublicRecord[];
  channelTopic: string;
  obsPath: string;
  showProductionSecretReminder: boolean;
  siteUrl: string;
}

type WorkspaceTab = "hymns" | "slides" | "video";

const QR_SEQUENCE: ReadonlyArray<QrOverlayType> = [
  "none",
  "hymns",
  "give",
  "testimonies",
  "welcome",
];

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

function getInitialWorkspaceTab(state: LiveProjectionSnapshot): WorkspaceTab {
  if (state.slide_type === "custom" || state.slide_type === "anthem") {
    return "slides";
  }
  if (state.slide_type === "video") return "video";
  return "hymns";
}

export function PresenterConsoleClient({
  initialState,
  hymns,
  channelTopic,
  obsPath,
  showProductionSecretReminder,
  siteUrl,
}: PresenterConsoleClientProps) {
  const { showToast } = useToast();
  const [state, setState] = useState<LiveProjectionSnapshot>(initialState);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>(() =>
    getInitialWorkspaceTab(initialState)
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [wsStatus, setWsStatus] = useState<
    "connecting" | "connected" | "offline"
  >("connecting");
  const [persistError, setPersistError] = useState<string | null>(null);
  const [conflictedChange, setConflictedChange] = useState<{
    base: LiveProjectionSnapshot;
    pending: LiveProjectionSnapshot;
  } | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [mediaActionBusy, setMediaActionBusy] = useState(false);
  const [confirmEndServiceOpen, setConfirmEndServiceOpen] = useState(false);

  const stateRef = useRef<LiveProjectionSnapshot>(initialState);
  const revisionRef = useRef<number>(initialState.revision);
  const lastAckedRevisionRef = useRef<number>(initialState.revision);
  const lastAckedStateRef = useRef<LiveProjectionSnapshot>(initialState);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const persistTimerRef = useRef<number | null>(null);
  const latestPendingStateRef = useRef<LiveProjectionSnapshot | null>(null);
  const persistInFlightRef = useRef<Promise<void> | null>(null);
  const queuedPersistStateRef = useRef<LiveProjectionSnapshot | null>(null);
  const tabRefs = useRef<Record<WorkspaceTab, HTMLButtonElement | null>>({
    hymns: null,
    slides: null,
    video: null,
  });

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

  const broadcastState = useCallback(
    (snapshot: LiveProjectionSnapshot) => {
      if (!channelRef.current) return;
      const targetHymn =
        snapshot.active_hymn_number != null
          ? hymnMap.get(snapshot.active_hymn_number) ?? null
          : null;
      const broadcastPayload: ProjectionBroadcastPayload = {
        state: snapshot,
        activeHymn: targetHymn,
      };
      void channelRef.current.send({
        type: "broadcast",
        event: PROJECTION_BROADCAST_EVENT,
        payload: broadcastPayload,
      });
    },
    [hymnMap]
  );

  const sendPersistRequest = useCallback(
    async (payloadState: LiveProjectionSnapshot): Promise<boolean> => {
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
            custom_slides: payloadState.custom_slides,
            active_custom_slide_id: payloadState.active_custom_slide_id,
            video_announcement: payloadState.video_announcement,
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
          queuedPersistStateRef.current = null;
          setPersistError(json.error ?? "Failed to save projection state.");
          return false;
        }

        const json = (await response.json().catch(() => null)) as {
          stale?: boolean;
          state?: LiveProjectionSnapshot;
          error?: string;
        } | null;

        if (!json || typeof json.stale !== "boolean") {
          queuedPersistStateRef.current = null;
          setPersistError("Unexpected response while saving projection state.");
          return false;
        }

        if (json.stale) {
          if (json.state) {
            if (
              payloadState.revision < lastAckedRevisionRef.current &&
              json.state.revision <= lastAckedRevisionRef.current
            ) {
              return true;
            }

            const preserved =
              queuedPersistStateRef.current ??
              latestPendingStateRef.current ??
              (payloadState.revision < revisionRef.current
                ? stateRef.current
                : payloadState);

            if (persistTimerRef.current !== null) {
              window.clearTimeout(persistTimerRef.current);
              persistTimerRef.current = null;
            }
            latestPendingStateRef.current = null;
            queuedPersistStateRef.current = null;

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
            queuedPersistStateRef.current = null;
            setPersistError(
              "Projection state conflict detected; reload to sync."
            );
          }
          return false;
        }

        const ackRevision = json.state?.revision ?? payloadState.revision;
        if (ackRevision >= lastAckedRevisionRef.current) {
          lastAckedRevisionRef.current = ackRevision;
          lastAckedStateRef.current = json.state ?? payloadState;
        }
        if (payloadState.revision >= revisionRef.current) {
          setPersistError(null);
        }
        return true;
      } catch {
        queuedPersistStateRef.current = null;
        setPersistError("Network issue saving projection state.");
        return false;
      }
    },
    []
  );

  const flushPersist = useCallback(
    async (payloadState: LiveProjectionSnapshot) => {
      if (
        !queuedPersistStateRef.current ||
        payloadState.revision >= queuedPersistStateRef.current.revision
      ) {
        queuedPersistStateRef.current = payloadState;
      }

      if (persistInFlightRef.current) {
        await persistInFlightRef.current;
        return;
      }

      const loopPromise = (async () => {
        try {
          while (queuedPersistStateRef.current) {
            const nextToSend = queuedPersistStateRef.current;
            queuedPersistStateRef.current = null;
            const ok = await sendPersistRequest(nextToSend);
            if (!ok) {
              break;
            }
          }
        } finally {
          persistInFlightRef.current = null;
        }
      })();

      persistInFlightRef.current = loopPromise;
      await loopPromise;
    },
    [sendPersistRequest]
  );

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
      broadcastState(updated);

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
    [broadcastState, flushPersist]
  );

  const handleNextSlide = useCallback(() => {
    const current = stateRef.current;
    if (current.slide_type === "anthem") {
      const nextIdx = getNextChurchAnthemIndex(current.stanza_index);
      commitStateChange((prev) => ({
        ...prev,
        slide_type: "anthem",
        stanza_index: nextIdx,
        mode:
          prev.mode === "logo" || prev.mode === "blank"
            ? "fullscreen"
            : prev.mode,
      }));
      return;
    }

    if (
      current.slide_type === "custom" &&
      current.custom_slides.length > 0
    ) {
      const nextId = getNextCustomSlideId(
        current.custom_slides,
        current.active_custom_slide_id
      );
      if (!nextId) return;
      commitStateChange((prev) => ({
        ...prev,
        slide_type: "custom",
        active_custom_slide_id: nextId,
        mode:
          prev.mode === "logo" || prev.mode === "blank"
            ? "fullscreen"
            : prev.mode,
      }));
      return;
    }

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
    if (current.slide_type === "anthem") {
      const prevIdx = getPrevChurchAnthemIndex(current.stanza_index);
      commitStateChange((prev) => ({
        ...prev,
        slide_type: "anthem",
        stanza_index: prevIdx,
      }));
      return;
    }

    if (
      current.slide_type === "custom" &&
      current.custom_slides.length > 0
    ) {
      const prevId = getPrevCustomSlideId(
        current.custom_slides,
        current.active_custom_slide_id
      );
      if (!prevId) return;
      commitStateChange((prev) => ({
        ...prev,
        slide_type: "custom",
        active_custom_slide_id: prevId,
      }));
      return;
    }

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
      if (
        event.target instanceof HTMLElement &&
        event.target.getAttribute("role") === "tab" &&
        (event.key === "ArrowLeft" || event.key === "ArrowRight")
      ) {
        return;
      }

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
    setActiveTab("hymns");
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

  function handleClearHymn() {
    commitStateChange((prev) => {
      const wasHymnSlide =
        prev.slide_type === "title" ||
        prev.slide_type === "stanza" ||
        prev.slide_type === "chorus";
      return {
        ...prev,
        active_hymn_number: null,
        stanza_index: 0,
        slide_type: wasHymnSlide ? "title" : prev.slide_type,
        mode: wasHymnSlide ? "logo" : prev.mode,
      };
    }, true);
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

  function handleSaveCustomSlides(
    nextSlides: CustomSlide[],
    projectSlideId?: string | null
  ) {
    commitStateChange((prev) => {
      if (projectSlideId) {
        return {
          ...prev,
          custom_slides: nextSlides,
          slide_type: "custom",
          active_custom_slide_id: projectSlideId,
          mode:
            prev.mode === "logo" || prev.mode === "blank"
              ? "fullscreen"
              : prev.mode,
        };
      }
      return {
        ...prev,
        custom_slides: nextSlides,
      };
    }, true);
  }

  function handleProjectCustomSlide(slideId: string) {
    commitStateChange(
      (prev) => ({
        ...prev,
        slide_type: "custom",
        active_custom_slide_id: slideId,
        mode:
          prev.mode === "logo" || prev.mode === "blank"
            ? "fullscreen"
            : prev.mode,
      }),
      true
    );
  }

  function handleProjectAnthemSlide(slideIndex: number) {
    const clamped = clampChurchAnthemIndex(slideIndex);
    commitStateChange(
      (prev) => ({
        ...prev,
        slide_type: "anthem",
        stanza_index: clamped,
        mode:
          prev.mode === "logo" || prev.mode === "blank"
            ? "fullscreen"
            : prev.mode,
      }),
      true
    );
  }

  function handleDeleteCustomSlide(slideId: string) {
    commitStateChange((prev) => {
      const idx = prev.custom_slides.findIndex((s) => s.id === slideId);
      const nextSlides = prev.custom_slides.filter((s) => s.id !== slideId);
      const wasActive =
        prev.slide_type === "custom" && prev.active_custom_slide_id === slideId;

      if (!wasActive) {
        return {
          ...prev,
          custom_slides: nextSlides,
          active_custom_slide_id:
            prev.active_custom_slide_id === slideId
              ? nextSlides[0]?.id ?? null
              : prev.active_custom_slide_id,
        };
      }

      const fallbackSlide =
        nextSlides[Math.min(idx, Math.max(0, nextSlides.length - 1))] ?? null;

      if (fallbackSlide) {
        return {
          ...prev,
          custom_slides: nextSlides,
          active_custom_slide_id: fallbackSlide.id,
        };
      }

      return {
        ...prev,
        custom_slides: nextSlides,
        active_custom_slide_id: null,
        slide_type: "title",
        mode: "logo",
      };
    }, true);
  }

  function handleCommitVideo(nextVideo: VideoAnnouncement, goLive: boolean) {
    commitStateChange(
      (prev) => ({
        ...prev,
        video_announcement: nextVideo,
        ...(goLive
          ? {
              mode: "fullscreen" as const,
              slide_type: "video" as const,
            }
          : {}),
      }),
      true
    );
  }

  async function runMediaCleanup(action: "delete_video" | "end_service_reset") {
    setMediaActionBusy(true);
    setPersistError(null);

    try {
      if (persistTimerRef.current !== null) {
        window.clearTimeout(persistTimerRef.current);
        persistTimerRef.current = null;
      }
      latestPendingStateRef.current = null;
      queuedPersistStateRef.current = null;
      if (persistInFlightRef.current) {
        await persistInFlightRef.current;
      }

      const response = await fetch("/api/admin/presenter/media", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });

      const json = (await response.json().catch(() => ({}))) as {
        state?: LiveProjectionSnapshot;
        deletedCount?: number;
        freedBytes?: number;
        error?: string;
      };

      if (!response.ok || !json.state) {
        setPersistError(json.error ?? "Failed to clean up projection media.");
        showToast({
          tone: "error",
          title: "Cleanup failed",
          description: json.error ?? "Could not delete projection media.",
        });
        return;
      }

      revisionRef.current = json.state.revision;
      lastAckedRevisionRef.current = json.state.revision;
      lastAckedStateRef.current = json.state;
      stateRef.current = json.state;
      setState(json.state);
      broadcastState(json.state);

      const freedLabel =
        json.freedBytes && json.freedBytes > 0
          ? `${formatBytesAsMb(json.freedBytes)} MB storage freed.`
          : "Sanctuary screen returned to Logo standby.";

      showToast({
        tone: "success",
        title:
          action === "end_service_reset"
            ? "Service ended & media cleared"
            : "Video announcement deleted",
        description: freedLabel,
      });
    } catch {
      setPersistError("Network error while clearing projection media.");
    } finally {
      setMediaActionBusy(false);
    }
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

  const isStageLive = state.mode !== "logo" && state.mode !== "blank";
  const isHymnLive =
    isStageLive &&
    Boolean(activeHymn) &&
    (state.slide_type === "title" ||
      state.slide_type === "stanza" ||
      state.slide_type === "chorus");
  const isCustomSlideLive = isStageLive && state.slide_type === "custom";
  const isAnthemLive = isStageLive && state.slide_type === "anthem";
  const isVideoLive =
    state.mode === "fullscreen" &&
    state.slide_type === "video" &&
    Boolean(state.video_announcement);

  const WORKSPACE_TABS: ReadonlyArray<{
    id: WorkspaceTab;
    label: string;
    icon: typeof Music;
    isLive: boolean;
    countBadge?: number;
  }> = [
    {
      id: "hymns",
      label: "Hymn Slides",
      icon: Music,
      isLive: isHymnLive,
    },
    {
      id: "slides",
      label: "Service Slides",
      icon: Layers,
      isLive: isCustomSlideLive || isAnthemLive,
      countBadge: state.custom_slides.length,
    },
    {
      id: "video",
      label: "Video News",
      icon: Film,
      isLive: isVideoLive,
    },
  ];

  function handleTabKeyDown(
    event: React.KeyboardEvent<HTMLButtonElement>,
    currentIndex: number
  ) {
    const order: WorkspaceTab[] = ["hymns", "slides", "video"];
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % order.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (currentIndex - 1 + order.length) % order.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = order.length - 1;
    }
    if (nextIndex === null) return;
    event.preventDefault();
    const targetId = order[nextIndex];
    if (!targetId) return;
    setActiveTab(targetId);
    tabRefs.current[targetId]?.focus();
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

      {state.video_announcement ? (
        <EndOfServiceCleanupBanner
          video={state.video_announcement}
          busy={mediaActionBusy}
          onDeleteVideo={() => runMediaCleanup("delete_video")}
          onRequestEndService={() => setConfirmEndServiceOpen(true)}
        />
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
                { id: "xxlarge", label: "XXL" },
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
                { id: "welcome", label: "Welcome" },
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
      <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)_285px] xl:grid-cols-[280px_minmax(0,1fr)_315px]">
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
                            <ArrowDown
                              aria-hidden="true"
                              className="size-3.5"
                            />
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

        {/* Center Column: Tabbed Workspace (Hymn Slides | Service Slides | Video News) */}
        <div className="space-y-4">
          <Card className="space-y-4 p-5">
            <div
              role="tablist"
              aria-label="Presenter workspace sections"
              className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#0b1d3a]/15 bg-[#faf9f6] p-1"
            >
              {WORKSPACE_TABS.map((tab, idx) => {
                const Icon = tab.icon;
                const selected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    ref={(el) => {
                      tabRefs.current[tab.id] = el;
                    }}
                    id={`presenter-tab-${tab.id}`}
                    role="tab"
                    type="button"
                    aria-selected={selected}
                    aria-controls={`presenter-panel-${tab.id}`}
                    tabIndex={selected ? 0 : -1}
                    onClick={() => setActiveTab(tab.id)}
                    onKeyDown={(e) => handleTabKeyDown(e, idx)}
                    className={`inline-flex min-h-11 min-w-fit flex-1 items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-bold whitespace-nowrap transition xl:text-[13px] ${
                      selected
                        ? "bg-[#0b1d3a] text-[#f3e4b2] shadow-xs"
                        : "text-[#0b1d3a] hover:bg-white"
                    }`}
                  >
                    <Icon aria-hidden="true" className="size-4 shrink-0" />
                    <span>{tab.label}</span>
                    {typeof tab.countBadge === "number" &&
                    tab.countBadge > 0 ? (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                          selected
                            ? "bg-[#c59b27] text-[#0b1d3a]"
                            : "bg-[#0b1d3a]/10 text-[#0b1d3a]"
                        }`}
                      >
                        {tab.countBadge}
                      </span>
                    ) : null}
                    {tab.isLive ? (
                      <span
                        aria-label="On air"
                        title="Currently live on OBS"
                        className="size-2 shrink-0 rounded-full bg-[#c59b27] ring-2 ring-[#f3e4b2]"
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>

            {activeTab === "hymns" ? (
              <div
                id="presenter-panel-hymns"
                role="tabpanel"
                aria-labelledby="presenter-tab-hymns"
                className="space-y-4"
              >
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
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="secondary"
                        size="md"
                        onClick={handleClearHymn}
                        className="min-h-10 px-3 text-xs text-[#8b1e2d]"
                      >
                        <XCircle aria-hidden="true" className="size-3.5" />
                        <span>Clear Hymn</span>
                      </Button>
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
                    {resolvedContent.chorus &&
                    resolvedContent.chorus.length > 0 ? (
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
                        state.slide_type === "stanza" &&
                        state.stanza_index === idx;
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
              </div>
            ) : null}

            {activeTab === "slides" ? (
              <div
                id="presenter-panel-slides"
                role="tabpanel"
                aria-labelledby="presenter-tab-slides"
              >
                <ServiceSlidesTab
                  slides={state.custom_slides}
                  activeSlideId={state.active_custom_slide_id}
                  isCustomSlideLive={isCustomSlideLive}
                  isAnthemLive={isAnthemLive}
                  activeAnthemIndex={clampChurchAnthemIndex(state.stanza_index)}
                  initialAnthemOpen={state.slide_type === "anthem"}
                  onSaveSlides={handleSaveCustomSlides}
                  onProjectSlide={handleProjectCustomSlide}
                  onDeleteSlide={handleDeleteCustomSlide}
                  onProjectAnthemSlide={handleProjectAnthemSlide}
                  onPrevAnthemSlide={handlePrevSlide}
                  onNextAnthemSlide={handleNextSlide}
                />
              </div>
            ) : null}

            {activeTab === "video" ? (
              <div
                id="presenter-panel-video"
                role="tabpanel"
                aria-labelledby="presenter-tab-video"
              >
                <VideoAnnouncementTab
                  video={state.video_announcement}
                  isVideoLive={isVideoLive}
                  busy={mediaActionBusy}
                  onCommitVideo={handleCommitVideo}
                  onDeleteVideo={() => runMediaCleanup("delete_video")}
                />
              </div>
            ) : null}
          </Card>
        </div>

        {/* Right Column: Live Preview Mirror, End Service & Hotkeys */}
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
                : "Exact 16:9 sanctuary screen mirror (always muted locally to prevent echo)."}
            </p>

            <div className="border-t border-[#0b1d3a]/10 pt-3">
              <Button
                variant="danger"
                size="md"
                disabled={mediaActionBusy}
                onClick={() => setConfirmEndServiceOpen(true)}
                className="min-h-10 w-full text-xs"
              >
                <Power aria-hidden="true" className="size-3.5" />
                <span>End Service &amp; Clear Media</span>
              </Button>
            </div>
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

      <ModalDialog
        open={confirmEndServiceOpen}
        onOpenChange={setConfirmEndServiceOpen}
        title="End Service & Clear Projection Media"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4 text-sm text-[#475569]">
          <p className="leading-relaxed text-[#0b1d3a]">
            This will safely conclude live projection by:
          </p>
          <ul className="list-disc space-y-1.5 pl-5 text-xs leading-relaxed">
            <li>
              Deleting any uploaded announcement video from{" "}
              <code>projection-media</code> storage to free space.
            </li>
            <li>Clearing the active hymn and QR overlay.</li>
            <li>
              Returning the sanctuary OBS screen to{" "}
              <strong>Mount Zion Logo</strong> standby.
            </li>
          </ul>
          <p className="text-xs text-[#64748b]">
            Saved Order-of-Service custom slides remain safely stored in your
            deck for future Sundays.
          </p>

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              size="md"
              disabled={mediaActionBusy}
              onClick={() => setConfirmEndServiceOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              size="md"
              disabled={mediaActionBusy}
              onClick={() => {
                setConfirmEndServiceOpen(false);
                void runMediaCleanup("end_service_reset");
              }}
            >
              <Power aria-hidden="true" className="size-4" />
              <span>Confirm End Service</span>
            </Button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}
