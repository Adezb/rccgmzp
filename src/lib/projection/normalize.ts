import { getDefaultCustomSlideImageFit } from "@/lib/projection/slides";
import type {
  CustomNotice,
  CustomSlide,
  CustomSlideBackgroundPreset,
  CustomSlideChromeStyle,
  CustomSlideImageBackdrop,
  CustomSlideImageFit,
  FontScale,
  LiveProjectionSnapshot,
  LiveProjectionStateRow,
  ProjectionLanguage,
  ProjectionMode,
  QrOverlayType,
  SlideType,
  VideoAnnouncement,
  VideoPlaybackStatus,
} from "@/types/database";

const VALID_CHROME_STYLES = new Set<CustomSlideChromeStyle>([
  "branded_header",
  "clean_banner",
  "image_only",
]);

const VALID_IMAGE_FITS = new Set<CustomSlideImageFit>(["contain", "cover"]);

const VALID_IMAGE_BACKDROPS = new Set<CustomSlideImageBackdrop>([
  "ambient_blur",
  "preset",
  "black",
]);

const VALID_BG_PRESETS = new Set<CustomSlideBackgroundPreset>([
  "navy_classic",
  "royal_gold",
  "worship_violet",
  "dawn_amber",
  "charcoal_dark",
]);

const VALID_PLAYBACK_STATUS = new Set<VideoPlaybackStatus>([
  "idle",
  "playing",
  "paused",
]);

const VALID_SLIDE_TYPES = new Set<SlideType>([
  "title",
  "stanza",
  "chorus",
  "notice",
  "custom",
  "video",
  "anthem",
]);

const VALID_FONT_SCALES = new Set<FontScale>([
  "normal",
  "large",
  "xlarge",
  "xxlarge",
]);

const VALID_QR_OVERLAYS = new Set<QrOverlayType>([
  "none",
  "hymns",
  "give",
  "testimonies",
  "welcome",
]);

function asOptionalTrimmedString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parseCustomSlides(raw: unknown): CustomSlide[] {
  if (!Array.isArray(raw)) return [];
  const result: CustomSlide[] = [];

  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    const id = asOptionalTrimmedString(obj.id);
    if (!id) continue;

    const chromeStyle =
      typeof obj.chrome_style === "string" &&
      VALID_CHROME_STYLES.has(obj.chrome_style as CustomSlideChromeStyle)
        ? (obj.chrome_style as CustomSlideChromeStyle)
        : "branded_header";

    const backgroundPreset =
      typeof obj.background_preset === "string" &&
      VALID_BG_PRESETS.has(
        obj.background_preset as CustomSlideBackgroundPreset
      )
        ? (obj.background_preset as CustomSlideBackgroundPreset)
        : "navy_classic";

    const bgUrl = asOptionalTrimmedString(obj.background_image_url);
    const bgPath = asOptionalTrimmedString(obj.background_storage_path);
    const rawScrim =
      typeof obj.scrim_opacity === "number" &&
      Number.isFinite(obj.scrim_opacity)
        ? Math.round(obj.scrim_opacity)
        : chromeStyle === "image_only"
          ? 0
          : 55;
    const scrimOpacity = Math.min(85, Math.max(0, rawScrim));
    const imageFit =
      typeof obj.image_fit === "string" &&
      VALID_IMAGE_FITS.has(obj.image_fit as CustomSlideImageFit)
        ? (obj.image_fit as CustomSlideImageFit)
        : getDefaultCustomSlideImageFit(chromeStyle);
    const imageBackdrop =
      typeof obj.image_backdrop === "string" &&
      VALID_IMAGE_BACKDROPS.has(obj.image_backdrop as CustomSlideImageBackdrop)
        ? (obj.image_backdrop as CustomSlideImageBackdrop)
        : "ambient_blur";

    result.push({
      id,
      kicker: asOptionalTrimmedString(obj.kicker),
      heading: asOptionalTrimmedString(obj.heading),
      body: asOptionalTrimmedString(obj.body),
      footer_badge: asOptionalTrimmedString(obj.footer_badge),
      chrome_style: chromeStyle,
      background_preset: backgroundPreset,
      background_image_url: bgUrl && bgPath ? bgUrl : null,
      background_storage_path: bgUrl && bgPath ? bgPath : null,
      scrim_opacity: scrimOpacity,
      image_fit: imageFit,
      image_backdrop: imageBackdrop,
    });
  }

  return result;
}

function parseVideoAnnouncement(raw: unknown): VideoAnnouncement | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;

  const url = asOptionalTrimmedString(obj.url);
  const storagePath = asOptionalTrimmedString(obj.storage_path);
  const title = asOptionalTrimmedString(obj.title);
  if (!url || !storagePath || !title) return null;

  const sizeBytes =
    typeof obj.size_bytes === "number" && Number.isFinite(obj.size_bytes)
      ? Math.max(1, Math.round(obj.size_bytes))
      : 1;
  const uploadedAt =
    asOptionalTrimmedString(obj.uploaded_at) ?? new Date(0).toISOString();
  const playbackStatus =
    typeof obj.playback_status === "string" &&
    VALID_PLAYBACK_STATUS.has(obj.playback_status as VideoPlaybackStatus)
      ? (obj.playback_status as VideoPlaybackStatus)
      : "idle";
  const seekTime =
    typeof obj.seek_time === "number" && Number.isFinite(obj.seek_time)
      ? Math.max(0, obj.seek_time)
      : 0;
  const commandSeq =
    typeof obj.command_seq === "number" && Number.isFinite(obj.command_seq)
      ? Math.max(0, Math.round(obj.command_seq))
      : 0;
  const muted = typeof obj.muted === "boolean" ? obj.muted : false;

  return {
    url,
    storage_path: storagePath,
    title,
    size_bytes: sizeBytes,
    uploaded_at: uploadedAt,
    playback_status: playbackStatus,
    seek_time: seekTime,
    command_seq: commandSeq,
    muted,
  };
}

/**
 * Normalizes a database `live_projection_state` row into a strongly-typed
 * `LiveProjectionSnapshot` shared across server queries, APIs, and Realtime clients.
 */
export function mapProjectionRowToSnapshot(
  row: LiveProjectionStateRow | null
): LiveProjectionSnapshot {
  if (!row) {
    return {
      id: 1,
      mode: "logo",
      active_hymn_number: null,
      language: "en",
      slide_type: "title",
      stanza_index: 0,
      custom_notice: null,
      custom_slides: [],
      active_custom_slide_id: null,
      video_announcement: null,
      qr_overlay: "none",
      font_scale: "normal",
      queue: [],
      revision: 0,
      updated_at: new Date(0).toISOString(),
    };
  }

  let parsedNotice: CustomNotice | null = null;
  if (
    row.custom_notice &&
    typeof row.custom_notice === "object" &&
    !Array.isArray(row.custom_notice)
  ) {
    const obj = row.custom_notice as Record<string, unknown>;
    if (typeof obj.heading === "string" && typeof obj.body === "string") {
      parsedNotice = {
        heading: obj.heading,
        body: obj.body,
        reference: typeof obj.reference === "string" ? obj.reference : null,
      };
    }
  }

  const parsedQueue = Array.isArray(row.queue)
    ? row.queue.filter(
        (n): n is number =>
          typeof n === "number" && Number.isInteger(n) && n > 0
      )
    : [];

  const normalizedSlideType =
    typeof row.slide_type === "string" &&
    VALID_SLIDE_TYPES.has(row.slide_type as SlideType)
      ? (row.slide_type as SlideType)
      : "title";

  const normalizedFontScale =
    typeof row.font_scale === "string" &&
    VALID_FONT_SCALES.has(row.font_scale as FontScale)
      ? (row.font_scale as FontScale)
      : "normal";

  const normalizedQrOverlay =
    typeof row.qr_overlay === "string" &&
    VALID_QR_OVERLAYS.has(row.qr_overlay as QrOverlayType)
      ? (row.qr_overlay as QrOverlayType)
      : "none";

  return {
    id: row.id,
    mode: (row.mode as ProjectionMode) || "logo",
    active_hymn_number: row.active_hymn_number,
    language: (row.language as ProjectionLanguage) || "en",
    slide_type: normalizedSlideType,
    stanza_index: row.stanza_index,
    custom_notice: parsedNotice,
    custom_slides: parseCustomSlides(row.custom_slides),
    active_custom_slide_id: asOptionalTrimmedString(row.active_custom_slide_id),
    video_announcement: parseVideoAnnouncement(row.video_announcement),
    qr_overlay: normalizedQrOverlay,
    font_scale: normalizedFontScale,
    queue: parsedQueue,
    revision: Number(row.revision) || 0,
    updated_at: row.updated_at,
  };
}
