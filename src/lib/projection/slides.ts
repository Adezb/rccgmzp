import type {
  CustomSlide,
  CustomSlideBackgroundPreset,
  CustomSlideChromeStyle,
  CustomSlideImageBackdrop,
  CustomSlideImageFit,
} from "@/types/database";

export const MAX_CUSTOM_SLIDES = 25;

export interface BackgroundPresetConfig {
  id: CustomSlideBackgroundPreset;
  label: string;
  swatchClass: string;
  stageStyle: string;
}

export const CUSTOM_SLIDE_BACKGROUND_PRESETS: Readonly<
  Record<CustomSlideBackgroundPreset, BackgroundPresetConfig>
> = {
  navy_classic: {
    id: "navy_classic",
    label: "Sanctuary Navy",
    swatchClass: "bg-[radial-gradient(ellipse_at_top,#122b54_0%,#0b1d3a_48%,#081428_100%)]",
    stageStyle:
      "radial-gradient(ellipse at top, #122b54 0%, #0b1d3a 48%, #081428 100%)",
  },
  royal_gold: {
    id: "royal_gold",
    label: "Royal Gold & Navy",
    swatchClass: "bg-[linear-gradient(135deg,#0b1d3a_0%,#16325c_55%,#6b4e06_100%)]",
    stageStyle:
      "linear-gradient(135deg, #0b1d3a 0%, #16325c 55%, #6b4e06 100%)",
  },
  worship_violet: {
    id: "worship_violet",
    label: "Worship Violet",
    swatchClass: "bg-[radial-gradient(ellipse_at_top,#3b1d5e_0%,#1f103d_55%,#0e0720_100%)]",
    stageStyle:
      "radial-gradient(ellipse at top, #3b1d5e 0%, #1f103d 55%, #0e0720 100%)",
  },
  dawn_amber: {
    id: "dawn_amber",
    label: "Dawn Amber",
    swatchClass: "bg-[linear-gradient(135deg,#1d1208_0%,#5c340b_52%,#9a5b13_100%)]",
    stageStyle:
      "linear-gradient(135deg, #1d1208 0%, #5c340b 52%, #9a5b13 100%)",
  },
  charcoal_dark: {
    id: "charcoal_dark",
    label: "Broadcast Charcoal",
    swatchClass: "bg-[radial-gradient(circle_at_top,#262b36_0%,#14171f_60%,#0a0c10_100%)]",
    stageStyle:
      "radial-gradient(circle at top, #262b36 0%, #14171f 60%, #0a0c10 100%)",
  },
};

export const CUSTOM_SLIDE_KICKER_PRESETS: ReadonlyArray<{
  label: string;
  value: string;
}> = [
  { label: "None", value: "" },
  { label: "Order of Service", value: "Order of Service" },
  { label: "Worship Session", value: "Worship Session" },
  { label: "Bible Reading", value: "Bible Reading" },
  { label: "Tithe & Offering", value: "Tithe & Offering" },
  { label: "Special Ministration", value: "Special Ministration" },
  { label: "Choir Ministration", value: "Choir Ministration" },
  { label: "The Word", value: "The Word" },
  { label: "Announcement", value: "Announcement" },
  { label: "Welcome", value: "Welcome" },
  { label: "Church Anthem", value: "Church Anthem" },
];

export const CUSTOM_SLIDE_CHROME_OPTIONS: ReadonlyArray<{
  id: CustomSlideChromeStyle;
  label: string;
  description: string;
}> = [
  {
    id: "branded_header",
    label: "Branded Header",
    description: "Parish crest + optional kicker & badge",
  },
  {
    id: "clean_banner",
    label: "Clean Banner",
    description: "Centered typography with zero top bar",
  },
  {
    id: "image_only",
    label: "Image Only",
    description: "Full flyer or graphic with zero text overlay",
  },
];

export const CUSTOM_SLIDE_IMAGE_FIT_OPTIONS: ReadonlyArray<{
  id: CustomSlideImageFit;
  label: string;
  description: string;
}> = [
  {
    id: "contain",
    label: "Fit Full Flyer (No Crop)",
    description: "Shows entire portrait, square, or landscape graphic",
  },
  {
    id: "cover",
    label: "Fill 16:9 Screen (Crop)",
    description: "Edge-to-edge full-bleed widescreen fill",
  },
];

export const CUSTOM_SLIDE_IMAGE_BACKDROP_OPTIONS: ReadonlyArray<{
  id: CustomSlideImageBackdrop;
  label: string;
}> = [
  { id: "ambient_blur", label: "Ambient Blur" },
  { id: "preset", label: "Theme Gradient" },
  { id: "black", label: "Black" },
];

/**
 * Returns the smart default image fit for a slide layout style.
 * Image-only flyers default to uncropped `contain`; text-bearing slides default to `cover`.
 */
export function getDefaultCustomSlideImageFit(
  chromeStyle: CustomSlideChromeStyle
): CustomSlideImageFit {
  return chromeStyle === "image_only" ? "contain" : "cover";
}

/**
 * Resolves the effective image fit for a saved or draft slide, maintaining backward
 * compatibility with legacy JSONB slides that omit `image_fit`.
 */
export function resolveCustomSlideImageFit(
  slide: Pick<CustomSlide, "chrome_style" | "image_fit">
): CustomSlideImageFit {
  if (slide.image_fit === "contain" || slide.image_fit === "cover") {
    return slide.image_fit;
  }
  return getDefaultCustomSlideImageFit(slide.chrome_style);
}

/**
 * Resolves the effective margin backdrop when `image_fit` is `contain`.
 */
export function resolveCustomSlideImageBackdrop(
  slide: Pick<CustomSlide, "image_backdrop">
): CustomSlideImageBackdrop {
  if (
    slide.image_backdrop === "ambient_blur" ||
    slide.image_backdrop === "preset" ||
    slide.image_backdrop === "black"
  ) {
    return slide.image_backdrop;
  }
  return "ambient_blur";
}

export interface SundayOrderTemplateSeed {
  label: string;
  kicker: string | null;
  heading: string;
  body: string | null;
  footer_badge: string | null;
  chrome_style: CustomSlideChromeStyle;
  background_preset: CustomSlideBackgroundPreset;
}

export const SUNDAY_ORDER_TEMPLATES: ReadonlyArray<SundayOrderTemplateSeed> = [
  {
    label: "Praise & Worship",
    kicker: "Worship Session",
    heading: "PRAISE & WORSHIP",
    body: "Enter into His gates with thanksgiving, and into His courts with praise.",
    footer_badge: "Psalm 100:4",
    chrome_style: "clean_banner",
    background_preset: "worship_violet",
  },
  {
    label: "Bible Reading",
    kicker: "Bible Reading",
    heading: "BIBLE READING",
    body: "Please open your Bibles as we read the Word of God together.",
    footer_badge: null,
    chrome_style: "branded_header",
    background_preset: "navy_classic",
  },
  {
    label: "Tithe & Offering",
    kicker: "Tithe & Offering",
    heading: "TITHE & OFFERING",
    body: "Ecobank · 4432026642 (General Offering & Tithe)\nJubilee-Life · 0001279272 (Zion Basilica Building Fund)",
    footer_badge: "2 Corinthians 9:7",
    chrome_style: "branded_header",
    background_preset: "royal_gold",
  },
  {
    label: "Hymn",
    kicker: "Order of Service",
    heading: "CONGREGATIONAL HYMN",
    body: "Please rise and open your hymnal or scan the QR code to sing along.",
    footer_badge: null,
    chrome_style: "clean_banner",
    background_preset: "navy_classic",
  },
  {
    label: "Special Ministration",
    kicker: "Special Ministration",
    heading: "SPECIAL MINISTRATION",
    body: "Youth / Children Church / Special Anthem",
    footer_badge: null,
    chrome_style: "clean_banner",
    background_preset: "dawn_amber",
  },
  {
    label: "Choir Ministration",
    kicker: "Choir Ministration",
    heading: "CHOIR MINISTRATION",
    body: "Mount Zion Parish Sanctuary Choir",
    footer_badge: null,
    chrome_style: "clean_banner",
    background_preset: "navy_classic",
  },
  {
    label: "Charge",
    kicker: "Order of Service",
    heading: "THE PASTORAL CHARGE",
    body: "Short Word of Exhortation",
    footer_badge: null,
    chrome_style: "clean_banner",
    background_preset: "dawn_amber",
  },
  {
    label: "Sermon",
    kicker: "The Word",
    heading: "THE SERMON",
    body: "Prepare your heart to receive the engrafted Word of God.",
    footer_badge: null,
    chrome_style: "branded_header",
    background_preset: "royal_gold",
  },
  {
    label: "Announcement",
    kicker: "Announcement",
    heading: "PARISH ANNOUNCEMENTS",
    body: "Please stay attentive for this week's parish notices and fellowship times.",
    footer_badge: null,
    chrome_style: "branded_header",
    background_preset: "navy_classic",
  },
  {
    label: "First Timer",
    kicker: "Welcome",
    heading: "WELCOME, FIRST TIMERS!",
    body: "Warm Welcome to First-Time Worshippers — We are honoured to worship with you today.",
    footer_badge: "RCCG Mount Zion Parish",
    chrome_style: "clean_banner",
    background_preset: "royal_gold",
  },
  {
    label: "Father's Blessing",
    kicker: "Order of Service",
    heading: "THE FATHER'S BLESSING",
    body: "The Lord bless you and keep you; the Lord make His face shine upon you.",
    footer_badge: "Numbers 6:24–26",
    chrome_style: "clean_banner",
    background_preset: "royal_gold",
  },
  {
    label: "Family Song",
    kicker: "Church Anthem",
    heading: "FAMILY SONG",
    body: "Church Anthem — Please stand together in unity and love.",
    footer_badge: null,
    chrome_style: "branded_header",
    background_preset: "charcoal_dark",
  },
  {
    label: "Benediction",
    kicker: "Order of Service",
    heading: "THE BENEDICTION",
    body: "May the grace of our Lord Jesus Christ, the love of God, and the sweet fellowship of the Holy Spirit be with us now and forevermore. Amen.",
    footer_badge: "2 Corinthians 13:14",
    chrome_style: "clean_banner",
    background_preset: "navy_classic",
  },
];

export interface TemplateAdditionPlan {
  toAdd: CustomSlide[];
  addedCount: number;
  alreadyPresentCount: number;
  skippedDueToCap: number;
  isFull: boolean;
}

/**
 * Deduplicates Sunday Order-of-Service templates case-insensitively by heading
 * against existing slides and caps additions to remaining deck slots.
 */
export function computeTemplatesToAdd(
  existingSlides: ReadonlyArray<CustomSlide>,
  templates: ReadonlyArray<SundayOrderTemplateSeed> = SUNDAY_ORDER_TEMPLATES,
  maxSlides: number = MAX_CUSTOM_SLIDES
): TemplateAdditionPlan {
  const remainingSlots = Math.max(0, maxSlides - existingSlides.length);
  const existingHeadings = new Set(
    existingSlides
      .map((s) => (s.heading ?? "").trim().toUpperCase())
      .filter(Boolean)
  );
  const missing = templates.filter(
    (t) => !existingHeadings.has(t.heading.trim().toUpperCase())
  );
  const alreadyPresentCount = templates.length - missing.length;

  if (remainingSlots <= 0) {
    return {
      toAdd: [],
      addedCount: 0,
      alreadyPresentCount,
      skippedDueToCap: missing.length,
      isFull: true,
    };
  }

  const selected = missing.slice(0, remainingSlots);
  return {
    toAdd: selected.map(createSlideFromTemplate),
    addedCount: selected.length,
    alreadyPresentCount,
    skippedDueToCap: missing.length - selected.length,
    isFull: false,
  };
}

export function generateCustomSlideId(): string {
  if (
    typeof globalThis.crypto !== "undefined" &&
    typeof globalThis.crypto.randomUUID === "function"
  ) {
    return globalThis.crypto.randomUUID();
  }
  return `slide-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function createBlankCustomSlide(): CustomSlide {
  return {
    id: generateCustomSlideId(),
    kicker: null,
    heading: "NEW SERVICE SLIDE",
    body: null,
    footer_badge: null,
    chrome_style: "clean_banner",
    background_preset: "navy_classic",
    background_image_url: null,
    background_storage_path: null,
    scrim_opacity: 55,
    image_fit: getDefaultCustomSlideImageFit("clean_banner"),
    image_backdrop: "ambient_blur",
  };
}

export function createSlideFromTemplate(
  template: SundayOrderTemplateSeed
): CustomSlide {
  return {
    id: generateCustomSlideId(),
    kicker: template.kicker,
    heading: template.heading,
    body: template.body,
    footer_badge: template.footer_badge,
    chrome_style: template.chrome_style,
    background_preset: template.background_preset,
    background_image_url: null,
    background_storage_path: null,
    scrim_opacity: 55,
    image_fit: getDefaultCustomSlideImageFit(template.chrome_style),
    image_backdrop: "ambient_blur",
  };
}

export function getNextCustomSlideId(
  slides: ReadonlyArray<CustomSlide>,
  activeSlideId: string | null
): string | null {
  if (slides.length === 0) return null;
  if (!activeSlideId) return slides[0]?.id ?? null;
  const idx = slides.findIndex((s) => s.id === activeSlideId);
  if (idx === -1) return slides[0]?.id ?? null;
  const nextIdx = Math.min(slides.length - 1, idx + 1);
  return slides[nextIdx]?.id ?? null;
}

export function getPrevCustomSlideId(
  slides: ReadonlyArray<CustomSlide>,
  activeSlideId: string | null
): string | null {
  if (slides.length === 0) return null;
  if (!activeSlideId) return slides[0]?.id ?? null;
  const idx = slides.findIndex((s) => s.id === activeSlideId);
  if (idx === -1) return slides[0]?.id ?? null;
  const prevIdx = Math.max(0, idx - 1);
  return slides[prevIdx]?.id ?? null;
}
