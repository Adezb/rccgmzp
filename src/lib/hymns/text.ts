import { DEFAULT_SITE_URL } from "@/lib/metadata";
import type { HymnStanza } from "@/types/database";

/**
 * Strips Unicode combining marks and normalizes whitespace/case for diacritic-insensitive
 * English + Yoruba hymnal search (e.g. "Olorun" matches "Ọlọ́run", "Oluwa" matches "Olúwa").
 */
export function normalizeSearchText(input: string): string {
  return input
    .normalize("NFD")
    .replace(/\p{Mark}+/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Normalizes Yoruba lyrics for crisp display with @fontsource/plus-jakarta-sans.
 * Keeps precomposed dotted vowels/consonants (Ẹ/ẹ, Ọ/ọ, Ṣ/ṣ) in NFC while decomposing
 * syllabic nasals (Ǹ/ǹ, Ḿ/ḿ) that Plus Jakarta Sans omits so GPOS mark positioning renders
 * them with uniform font stroke weight instead of falling back to a system font.
 */
export function normalizeYorubaDisplay(input: string): string {
  return input
    .normalize("NFC")
    .replace(/\u01F8/g, "N\u0300")
    .replace(/\u01F9/g, "n\u0300")
    .replace(/\u1E3E/g, "M\u0301")
    .replace(/\u1E3F/g, "m\u0301");
}

/**
 * Builds a single searchable lowercase string combining title, stanzas, and optional chorus.
 */
export function buildHymnSearchBlob(
  title: string | null | undefined,
  stanzas: ReadonlyArray<HymnStanza> | null | undefined,
  chorus: ReadonlyArray<string> | null | undefined
): string {
  const parts: string[] = [];
  if (title) parts.push(title);
  if (stanzas) {
    for (const stanza of stanzas) {
      parts.push(...stanza.lines);
    }
  }
  if (chorus) {
    parts.push(...chorus);
  }
  return normalizeSearchText(parts.join(" "));
}

/**
 * Performs NFD diacritic-insensitive, multi-word token matching across hymn number,
 * English lyrics, and Yoruba lyrics.
 */
export function matchesHymnSearch(
  query: string,
  hymnNumber: number,
  searchTextEn: string,
  searchTextYo: string
): boolean {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) return true;

  const strippedNumberQuery = normalizedQuery.replace(/^(hymn|#)\s*/i, "");
  if (
    /^\d+$/.test(strippedNumberQuery) &&
    String(hymnNumber).startsWith(strippedNumberQuery)
  ) {
    return true;
  }

  const combined = `${hymnNumber} ${searchTextEn} ${searchTextYo}`;
  const tokens = normalizedQuery.split(" ").filter(Boolean);
  return tokens.every((token) => combined.includes(token));
}

/**
 * Formats a canonical WhatsApp share URL containing the hymn number, bilingual title, and link.
 */
export function buildWhatsAppShareUrl(options: {
  hymnNumber: number;
  titleEn: string;
  titleYo?: string | null;
  siteUrl?: string;
}): string {
  const baseUrl = (options.siteUrl ?? DEFAULT_SITE_URL).replace(/\/+$/, "");
  const canonicalUrl = `${baseUrl}/hymns/${options.hymnNumber}`;
  const titleLine = options.titleYo?.trim()
    ? `RCCG Hymn #${options.hymnNumber} — ${options.titleEn} (${options.titleYo.trim()})`
    : `RCCG Hymn #${options.hymnNumber} — ${options.titleEn}`;

  const message = `${titleLine}\nRead & sing offline on RCCG Mount Zion Parish:\n${canonicalUrl}`;
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

/**
 * Parses blank-line-separated stanza blocks into structured HymnStanza records.
 */
export function parseStanzasText(raw: string): HymnStanza[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  const blocks = trimmed.split(/\r?\n\s*\r?\n+/);
  const stanzas: HymnStanza[] = [];

  for (const block of blocks) {
    const lines = block
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
    if (lines.length > 0) {
      stanzas.push({
        number: stanzas.length + 1,
        lines,
      });
    }
  }

  return stanzas;
}

/**
 * Serializes structured stanzas back into blank-line-separated text blocks for form editing.
 */
export function formatStanzasText(
  stanzas: ReadonlyArray<HymnStanza> | null | undefined
): string {
  if (!stanzas || stanzas.length === 0) return "";
  return stanzas
    .slice()
    .sort((a, b) => a.number - b.number)
    .map((stanza) => stanza.lines.join("\n"))
    .join("\n\n");
}

/**
 * Parses a multiline chorus input into trimmed lines, returning null when blank.
 */
export function parseChorusText(raw: string): string[] | null {
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  return lines.length > 0 ? lines : null;
}

/**
 * Serializes chorus lines back into a multiline string for form editing.
 */
export function formatChorusText(
  chorus: ReadonlyArray<string> | null | undefined
): string {
  if (!chorus || chorus.length === 0) return "";
  return chorus.join("\n");
}
