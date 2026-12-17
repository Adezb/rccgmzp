"use client";

import { useEffect, useRef, useState } from "react";
import { ProjectionStage } from "@/components/projection/ProjectionStage";
import {
  PROJECTION_BROADCAST_EVENT,
  type ProjectionBroadcastPayload,
} from "@/lib/projection/channel";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type {
  CustomNotice,
  FontScale,
  HymnPublicRecord,
  HymnStanza,
  LiveProjectionSnapshot,
  LiveProjectionStateRow,
  ProjectionLanguage,
  ProjectionMode,
  QrOverlayType,
  SlideType,
} from "@/types/database";

interface LiveProjectionClientProps {
  initialState: LiveProjectionSnapshot;
  initialActiveHymn: HymnPublicRecord | null;
  initialQueueHymns: HymnPublicRecord[];
  channelTopic?: string;
  accessDenied?: boolean;
  siteUrl: string;
}

function normalizeRowToSnapshot(
  row: LiveProjectionStateRow
): LiveProjectionSnapshot {
  let notice: CustomNotice | null = null;
  if (
    row.custom_notice &&
    typeof row.custom_notice === "object" &&
    !Array.isArray(row.custom_notice)
  ) {
    const obj = row.custom_notice as Record<string, unknown>;
    if (typeof obj.heading === "string" && typeof obj.body === "string") {
      notice = {
        heading: obj.heading,
        body: obj.body,
        reference: typeof obj.reference === "string" ? obj.reference : null,
      };
    }
  }

  return {
    id: row.id,
    mode: row.mode as ProjectionMode,
    active_hymn_number: row.active_hymn_number,
    language: row.language as ProjectionLanguage,
    slide_type: row.slide_type as SlideType,
    stanza_index: row.stanza_index,
    custom_notice: notice,
    qr_overlay: row.qr_overlay as QrOverlayType,
    font_scale: row.font_scale as FontScale,
    queue: Array.isArray(row.queue)
      ? row.queue.filter((n): n is number => typeof n === "number")
      : [],
    revision: Number(row.revision) || 0,
    updated_at: row.updated_at,
  };
}

export function LiveProjectionClient({
  initialState,
  initialActiveHymn,
  initialQueueHymns,
  channelTopic,
  accessDenied = false,
  siteUrl,
}: LiveProjectionClientProps) {
  const [state, setState] = useState<LiveProjectionSnapshot>(initialState);
  const [hymnCache, setHymnCache] = useState<Map<number, HymnPublicRecord>>(() => {
    const map = new Map<number, HymnPublicRecord>();
    if (initialActiveHymn) {
      map.set(initialActiveHymn.hymn_number, initialActiveHymn);
    }
    for (const item of initialQueueHymns) {
      map.set(item.hymn_number, item);
    }
    return map;
  });

  const currentRevisionRef = useRef<number>(initialState.revision);
  const hymnCacheRef = useRef<Map<number, HymnPublicRecord>>(hymnCache);

  useEffect(() => {
    hymnCacheRef.current = hymnCache;
  }, [hymnCache]);

  // Imperative transparency fallback for OBS Browser Source builds lacking CSS :has()
  useEffect(() => {
    if (typeof document === "undefined") return;

    const root = document.documentElement;
    const body = document.body;

    if (state.mode === "lower_third" && !accessDenied) {
      root.style.background = "transparent";
      root.style.backgroundColor = "transparent";
      body.style.background = "transparent";
      body.style.backgroundColor = "transparent";
      body.style.overflow = "hidden";
    } else {
      root.style.background = "";
      root.style.backgroundColor = "";
      body.style.background = "";
      body.style.backgroundColor = "";
      body.style.overflow = "";
    }

    return () => {
      root.style.background = "";
      root.style.backgroundColor = "";
      body.style.background = "";
      body.style.backgroundColor = "";
      body.style.overflow = "";
    };
  }, [state.mode, accessDenied]);

  useEffect(() => {
    if (accessDenied || !channelTopic) return;

    const supabase = createSupabaseBrowserClient();
    let mounted = true;

    async function ensureHymnLoaded(hymnNumber: number | null) {
      if (hymnNumber == null || hymnCacheRef.current.has(hymnNumber)) {
        return;
      }

      const { data } = await supabase
        .from("hymns")
        .select("*")
        .eq("hymn_number", hymnNumber)
        .maybeSingle();

      if (data && mounted) {
        const record: HymnPublicRecord = {
          id: data.id,
          hymn_number: data.hymn_number,
          category: data.category,
          author: data.author,
          tune: data.tune,
          title_en: data.title_en,
          stanzas_en: Array.isArray(data.stanzas_en)
            ? (data.stanzas_en as unknown as HymnStanza[])
            : [],
          chorus_en: Array.isArray(data.chorus_en)
            ? (data.chorus_en as string[])
            : null,
          title_yo: data.title_yo,
          stanzas_yo: Array.isArray(data.stanzas_yo)
            ? (data.stanzas_yo as unknown as HymnStanza[])
            : null,
          chorus_yo: Array.isArray(data.chorus_yo)
            ? (data.chorus_yo as string[])
            : null,
          is_published: data.is_published,
          updated_at: data.updated_at,
        };
        setHymnCache((prev) => {
          const next = new Map(prev);
          next.set(record.hymn_number, record);
          return next;
        });
      }
    }

    const channel = supabase
      .channel(channelTopic, {
        config: {
          broadcast: { self: false },
        },
      })
      .on("broadcast", { event: PROJECTION_BROADCAST_EVENT }, ({ payload }) => {
        const incoming = payload as ProjectionBroadcastPayload | undefined;
        if (!incoming?.state) return;

        // Refinement 4: Drop out-of-order stale Broadcast payloads
        if (incoming.state.revision < currentRevisionRef.current) {
          return;
        }
        currentRevisionRef.current = incoming.state.revision;

        if (incoming.activeHymn) {
          const loadedHymn = incoming.activeHymn;
          setHymnCache((prev) => {
            const next = new Map(prev);
            next.set(loadedHymn.hymn_number, loadedHymn);
            return next;
          });
        } else if (incoming.state.active_hymn_number != null) {
          void ensureHymnLoaded(incoming.state.active_hymn_number);
        }

        setState(incoming.state);
      })
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "live_projection_state",
          filter: "id=eq.1",
        },
        (change) => {
          const row = change.new as LiveProjectionStateRow | undefined;
          if (!row) return;
          const nextSnapshot = normalizeRowToSnapshot(row);

          // Refinement 4: Ignore stale out-of-order DB updates
          if (nextSnapshot.revision < currentRevisionRef.current) {
            return;
          }
          currentRevisionRef.current = nextSnapshot.revision;

          void ensureHymnLoaded(nextSnapshot.active_hymn_number);
          setState(nextSnapshot);
        }
      )
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED" && mounted) {
          // Silent reconciliation on reconnect after Wi-Fi blink
          const { data } = await supabase
            .from("live_projection_state")
            .select("*")
            .eq("id", 1)
            .maybeSingle();

          if (data && mounted) {
            const reconciled = normalizeRowToSnapshot(data);
            if (reconciled.revision > currentRevisionRef.current) {
              currentRevisionRef.current = reconciled.revision;
              await ensureHymnLoaded(reconciled.active_hymn_number);
              if (mounted) {
                setState(reconciled);
              }
            }
          }
        }
      });

    return () => {
      mounted = false;
      void supabase.removeChannel(channel);
    };
  }, [accessDenied, channelTopic]);

  if (accessDenied) {
    return (
      <main className="flex h-dvh w-dvw items-center justify-center bg-[#081428] p-8 text-center text-white">
        <div className="max-w-lg space-y-3 rounded-2xl border border-[#c59b27]/50 bg-[#0b1d3a] p-8 shadow-2xl">
          <h1 className="font-display text-3xl font-bold text-[#f3e4b2]">
            Sanctuary Projection Key Required
          </h1>
          <p className="text-sm text-white/85">
            Copy the complete OBS Browser Source URL from the Media Desk
            Presenter inside the Parish Admin Portal.
          </p>
        </div>
      </main>
    );
  }

  const activeHymn =
    state.active_hymn_number != null
      ? hymnCache.get(state.active_hymn_number) ?? null
      : null;

  return (
    <main className="h-dvh w-dvw overflow-hidden">
      <ProjectionStage state={state} activeHymn={activeHymn} siteUrl={siteUrl} />
    </main>
  );
}
