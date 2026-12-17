import { DEFAULT_SITE_URL } from "@/lib/metadata";
import type {
  CustomNotice,
  FontScale,
  HymnPublicRecord,
  HymnStanza,
  LiveProjectionSnapshot,
  ProjectionLanguage,
  ProjectionMode,
  QrOverlayType,
  SlideType,
} from "@/types/database";

export const PROJECTION_BROADCAST_EVENT = "projection_state";
export const DEFAULT_PROJECTION_TOPIC = "sanctuary:projection";

export interface ProjectionBroadcastPayload {
  state: LiveProjectionSnapshot;
  activeHymn: HymnPublicRecord | null;
}

export interface ResolvedHymnLanguageContent {
  effectiveLanguage: ProjectionLanguage;
  fallbackToEnglish: boolean;
  title: string;
  stanzas: HymnStanza[];
  chorus: string[] | null;
}

/**
 * Resolves the active language lyrics for a hymn, safely falling back to English when
 * Yoruba lyrics are not yet populated so sanctuary screens never render blank.
 */
export function resolveHymnLanguageContent(
  hymn: HymnPublicRecord,
  requestedLanguage: ProjectionLanguage
): ResolvedHymnLanguageContent {
  const hasYoruba = Boolean(
    hymn.title_yo && hymn.stanzas_yo && hymn.stanzas_yo.length > 0
  );

  if (requestedLanguage === "yo" && hasYoruba) {
    return {
      effectiveLanguage: "yo",
      fallbackToEnglish: false,
      title: hymn.title_yo as string,
      stanzas: hymn.stanzas_yo as HymnStanza[],
      chorus: hymn.chorus_yo ?? null,
    };
  }

  return {
    effectiveLanguage: "en",
    fallbackToEnglish: requestedLanguage === "yo" && !hasYoruba,
    title: hymn.title_en,
    stanzas: hymn.stanzas_en,
    chorus: hymn.chorus_en ?? null,
  };
}

export interface SlidePosition {
  slide_type: SlideType;
  stanza_index: number;
}

/**
 * Computes the next worship slide position, interleaving Chorus after each stanza when present.
 */
export function getNextSlidePosition(
  current: SlidePosition,
  stanzaCount: number,
  hasChorus: boolean
): SlidePosition {
  if (stanzaCount <= 0) {
    return { slide_type: "title", stanza_index: 0 };
  }

  if (current.slide_type === "notice") {
    return { slide_type: "title", stanza_index: 0 };
  }

  if (current.slide_type === "title") {
    return { slide_type: "stanza", stanza_index: 0 };
  }

  if (current.slide_type === "stanza") {
    const safeIndex = Math.min(Math.max(current.stanza_index, 0), stanzaCount - 1);
    if (hasChorus) {
      return { slide_type: "chorus", stanza_index: safeIndex };
    }
    if (safeIndex + 1 < stanzaCount) {
      return { slide_type: "stanza", stanza_index: safeIndex + 1 };
    }
    return { slide_type: "stanza", stanza_index: safeIndex };
  }

  // Currently on chorus
  const nextIndex = current.stanza_index + 1;
  if (nextIndex < stanzaCount) {
    return { slide_type: "stanza", stanza_index: nextIndex };
  }
  return { slide_type: "chorus", stanza_index: Math.max(0, stanzaCount - 1) };
}

/**
 * Computes the previous worship slide position.
 */
export function getPrevSlidePosition(
  current: SlidePosition,
  stanzaCount: number,
  hasChorus: boolean
): SlidePosition {
  if (stanzaCount <= 0 || current.slide_type === "title" || current.slide_type === "notice") {
    return { slide_type: "title", stanza_index: 0 };
  }

  const safeIndex = Math.min(Math.max(current.stanza_index, 0), stanzaCount - 1);

  if (current.slide_type === "chorus") {
    return { slide_type: "stanza", stanza_index: safeIndex };
  }

  // Currently on stanza
  if (safeIndex === 0) {
    return { slide_type: "title", stanza_index: 0 };
  }

  if (hasChorus) {
    return { slide_type: "chorus", stanza_index: safeIndex - 1 };
  }

  return { slide_type: "stanza", stanza_index: safeIndex - 1 };
}

/**
 * Resolves the QR target URL and short label (context-aware for active hymns per Refinement 5).
 */
export function resolveQrOverlayTarget(options: {
  qrOverlay: QrOverlayType;
  mode: ProjectionMode;
  activeHymnNumber: number | null;
  siteUrl?: string;
}): { url: string; caption: string } | null {
  if (options.qrOverlay === "none" || options.mode === "blank") {
    return null;
  }

  const baseUrl = (options.siteUrl ?? DEFAULT_SITE_URL).replace(/\/+$/, "");

  if (options.qrOverlay === "hymns") {
    const hasActiveWorshipHymn =
      options.activeHymnNumber != null &&
      (options.mode === "fullscreen" || options.mode === "lower_third");
    if (hasActiveWorshipHymn) {
      return {
        url: `${baseUrl}/hymns/${options.activeHymnNumber}`,
        caption: `Scan for Hymn #${options.activeHymnNumber}`,
      };
    }
    return {
      url: `${baseUrl}/hymns`,
      caption: "Scan for Offline Hymns",
    };
  }

  if (options.qrOverlay === "give") {
    return {
      url: `${baseUrl}/give`,
      caption: "Scan to Give",
    };
  }

  return {
    url: `${baseUrl}/testimonies`,
    caption: "Scan to Testify",
  };
}

const FONT_SCALE_MULTIPLIER: Record<FontScale, number> = {
  normal: 1.0,
  large: 1.15,
  xlarge: 1.3,
};

/**
 * Returns an initial base font size (in rem for a 1080p full-screen stage) and vw factor
 * tuned for back-row sanctuary TV legibility before ResizeObserver fine-tuning.
 */
export function computeBaseSlideRem(
  lines: ReadonlyArray<string>,
  fontScale: FontScale,
  mode: ProjectionMode
): number {
  const lineCount = Math.max(1, lines.length);
  const maxChars = lines.reduce((acc, line) => Math.max(acc, line.length), 0);

  let baseRem: number;
  if (mode === "lower_third") {
    if (lineCount <= 2 && maxChars <= 48) {
      baseRem = 2.65;
    } else if (lineCount <= 4 && maxChars <= 58) {
      baseRem = 2.15;
    } else {
      baseRem = 1.75;
    }
  } else {
    if (lineCount <= 4 && maxChars <= 38) {
      baseRem = 4.6;
    } else if (lineCount <= 6 && maxChars <= 52) {
      baseRem = 3.7;
    } else {
      baseRem = 2.95;
    }
  }

  return Number((baseRem * FONT_SCALE_MULTIPLIER[fontScale]).toFixed(2));
}

function isSameCustomNotice(
  a: CustomNotice | null,
  b: CustomNotice | null
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.heading === b.heading &&
    a.body === b.body &&
    (a.reference ?? null) === (b.reference ?? null)
  );
}

function isSameQueue(
  a: ReadonlyArray<number>,
  b: ReadonlyArray<number>
): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/**
 * Re-applies only fields changed between base and pending onto the current
 * authoritative snapshot, preserving concurrent updates from other sessions.
 */
export function applyConflictedProjectionDiff(
  current: LiveProjectionSnapshot,
  base: LiveProjectionSnapshot,
  pending: LiveProjectionSnapshot
): LiveProjectionSnapshot {
  const next: LiveProjectionSnapshot = {
    ...current,
    queue: [...current.queue],
    custom_notice: current.custom_notice ? { ...current.custom_notice } : null,
  };

  const slideGroupChanged =
    pending.active_hymn_number !== base.active_hymn_number ||
    pending.slide_type !== base.slide_type ||
    pending.stanza_index !== base.stanza_index ||
    pending.language !== base.language;

  if (pending.mode !== base.mode) {
    next.mode = pending.mode;
  }
  if (slideGroupChanged) {
    next.active_hymn_number = pending.active_hymn_number;
    next.slide_type = pending.slide_type;
    next.stanza_index = pending.stanza_index;
    next.language = pending.language;
  }
  if (!isSameCustomNotice(pending.custom_notice, base.custom_notice)) {
    next.custom_notice = pending.custom_notice
      ? { ...pending.custom_notice }
      : null;
  }
  if (pending.qr_overlay !== base.qr_overlay) {
    next.qr_overlay = pending.qr_overlay;
  }
  if (pending.font_scale !== base.font_scale) {
    next.font_scale = pending.font_scale;
  }
  if (!isSameQueue(pending.queue, base.queue)) {
    next.queue = [...pending.queue];
  }

  return next;
}
