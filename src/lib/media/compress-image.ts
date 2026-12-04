export const IMAGE_MAX_WIDTH = 1600;
export const IMAGE_TARGET_BYTES = 409_600; // 400 KB target
export const IMAGE_BUCKET_MAX_BYTES = 524_288; // 512 KB bucket limit
export const AUDIO_MAX_BYTES = 26_214_400; // 25 MB bucket limit

export interface CompressedImageResult {
  file: File;
  mimeType: "image/webp" | "image/jpeg";
  bytes: number;
  width: number;
  height: number;
}

const QUALITY_STEPS = [0.84, 0.76, 0.68, 0.6, 0.52, 0.44] as const;

async function loadImageSource(
  file: File
): Promise<{ width: number; height: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; cleanup: () => void }> {
  if (typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(file);
    return {
      width: bitmap.width,
      height: bitmap.height,
      draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
      cleanup: () => bitmap.close(),
    };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not decode image file."));
      el.src = objectUrl;
    });
    return {
      width: img.naturalWidth,
      height: img.naturalHeight,
      draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: "image/webp" | "image/jpeg",
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

async function encodeAtWidth(
  source: { width: number; height: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void },
  maxWidth: number,
  baseName: string
): Promise<CompressedImageResult | null> {
  const scale = source.width > maxWidth ? maxWidth / source.width : 1;
  const targetWidth = Math.max(1, Math.round(source.width * scale));
  const targetHeight = Math.max(1, Math.round(source.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D context is unavailable in this browser.");
  }
  source.draw(ctx, targetWidth, targetHeight);

  // Attempt WebP first (targeting <= 400 KB, accepting <= 512 KB).
  let fallbackWebp: Blob | null = null;
  for (const q of QUALITY_STEPS) {
    const blob = await canvasToBlob(canvas, "image/webp", q);
    if (!blob || blob.type !== "image/webp") break;
    if (blob.size <= IMAGE_TARGET_BYTES) {
      return {
        file: new File([blob], `${baseName}.webp`, { type: "image/webp" }),
        mimeType: "image/webp",
        bytes: blob.size,
        width: targetWidth,
        height: targetHeight,
      };
    }
    if (blob.size <= IMAGE_BUCKET_MAX_BYTES && !fallbackWebp) {
      fallbackWebp = blob;
    }
  }

  if (fallbackWebp) {
    return {
      file: new File([fallbackWebp], `${baseName}.webp`, { type: "image/webp" }),
      mimeType: "image/webp",
      bytes: fallbackWebp.size,
      width: targetWidth,
      height: targetHeight,
    };
  }

  // Mobile Safari / fallback JPEG encoding within 512 KB bucket limit.
  let fallbackJpeg: Blob | null = null;
  for (const q of QUALITY_STEPS) {
    const blob = await canvasToBlob(canvas, "image/jpeg", q);
    if (!blob || blob.type !== "image/jpeg") continue;
    if (blob.size <= IMAGE_TARGET_BYTES) {
      return {
        file: new File([blob], `${baseName}.jpg`, { type: "image/jpeg" }),
        mimeType: "image/jpeg",
        bytes: blob.size,
        width: targetWidth,
        height: targetHeight,
      };
    }
    if (blob.size <= IMAGE_BUCKET_MAX_BYTES && !fallbackJpeg) {
      fallbackJpeg = blob;
    }
  }

  if (fallbackJpeg) {
    return {
      file: new File([fallbackJpeg], `${baseName}.jpg`, { type: "image/jpeg" }),
      mimeType: "image/jpeg",
      bytes: fallbackJpeg.size,
      width: targetWidth,
      height: targetHeight,
    };
  }

  return null;
}

/**
 * Compresses an image client-side to WebP (maxWidth 1600px, targeting <= 400 KB)
 * with automatic JPEG fallback within the 512 KB bucket ceiling.
 */
export async function compressImageForUpload(
  file: File
): Promise<CompressedImageResult> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please select a valid image file (PNG, JPEG, or WebP).");
  }

  const baseName =
    file.name.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9-_]/g, "-") || "upload";

  const source = await loadImageSource(file);
  try {
    const primary = await encodeAtWidth(source, IMAGE_MAX_WIDTH, baseName);
    if (primary) return primary;

    const scaledDown = await encodeAtWidth(source, 1200, baseName);
    if (scaledDown) return scaledDown;

    throw new Error(
      "Image remains above 512 KB after compression. Please choose a smaller image."
    );
  } finally {
    source.cleanup();
  }
}

/**
 * Validates that an uploaded sermon audio file is MP3 (audio/mpeg) and <= 25 MB.
 */
export function validateAudioMp3File(
  file: File
): { ok: true } | { ok: false; error: string } {
  const nameLower = file.name.toLowerCase();
  const mimeLower = file.type.toLowerCase();
  const isMp3Mime =
    mimeLower === "audio/mpeg" ||
    mimeLower === "audio/mp3" ||
    (mimeLower === "" && nameLower.endsWith(".mp3"));

  if (!isMp3Mime || !nameLower.endsWith(".mp3")) {
    return {
      ok: false,
      error: "Only MP3 audio files (.mp3, audio/mpeg) are supported.",
    };
  }

  if (file.size <= 0) {
    return { ok: false, error: "Selected audio file is empty." };
  }

  if (file.size > AUDIO_MAX_BYTES) {
    return {
      ok: false,
      error: "MP3 audio file must be 25 MB or smaller.",
    };
  }

  return { ok: true };
}
