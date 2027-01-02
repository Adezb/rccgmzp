import type { SupabaseClient } from "@supabase/supabase-js";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import type {
  Database,
  HymnPickerOption,
  HymnPublicRecord,
  HymnRow,
  HymnStanza,
  Json,
} from "@/types/database";

export { mapProjectionRowToSnapshot } from "@/lib/projection/normalize";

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

export interface AdminHymnPickerResult {
  options: HymnPickerOption[];
  loadError: string | null;
}

/**
 * Fetches lightweight hymn options (number, English/Yoruba title, publish status)
 * for the admin SermonForm picker, ensuring an already-linked unpublished hymn remains selectable
 * and surfacing an explicit loadError if any page query fails.
 */
export async function getAdminHymnPickerOptions(
  supabase: SupabaseClient<Database>,
  ensureHymnNumber?: number | null
): Promise<AdminHymnPickerResult> {
  try {
    const options: HymnPickerOption[] = [];
    let lastHymnNumber = 0;
    let loadError: string | null = null;

    while (lastHymnNumber < MAX_HYMN_NUMBER) {
      const baseQuery = supabase
        .from("hymns")
        .select("hymn_number, title_en, title_yo, is_published")
        .eq("is_published", true);

      const { data, error } = await (
        lastHymnNumber > 0
          ? baseQuery.gt("hymn_number", lastHymnNumber)
          : baseQuery
      )
        .order("hymn_number", { ascending: true })
        .limit(HYMNS_PAGE_SIZE);

      if (error || !data) {
        loadError = error?.message || "Could not load the hymnal catalog.";
        break;
      }

      if (data.length === 0) {
        break;
      }

      for (const row of data) {
        options.push({
          hymn_number: row.hymn_number,
          title_en: row.title_en,
          title_yo: row.title_yo,
          is_published: row.is_published,
        });
      }

      const lastRow = data[data.length - 1];
      if (!lastRow || lastRow.hymn_number <= lastHymnNumber) {
        break;
      }
      lastHymnNumber = lastRow.hymn_number;
    }

    if (
      typeof ensureHymnNumber === "number" &&
      Number.isInteger(ensureHymnNumber) &&
      ensureHymnNumber > 0 &&
      !options.some((item) => item.hymn_number === ensureHymnNumber)
    ) {
      try {
        const { data: linkedRow, error: linkedError } = await supabase
          .from("hymns")
          .select("hymn_number, title_en, title_yo, is_published")
          .eq("hymn_number", ensureHymnNumber)
          .maybeSingle();

        if (linkedError && !loadError) {
          loadError =
            linkedError.message || "Could not load the attached hymn details.";
        } else if (linkedRow) {
          options.push({
            hymn_number: linkedRow.hymn_number,
            title_en: linkedRow.title_en,
            title_yo: linkedRow.title_yo,
            is_published: linkedRow.is_published,
          });
          options.sort((a, b) => a.hymn_number - b.hymn_number);
        }
      } catch (err) {
        if (!loadError) {
          loadError =
            err instanceof Error
              ? err.message
              : "Could not load the attached hymn details.";
        }
      }
    }

    return { options, loadError };
  } catch (err) {
    return {
      options: [],
      loadError:
        err instanceof Error
          ? err.message
          : "Could not load the hymnal catalog.",
    };
  }
}
