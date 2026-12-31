import type { AmenTargetType } from "@/lib/validators/reaction";

export const AMEN_REACTED_STORAGE_KEY = "mzp_amen_reacted_v1";
export const AMEN_SYNC_STORAGE_KEY = "mzp_amen_sync_v1";
export const AMEN_VISITOR_READY_SESSION_KEY = "mzp_amen_vid_ready_v1";
export const AMEN_CHANGE_EVENT = "mzp-amen-change";
export const AMEN_PENDING_EVENT = "mzp-amen-pending";
const MAX_STORED_REACTIONS = 500;

export interface AmenChangeEventDetail {
  key: string;
  reacted: boolean;
  amenCount: number;
}

export interface AmenPendingEventDetail {
  key: string;
  pending: boolean;
}

export interface AmenCrossTabSyncPayload {
  key: string;
  reacted: boolean;
  amenCount: number;
  ts: number;
}

const inFlightReactionKeys = new Set<string>();
let visitorBootstrapReady = false;
let visitorBootstrapPromise: Promise<unknown> | null = null;

export function makeAmenKey(
  targetType: AmenTargetType,
  targetId: string
): string {
  return `${targetType}:${targetId}`;
}

export function isAmenKeyPending(key: string): boolean {
  return inFlightReactionKeys.has(key);
}

export function acquireAmenKeyLock(key: string): boolean {
  if (inFlightReactionKeys.has(key)) {
    return false;
  }
  inFlightReactionKeys.add(key);
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent<AmenPendingEventDetail>(AMEN_PENDING_EVENT, {
        detail: { key, pending: true },
      })
    );
  }
  return true;
}

export function releaseAmenKeyLock(key: string): void {
  if (!inFlightReactionKeys.delete(key)) {
    return;
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent<AmenPendingEventDetail>(AMEN_PENDING_EVENT, {
        detail: { key, pending: false },
      })
    );
  }
}

function isVisitorBootstrapComplete(): boolean {
  if (visitorBootstrapReady) return true;
  if (typeof window === "undefined") return false;
  try {
    if (window.sessionStorage.getItem(AMEN_VISITOR_READY_SESSION_KEY) === "1") {
      visitorBootstrapReady = true;
      return true;
    }
  } catch {
    // Ignore sessionStorage restrictions.
  }
  return false;
}

function markVisitorBootstrapComplete(): void {
  visitorBootstrapReady = true;
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(AMEN_VISITOR_READY_SESSION_KEY, "1");
  } catch {
    // Ignore sessionStorage restrictions.
  }
}

/**
 * Serializes only the first Amen request on a browser that has not yet established
 * `mzp_vid` in this session so concurrent first-time taps across different targets
 * reuse the single cookie returned by the first response.
 */
export async function runWithVisitorBootstrap<T>(
  task: () => Promise<{ ok: boolean; value: T }>
): Promise<T> {
  while (!isVisitorBootstrapComplete() && visitorBootstrapPromise) {
    await visitorBootstrapPromise;
  }

  if (isVisitorBootstrapComplete()) {
    const result = await task();
    return result.value;
  }

  const runPromise = task().then((result) => {
    if (result.ok) {
      markVisitorBootstrapComplete();
    }
    return result;
  });

  const currentBootstrap = runPromise.then(
    () => undefined,
    () => undefined
  );
  visitorBootstrapPromise = currentBootstrap;

  try {
    const result = await runPromise;
    return result.value;
  } finally {
    if (visitorBootstrapPromise === currentBootstrap) {
      visitorBootstrapPromise = null;
    }
  }
}

export function resetAmenClientStateForTests(): void {
  inFlightReactionKeys.clear();
  visitorBootstrapReady = false;
  visitorBootstrapPromise = null;
}

export function parseAmenReactedMap(raw: string | null): Record<string, true> {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const clean: Record<string, true> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (
        value === true &&
        (key.startsWith("sermon:") || key.startsWith("testimony:")) &&
        key.length <= 80
      ) {
        clean[key] = true;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function parseAmenCrossTabSync(
  raw: string | null
): AmenCrossTabSyncPayload | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    const obj = parsed as Record<string, unknown>;
    const key = typeof obj.key === "string" ? obj.key : "";
    const reacted = typeof obj.reacted === "boolean" ? obj.reacted : null;
    const amenCount =
      typeof obj.amenCount === "number" &&
      Number.isFinite(obj.amenCount) &&
      obj.amenCount >= 0
        ? obj.amenCount
        : null;
    const ts =
      typeof obj.ts === "number" && Number.isFinite(obj.ts) ? obj.ts : 0;

    if (
      (!key.startsWith("sermon:") && !key.startsWith("testimony:")) ||
      key.length > 80 ||
      reacted === null ||
      amenCount === null
    ) {
      return null;
    }
    return { key, reacted, amenCount, ts };
  } catch {
    return null;
  }
}

export function publishAmenCrossTabSync(detail: AmenChangeEventDetail): void {
  if (typeof window === "undefined") return;
  try {
    const payload: AmenCrossTabSyncPayload = {
      key: detail.key,
      reacted: detail.reacted,
      amenCount: Math.max(0, detail.amenCount),
      ts: Date.now(),
    };
    window.localStorage.setItem(AMEN_SYNC_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
}

export function readAmenReactedMap(): Record<string, true> {
  if (typeof window === "undefined") return {};
  try {
    return parseAmenReactedMap(
      window.localStorage.getItem(AMEN_REACTED_STORAGE_KEY)
    );
  } catch {
    return {};
  }
}

export function hasReactedAmen(key: string): boolean {
  return readAmenReactedMap()[key] === true;
}

export function setReactedAmen(key: string, reacted: boolean): void {
  if (typeof window === "undefined") return;
  try {
    const map = readAmenReactedMap();
    if (reacted) {
      // Delete and re-insert so insertion order tracks most-recent items for bounding.
      delete map[key];
      map[key] = true;
      const keys = Object.keys(map);
      while (keys.length > MAX_STORED_REACTIONS) {
        const oldest = keys.shift();
        if (oldest) {
          delete map[oldest];
        }
      }
    } else {
      delete map[key];
    }
    window.localStorage.setItem(AMEN_REACTED_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota or private-mode restrictions; server remains authoritative.
  }
}

export function dispatchAmenChange(detail: AmenChangeEventDetail): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<AmenChangeEventDetail>(AMEN_CHANGE_EVENT, { detail })
  );
}
