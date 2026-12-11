export const DEFAULT_SERMON_COVER_IMAGE = "/images/sermon-image.webp";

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
