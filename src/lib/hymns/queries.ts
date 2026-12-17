import { createSupabasePublicClient } from "@/lib/supabase/public";
import type {
  CustomNotice,
  FontScale,
  HymnPublicRecord,
  HymnRow,
  HymnStanza,
  Json,
  LiveProjectionSnapshot,
  LiveProjectionStateRow,
  ProjectionLanguage,
  ProjectionMode,
  QrOverlayType,
  SlideType,
} from "@/types/database";

export const HYMNS_CACHE_TAG = "hymns";

function parseStanzasJson(raw: Json | null): HymnStanza[] | null {
  if (!Array.isArray(raw)) return null;
  const parsed: HymnStanza[] = [];
  for (const item of raw) {
    if (
      item &&
      typeof item === "object" &&
      !Array.isArray(item) &&
      typeof item.number === "number" &&
      Array.isArray(item.lines)
    ) {
      const lines = item.lines.filter(
        (line): line is string => typeof line === "string"
      );
      if (lines.length > 0) {
        parsed.push({ number: item.number, lines });
      }
    }
  }
  return parsed.length > 0 ? parsed : null;
}

function parseChorusJson(raw: Json | null): string[] | null {
  if (!Array.isArray(raw)) return null;
  const lines = raw.filter((line): line is string => typeof line === "string");
  return lines.length > 0 ? lines : null;
}

export function mapHymnRowToPublicRecord(row: HymnRow): HymnPublicRecord {
  return {
    id: row.id,
    hymn_number: row.hymn_number,
    category: row.category,
    author: row.author,
    tune: row.tune,
    title_en: row.title_en,
    stanzas_en: parseStanzasJson(row.stanzas_en) ?? [],
    chorus_en: parseChorusJson(row.chorus_en),
    title_yo: row.title_yo,
    stanzas_yo: parseStanzasJson(row.stanzas_yo),
    chorus_yo: parseChorusJson(row.chorus_yo),
    is_published: row.is_published,
    updated_at: row.updated_at,
  };
}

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
        (n): n is number => typeof n === "number" && Number.isInteger(n) && n > 0
      )
    : [];

  return {
    id: row.id,
    mode: (row.mode as ProjectionMode) || "logo",
    active_hymn_number: row.active_hymn_number,
    language: (row.language as ProjectionLanguage) || "en",
    slide_type: (row.slide_type as SlideType) || "title",
    stanza_index: row.stanza_index,
    custom_notice: parsedNotice,
    qr_overlay: (row.qr_overlay as QrOverlayType) || "none",
    font_scale: (row.font_scale as FontScale) || "normal",
    queue: parsedQueue,
    revision: Number(row.revision) || 0,
    updated_at: row.updated_at,
  };
}

export interface HymnsCatalogVersion {
  version: string;
  count: number;
  maxUpdatedAt: string | null;
}

export class HymnsCatalogUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "HymnsCatalogUnavailableError";
  }
}

const HYMNS_PAGE_SIZE = 1000;
const MAX_HYMN_NUMBER = 9999;

export async function getCachedPublishedHymns(): Promise<HymnPublicRecord[]> {
  const supabase = createSupabasePublicClient();
  if (!supabase) {
    throw new HymnsCatalogUnavailableError(
      "Public Supabase client is not configured."
    );
  }

  const allRows: HymnRow[] = [];
  let lastHymnNumber = 0;
  let expectedTotal: number | null = null;

  while (lastHymnNumber < MAX_HYMN_NUMBER) {
    const baseQuery = supabase
      .from("hymns")
      .select("*", allRows.length === 0 ? { count: "exact" } : undefined)
      .eq("is_published", true);

    const { data, count, error } = await (
      lastHymnNumber > 0
        ? baseQuery.gt("hymn_number", lastHymnNumber)
        : baseQuery
    )
      .order("hymn_number", { ascending: true })
      .limit(HYMNS_PAGE_SIZE);

    if (error || !data) {
      throw new HymnsCatalogUnavailableError(
        error?.message || "Failed to load published hymns."
      );
    }

    if (expectedTotal === null && typeof count === "number") {
      expectedTotal = count;
    }

    if (data.length === 0) {
      break;
    }

    allRows.push(...data);
    const lastRow = data[data.length - 1];
    if (!lastRow || lastRow.hymn_number <= lastHymnNumber) {
      break;
    }
    lastHymnNumber = lastRow.hymn_number;

    if (
      expectedTotal !== null
        ? allRows.length >= expectedTotal
        : data.length < HYMNS_PAGE_SIZE
    ) {
      break;
    }
  }

  return allRows.map(mapHymnRowToPublicRecord);
}

export async function getCachedHymnsVersion(): Promise<HymnsCatalogVersion> {
  const supabase = createSupabasePublicClient();
  if (!supabase) {
    throw new HymnsCatalogUnavailableError(
      "Public Supabase client is not configured."
    );
  }

  const [countRes, latestRes] = await Promise.all([
    supabase
      .from("hymns")
      .select("id", { count: "exact", head: true })
      .eq("is_published", true),
    supabase
      .from("hymns")
      .select("updated_at")
      .eq("is_published", true)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (countRes.error || countRes.count === null || latestRes.error) {
    throw new HymnsCatalogUnavailableError(
      countRes.error?.message ||
        latestRes.error?.message ||
        "Failed to read hymnal catalog version."
    );
  }

  const count = countRes.count;
  const maxUpdatedAt = latestRes.data?.updated_at ?? null;
  const version = `${count}:${maxUpdatedAt ?? "none"}`;
  return { version, count, maxUpdatedAt };
}

export async function getPublishedHymnByNumber(
  hymnNumber: number
): Promise<HymnPublicRecord | null> {
  const supabase = createSupabasePublicClient();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from("hymns")
    .select("*")
    .eq("is_published", true)
    .eq("hymn_number", hymnNumber)
    .maybeSingle();

  if (error || !data) return null;
  return mapHymnRowToPublicRecord(data);
}
