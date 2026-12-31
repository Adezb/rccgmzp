"use client";

import { Heart } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useToast } from "@/components/ui/ToastRegion";
import {
  acquireAmenKeyLock,
  AMEN_CHANGE_EVENT,
  AMEN_PENDING_EVENT,
  AMEN_REACTED_STORAGE_KEY,
  AMEN_SYNC_STORAGE_KEY,
  dispatchAmenChange,
  hasReactedAmen,
  isAmenKeyPending,
  makeAmenKey,
  parseAmenCrossTabSync,
  publishAmenCrossTabSync,
  releaseAmenKeyLock,
  runWithVisitorBootstrap,
  setReactedAmen,
  type AmenChangeEventDetail,
  type AmenPendingEventDetail,
} from "@/lib/engagement/amen-storage";
import { useOnlineStatus } from "@/lib/offline/use-online-status";
import type { AmenTargetType } from "@/lib/validators/reaction";

interface AmenButtonProps {
  targetType: AmenTargetType;
  targetId: string;
  initialCount: number;
  label?: string;
  size?: "sm" | "md";
  className?: string;
}

export function AmenButton({
  targetType,
  targetId,
  initialCount,
  label = "Amen",
  size = "md",
  className = "",
}: AmenButtonProps) {
  const isOnline = useOnlineStatus();
  const { showToast } = useToast();
  const reactionKey = makeAmenKey(targetType, targetId);

  // SSR-safe initial state: always false on first render; hydrated inside useEffect.
  const [reacted, setReacted] = useState(false);
  const [count, setCount] = useState(Math.max(0, initialCount));
  const [isPending, setIsPending] = useState(false);
  const [popTick, setPopTick] = useState(0);
  const reactedRef = useRef(false);
  const countRef = useRef(Math.max(0, initialCount));

  useEffect(() => {
    const safeInitial = Math.max(0, initialCount);
    countRef.current = safeInitial;
    setCount(safeInitial);
  }, [initialCount]);

  useEffect(() => {
    const hydratedReacted = hasReactedAmen(reactionKey);
    reactedRef.current = hydratedReacted;
    setReacted(hydratedReacted);
    setIsPending(isAmenKeyPending(reactionKey));

    const handleLocalAmenChange = (event: Event) => {
      const custom = event as CustomEvent<AmenChangeEventDetail>;
      if (!custom.detail || custom.detail.key !== reactionKey) return;
      const nextCount = Math.max(0, custom.detail.amenCount);
      reactedRef.current = custom.detail.reacted;
      countRef.current = nextCount;
      setReacted(custom.detail.reacted);
      setCount(nextCount);
    };

    const handlePendingChange = (event: Event) => {
      const custom = event as CustomEvent<AmenPendingEventDetail>;
      if (!custom.detail || custom.detail.key !== reactionKey) return;
      setIsPending(custom.detail.pending);
    };

    const handleStorageChange = (event: StorageEvent) => {
      if (event.key === AMEN_SYNC_STORAGE_KEY) {
        const synced = parseAmenCrossTabSync(event.newValue);
        if (!synced || synced.key !== reactionKey) return;
        reactedRef.current = synced.reacted;
        countRef.current = synced.amenCount;
        setReacted(synced.reacted);
        setCount(synced.amenCount);
        return;
      }

      if (event.key === AMEN_REACTED_STORAGE_KEY || event.key === null) {
        const nextReacted = hasReactedAmen(reactionKey);
        if (nextReacted !== reactedRef.current) {
          reactedRef.current = nextReacted;
          setReacted(nextReacted);
        }
      }
    };

    window.addEventListener(AMEN_CHANGE_EVENT, handleLocalAmenChange);
    window.addEventListener(AMEN_PENDING_EVENT, handlePendingChange);
    window.addEventListener("storage", handleStorageChange);
    return () => {
      window.removeEventListener(AMEN_CHANGE_EVENT, handleLocalAmenChange);
      window.removeEventListener(AMEN_PENDING_EVENT, handlePendingChange);
      window.removeEventListener("storage", handleStorageChange);
    };
  }, [reactionKey]);

  async function handleToggle() {
    if (isAmenKeyPending(reactionKey)) return;

    if (!isOnline) {
      showToast({
        title: "You're offline",
        description: "Reconnect briefly to share your Amen.",
        tone: "info",
      });
      return;
    }

    if (!acquireAmenKeyLock(reactionKey)) return;

    const prevReacted = reactedRef.current;
    const prevCount = countRef.current;
    const nextReacted = !prevReacted;
    const nextCount = Math.max(0, prevCount + (nextReacted ? 1 : -1));

    reactedRef.current = nextReacted;
    countRef.current = nextCount;
    setReacted(nextReacted);
    setCount(nextCount);
    if (nextReacted) {
      setPopTick((tick) => tick + 1);
    }
    setReactedAmen(reactionKey, nextReacted);
    dispatchAmenChange({
      key: reactionKey,
      reacted: nextReacted,
      amenCount: nextCount,
    });

    try {
      const outcome = await runWithVisitorBootstrap(async () => {
        const response = await fetch("/api/reactions/amen", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ targetType, targetId }),
        });

        const payload = (await response.json().catch(() => null)) as {
          reacted?: boolean;
          amenCount?: number;
          error?: string;
        } | null;

        const validOk =
          response.ok &&
          typeof payload?.reacted === "boolean" &&
          typeof payload?.amenCount === "number";

        return {
          ok: validOk,
          value: { response, payload, validOk },
        };
      });

      const { response, payload, validOk } = outcome;

      if (!validOk) {
        reactedRef.current = prevReacted;
        countRef.current = prevCount;
        setReacted(prevReacted);
        setCount(prevCount);
        setReactedAmen(reactionKey, prevReacted);
        dispatchAmenChange({
          key: reactionKey,
          reacted: prevReacted,
          amenCount: prevCount,
        });
        showToast({
          title:
            response.status === 429
              ? "Please pause a moment"
              : "Could not record your Amen",
          description:
            payload?.error ?? "Please check your connection and try again.",
          tone: "error",
        });
        return;
      }

      const serverReacted = payload!.reacted as boolean;
      const serverCount = Math.max(0, payload!.amenCount as number);
      reactedRef.current = serverReacted;
      countRef.current = serverCount;
      setReacted(serverReacted);
      setCount(serverCount);
      setReactedAmen(reactionKey, serverReacted);
      dispatchAmenChange({
        key: reactionKey,
        reacted: serverReacted,
        amenCount: serverCount,
      });
      publishAmenCrossTabSync({
        key: reactionKey,
        reacted: serverReacted,
        amenCount: serverCount,
      });
    } catch {
      reactedRef.current = prevReacted;
      countRef.current = prevCount;
      setReacted(prevReacted);
      setCount(prevCount);
      setReactedAmen(reactionKey, prevReacted);
      dispatchAmenChange({
        key: reactionKey,
        reacted: prevReacted,
        amenCount: prevCount,
      });
      showToast({
        title: "Connection interrupted",
        description: "Could not record your Amen right now. Please try again.",
        tone: "error",
      });
    } finally {
      releaseAmenKeyLock(reactionKey);
    }
  }

  const sizeClasses =
    size === "sm"
      ? "min-h-10 gap-1.5 px-3 py-1.5 text-xs"
      : "min-h-11 gap-2 px-3.5 py-2 text-sm";

  const stateClasses = reacted
    ? "border-[#c59b27] bg-[#0b1d3a] text-[#f3e4b2] hover:bg-[#16325c]"
    : "border-[#0b1d3a]/25 bg-white text-[#0b1d3a] hover:border-[#9a7209]/60 hover:bg-[#faf9f6]";

  const ariaLabel = reacted
    ? `Remove ${label} reaction (${count} total)`
    : `Say ${label} (${count} total)`;

  return (
    <button
      type="button"
      onClick={() => void handleToggle()}
      aria-pressed={reacted}
      aria-label={ariaLabel}
      aria-busy={isPending || undefined}
      data-testid="amen-button"
      data-reacted={reacted ? "true" : "false"}
      className={`inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full border font-semibold transition-colors ${sizeClasses} ${stateClasses} ${className}`.trim()}
    >
      <Heart
        key={popTick}
        aria-hidden="true"
        className={`${size === "sm" ? "size-3.5" : "size-4"} shrink-0 ${
          reacted
            ? "fill-[#c59b27] text-[#f3e4b2] motion-safe:animate-[ping_260ms_ease-out_1]"
            : "text-[#9a7209]"
        }`}
      />
      <span>{reacted ? `${label}!` : label}</span>
      <span
        data-testid="amen-count"
        className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none tabular-nums ${
          reacted
            ? "bg-[#c59b27]/25 text-[#f3e4b2]"
            : "bg-[#f2eee6] text-[#0b1d3a]"
        }`}
      >
        {count}
      </span>
    </button>
  );
}
