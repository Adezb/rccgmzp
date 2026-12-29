export const DEFAULT_SERMON_COVER_IMAGE = "/images/sermon-image.webp";

/**
 * Returns true when the given sermon cover URL represents a built-in widescreen fallback.
 */
export function isDefaultSermonCover(src: string | null | undefined): boolean {
  if (!src) return true;
  const normalized = src.trim().split(/[?#]/)[0] ?? "";
  return (
    normalized === DEFAULT_SERMON_COVER_IMAGE ||
    normalized === "/images/default-sermon-cover.webp"
  );
}

/**
 * Safely formats a URL string as a CSS background-image url("...") value.
 */
export function toCssBackgroundImageUrl(rawUrl: string): string {
  const safe = rawUrl.replace(/[\r\n]/g, "").trim();
  return `url(${JSON.stringify(safe)})`;
}

/**
 * Appends Supabase Storage's ?download=<slug>.mp3 query parameter so browsers
 * download sermon audio files rather than streaming in-tab across origins.
 */
export function buildSermonMp3DownloadUrl(audioUrl: string, slug: string): string {
  const safeSlug =
    slug
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, "-")
      .replace(/^-+|-+$/g, "") || "sermon-audio";

  try {
    const url = new URL(audioUrl);
    url.searchParams.set("download", `${safeSlug}.mp3`);
    return url.toString();
  } catch {
    const separator = audioUrl.includes("?") ? "&" : "?";
    return `${audioUrl}${separator}download=${encodeURIComponent(`${safeSlug}.mp3`)}`;
  }
}

/**
 * Extracts the bucket-relative object path from a Supabase Storage public URL.
 */
export function extractStorageObjectPath(
  publicUrl: string | null | undefined,
  bucket: string
): string | null {
  if (!publicUrl) return null;
  const marker = `/storage/v1/object/public/${bucket}/`;
  const idx = publicUrl.indexOf(marker);
  if (idx === -1) return null;

  const afterMarker = publicUrl.slice(idx + marker.length).split(/[?#]/)[0];
  if (!afterMarker) return null;

  try {
    return decodeURIComponent(afterMarker);
  } catch {
    return afterMarker;
  }
}

/**
 * Strips reserved PostgREST .or() filter punctuation from user search strings.
 */
export function sanitizePostgrestSearchTerm(raw: string): string {
  return raw
    .replace(/[,()*%\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}
