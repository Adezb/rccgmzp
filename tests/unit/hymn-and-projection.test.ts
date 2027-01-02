import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockCreateSupabasePublicClient,
  mockRequireActiveAdminApi,
} = vi.hoisted(() => ({
  mockCreateSupabasePublicClient: vi.fn(),
  mockRequireActiveAdminApi: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
}));

vi.mock("@/lib/supabase/public", () => ({
  createSupabasePublicClient: mockCreateSupabasePublicClient,
}));

vi.mock("@/lib/auth/admin", () => ({
  requireActiveAdminApi: mockRequireActiveAdminApi,
}));

import { GET as getHymnsCatalog } from "@/app/api/hymns/catalog/route";
import { GET as getHymnsVersion } from "@/app/api/hymns/version/route";
import { POST as postBulkHymnImport } from "@/app/api/admin/hymns/import/route";
import { DELETE as deletePresenterMedia } from "@/app/api/admin/presenter/media/route";
import { POST as postPresenterMediaSign } from "@/app/api/admin/presenter/media/sign/route";
import { PATCH as patchPresenterState } from "@/app/api/admin/presenter/state/route";
import { GET as getActiveProjection } from "@/app/api/projection/active/route";
import {
  getAdminHymnPickerOptions,
  getCachedHymnsVersion,
  getCachedPublishedHymns,
  HymnsCatalogUnavailableError,
} from "@/lib/hymns/queries";
import {
  buildHymnSearchBlob,
  buildWhatsAppShareUrl,
  matchesHymnSearch,
  normalizeSearchText,
  normalizeYorubaDisplay,
  parseStanzasText,
} from "@/lib/hymns/text";
import {
  applyConflictedProjectionDiff,
  computeBaseSlideRem,
  getNextSlidePosition,
  getPrevSlidePosition,
  resolveHymnLanguageContent,
  resolveQrOverlayTarget,
} from "@/lib/projection/channel";
import { mapProjectionRowToSnapshot } from "@/lib/projection/normalize";
import {
  CHURCH_ANTHEM_SLIDE_COUNT,
  CHURCH_ANTHEM_SLIDES,
  flattenChurchAnthemLines,
  getChurchAnthemSlide,
  getNextChurchAnthemIndex,
  getPrevChurchAnthemIndex,
} from "@/lib/projection/church-anthem";
import {
  MAX_CUSTOM_SLIDES,
  SUNDAY_ORDER_TEMPLATES,
  computeTemplatesToAdd,
  createSlideFromTemplate,
  getDefaultCustomSlideImageFit,
  getNextCustomSlideId,
  getPrevCustomSlideId,
  resolveCustomSlideImageBackdrop,
  resolveCustomSlideImageFit,
} from "@/lib/projection/slides";
import { validateBulkImportPayload } from "@/lib/validators/hymn";
import {
  customSlideSchema,
  isValidProjectionMediaPublicUrl,
  presenterMediaDeleteSchema,
  presenterMediaSignSchema,
  projectionStatePatchSchema,
  videoAnnouncementSchema,
} from "@/lib/validators/projection";
import type { CustomSlide, HymnPublicRecord, VideoAnnouncement } from "@/types/database";

describe("Yoruba diacritic search & display normalization", () => {
  it("strips Yoruba under-dots and tonal marks cleanly for instant offline search", () => {
    expect(normalizeSearchText("Ọlọ́run")).toBe("olorun");
    expect(normalizeSearchText("Olúwa")).toBe("oluwa");
    expect(normalizeSearchText("iṣẹ́")).toBe("ise");
    expect(normalizeSearchText("Ǹjẹ́ Ḿbẹ")).toBe("nje mbe");
  });

  it("decomposes only syllabic nasals Ǹ/ǹ/Ḿ/ḿ for uniform Plus Jakarta Sans rendering while preserving Ẹ/Ọ/Ṣ", () => {
    const normalized = normalizeYorubaDisplay("Ǹjẹ́ Ọlọ́run ḿbẹ níbẹ̀ ṣùgbọ́n");
    expect(normalized).toContain("N\u0300jẹ́");
    expect(normalized).toContain("Ọlọ́run");
    expect(normalized).toContain("m\u0301bẹ");
    expect(normalized).toContain("ṣùgbọ́n");
    expect(normalized).not.toContain("\u01F8");
    expect(normalized).not.toContain("\u1E3E");
  });

  it("formats WhatsApp share URLs with bilingual titles and canonical /hymns/[number] link", () => {
    const url = buildWhatsAppShareUrl({
      hymnNumber: 12,
      titleEn: "Holy, Holy, Holy",
      titleYo: "Mímọ́, Mímọ́, Mímọ́",
      siteUrl: "https://rccgmzp.com",
    });
    const decoded = decodeURIComponent(url.replace("https://wa.me/?text=", ""));
    expect(decoded).toContain("RCCG Hymn #12 — Holy, Holy, Holy (Mímọ́, Mímọ́, Mímọ́)");
    expect(decoded).toContain("https://rccgmzp.com/hymns/12");
  });

  it("parses blank-line-separated stanzas sequentially", () => {
    const stanzas = parseStanzasText("Line 1\nLine 2\n\nLine 3\nLine 4");
    expect(stanzas).toEqual([
      { number: 1, lines: ["Line 1", "Line 2"] },
      { number: 2, lines: ["Line 3", "Line 4"] },
    ]);
  });

  it("matches multi-word diacritic-insensitive Yoruba and hymn-number queries across title and lyrics", () => {
    const enBlob = buildHymnSearchBlob(
      "Great Is Thy Faithfulness",
      [{ number: 1, lines: ["Morning by morning new mercies I see"] }],
      null
    );
    const yoBlob = buildHymnSearchBlob(
      "Olóòótọ́ Ni Ọ́ Ọlọ́run",
      [{ number: 1, lines: ["Olóòótọ́ ni Ọ́, Ọlọ́run Baba wa", "Ǹjẹ́ àánú Rẹ kò lópin"] }],
      null
    );

    expect(matchesHymnSearch("Olorun nje", 9901, enBlob, yoBlob)).toBe(true);
    expect(matchesHymnSearch("#9901", 9901, enBlob, yoBlob)).toBe(true);
    expect(matchesHymnSearch("faithfulness mercies", 9901, enBlob, yoBlob)).toBe(true);
    expect(matchesHymnSearch("nonexistent word", 9901, enBlob, yoBlob)).toBe(false);
  });
});

describe("Bulk JSON importer validation across 3 upsert modes", () => {
  it("validates english_only, yoruba_only, and full_bilingual payloads and rejects duplicates", () => {
    const english = validateBulkImportPayload({
      mode: "english_only",
      dryRun: true,
      items: [
        {
          hymn_number: 1,
          title_en: "Holy, Holy, Holy",
          stanzas_en: [{ number: 1, lines: ["Line 1", "Line 2"] }],
        },
      ],
    });
    expect(english.success).toBe(true);

    const yoruba = validateBulkImportPayload({
      mode: "yoruba_only",
      dryRun: false,
      items: [
        {
          hymn_number: 1,
          title_yo: "Mímọ́, Mímọ́, Mímọ́",
          stanzas_yo: [{ number: 1, lines: ["Ìlà 1", "Ìlà 2"] }],
        },
      ],
    });
    expect(yoruba.success).toBe(true);

    const duplicateBatch = validateBulkImportPayload({
      mode: "english_only",
      dryRun: true,
      items: [
        {
          hymn_number: 5,
          title_en: "First",
          stanzas_en: [{ number: 1, lines: ["Line"] }],
        },
        {
          hymn_number: 5,
          title_en: "Duplicate",
          stanzas_en: [{ number: 1, lines: ["Line"] }],
        },
      ],
    });
    expect(duplicateBatch.success).toBe(false);
  });
});

describe("Projection slide deck navigation, language fallback & context-aware QR", () => {
  const sampleHymn: HymnPublicRecord = {
    id: "h-1",
    hymn_number: 10,
    category: "Praise",
    author: null,
    tune: null,
    title_en: "To God Be the Glory",
    stanzas_en: [
      { number: 1, lines: ["To God be the glory"] },
      { number: 2, lines: ["O perfect redemption"] },
    ],
    chorus_en: ["Praise the Lord, praise the Lord"],
    title_yo: null,
    stanzas_yo: null,
    chorus_yo: null,
    is_published: true,
    updated_at: "2026-12-15T00:00:00Z",
  };

  it("interleaves chorus cleanly after each stanza without losing stanza index", () => {
    const title = { slide_type: "title" as const, stanza_index: 0 };
    const v1 = getNextSlidePosition(title, 2, true);
    expect(v1).toEqual({ slide_type: "stanza", stanza_index: 0 });

    const c1 = getNextSlidePosition(v1, 2, true);
    expect(c1).toEqual({ slide_type: "chorus", stanza_index: 0 });

    const v2 = getNextSlidePosition(c1, 2, true);
    expect(v2).toEqual({ slide_type: "stanza", stanza_index: 1 });

    expect(getPrevSlidePosition(v2, 2, true)).toEqual(c1);
    expect(getPrevSlidePosition(c1, 2, true)).toEqual(v1);
  });

  it("falls back safely to English when Yoruba lyrics are missing", () => {
    const resolved = resolveHymnLanguageContent(sampleHymn, "yo");
    expect(resolved.effectiveLanguage).toBe("en");
    expect(resolved.fallbackToEnglish).toBe(true);
    expect(resolved.title).toBe("To God Be the Glory");
  });

  it("builds context-aware QR links for active hymns and hides QR in blank mode", () => {
    expect(
      resolveQrOverlayTarget({
        qrOverlay: "hymns",
        mode: "fullscreen",
        activeHymnNumber: 42,
        siteUrl: "https://rccgmzp.com",
      })
    ).toEqual({
      url: "https://rccgmzp.com/hymns/42",
      caption: "Scan for Hymn #42",
    });

    expect(
      resolveQrOverlayTarget({
        qrOverlay: "hymns",
        mode: "logo",
        activeHymnNumber: 42,
        siteUrl: "https://rccgmzp.com",
      })
    ).toEqual({
      url: "https://rccgmzp.com/hymns",
      caption: "Scan for Offline Hymns",
    });

    expect(
      resolveQrOverlayTarget({
        qrOverlay: "give",
        mode: "blank",
        activeHymnNumber: 42,
      })
    ).toBeNull();
  });

  it("scales projection base typography safely by line count and font_scale", () => {
    const shortNormal = computeBaseSlideRem(["Line 1", "Line 2"], "normal", "fullscreen");
    const longNormal = computeBaseSlideRem(
      Array.from({ length: 8 }, () => "A very long line of sanctuary hymn lyrics here"),
      "normal",
      "fullscreen"
    );
    const shortLarge = computeBaseSlideRem(["Line 1", "Line 2"], "large", "fullscreen");
    const shortXl = computeBaseSlideRem(["Line 1", "Line 2"], "xlarge", "fullscreen");
    const shortXxl = computeBaseSlideRem(["Line 1", "Line 2"], "xxlarge", "fullscreen");
    expect(shortNormal).toBeGreaterThan(longNormal);
    expect(shortLarge).toBeGreaterThan(shortNormal);
    expect(shortXl).toBeGreaterThan(shortLarge);
    expect(shortXxl).toBeGreaterThan(shortXl);
  });
});

describe("Hymns catalog & version unavailability propagation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("throws HymnsCatalogUnavailableError when public client is null and returns 503 with no-store", async () => {
    mockCreateSupabasePublicClient.mockReturnValue(null);

    await expect(getCachedPublishedHymns()).rejects.toBeInstanceOf(
      HymnsCatalogUnavailableError
    );
    await expect(getCachedHymnsVersion()).rejects.toBeInstanceOf(
      HymnsCatalogUnavailableError
    );

    const versionRes = await getHymnsVersion(
      new Request("http://127.0.0.1/api/hymns/version")
    );
    expect(versionRes.status).toBe(503);
    expect(versionRes.headers.get("cache-control")).toBe("no-store");

    const catalogRes = await getHymnsCatalog(
      new Request("http://127.0.0.1/api/hymns/catalog")
    );
    expect(catalogRes.status).toBe(503);
    expect(catalogRes.headers.get("cache-control")).toBe("no-store");
  });

  it("throws HymnsCatalogUnavailableError on Supabase query failure and returns 503", async () => {
    mockCreateSupabasePublicClient.mockReturnValue({
      from: () => ({
        select: (_cols: string, opts?: { head?: boolean }) => {
          if (opts?.head) {
            return {
              eq: async () => ({
                count: null,
                error: { message: "connection refused" },
              }),
            };
          }
          return {
            eq: () => ({
              order: () => ({
                limit: () => ({
                  maybeSingle: async () => ({
                    data: null,
                    error: { message: "connection refused" },
                  }),
                  then: (resolve: (val: unknown) => void) =>
                    resolve({
                      data: null,
                      count: null,
                      error: { message: "connection refused" },
                    }),
                }),
              }),
            }),
          };
        },
      }),
    });

    await expect(getCachedPublishedHymns()).rejects.toBeInstanceOf(
      HymnsCatalogUnavailableError
    );
    await expect(getCachedHymnsVersion()).rejects.toBeInstanceOf(
      HymnsCatalogUnavailableError
    );

    const catalogRes = await getHymnsCatalog(
      new Request("http://127.0.0.1/api/hymns/catalog")
    );
    expect(catalogRes.status).toBe(503);
    expect(catalogRes.headers.get("cache-control")).toBe("no-store");
  });

  it("paginates getCachedPublishedHymns() beyond 1,000 rows without truncation", async () => {
    const gtCalls: number[] = [];
    const totalRows = 1002;
    const allMockRows = Array.from({ length: totalRows }, (_, index) => ({
      id: `id-${index + 1}`,
      hymn_number: index + 1,
      category: "Praise",
      author: null,
      tune: null,
      title_en: `Hymn ${index + 1}`,
      stanzas_en: [{ number: 1, lines: ["Line 1"] }],
      chorus_en: null,
      title_yo: null,
      stanzas_yo: null,
      chorus_yo: null,
      is_published: true,
      created_by: null,
      created_at: "2026-12-17T00:00:00.000Z",
      updated_at: "2026-12-17T00:00:00.000Z",
    }));

    mockCreateSupabasePublicClient.mockReturnValue({
      from: () => ({
        select: () => {
          let afterHymnNumber = 0;
          const builder = {
            eq: () => builder,
            gt: (_col: string, val: number) => {
              gtCalls.push(val);
              afterHymnNumber = val;
              return builder;
            },
            order: () => builder,
            limit: async (limitCount: number) => {
              const page = allMockRows
                .filter((row) => row.hymn_number > afterHymnNumber)
                .slice(0, limitCount);
              return {
                data: page,
                count: totalRows,
                error: null,
              };
            },
          };
          return builder;
        },
      }),
    });

    const hymns = await getCachedPublishedHymns();
    expect(hymns).toHaveLength(1002);
    expect(hymns[0]?.hymn_number).toBe(1);
    expect(hymns[1001]?.hymn_number).toBe(1002);
    expect(gtCalls).toEqual([1000]);
  });

  it("retries catalog snapshot on version drift, returns 304 on matching ETag, and 503 if unstable", async () => {
    const sampleDbRow = {
      id: "h-1",
      hymn_number: 1,
      category: "Praise",
      author: null,
      tune: null,
      title_en: "Holy",
      stanzas_en: [{ number: 1, lines: ["Line"] }],
      chorus_en: null,
      title_yo: null,
      stanzas_yo: null,
      chorus_yo: null,
      is_published: true,
      created_by: null,
      created_at: "2026-12-17T00:00:00.000Z",
      updated_at: "2026-12-17T00:00:05.000Z",
    };

    const versionSequence = [
      { count: 1, updatedAt: "2026-12-17T00:00:01.000Z" },
      { count: 1, updatedAt: "2026-12-17T00:00:05.000Z" },
      { count: 1, updatedAt: "2026-12-17T00:00:05.000Z" },
      { count: 1, updatedAt: "2026-12-17T00:00:05.000Z" },
    ];
    let headCallIdx = 0;
    let latestCallIdx = 0;

    mockCreateSupabasePublicClient.mockReturnValue({
      from: () => ({
        select: (_cols: string, opts?: { head?: boolean; count?: string }) => {
          if (opts?.head) {
            const idx = headCallIdx++;
            return {
              eq: async () => ({
                count: versionSequence[idx]?.count ?? 1,
                error: null,
              }),
            };
          }
          const builder = {
            eq: () => builder,
            gt: () => builder,
            order: () => builder,
            limit: () => ({
              maybeSingle: async () => {
                const idx = latestCallIdx++;
                return {
                  data: {
                    updated_at:
                      versionSequence[idx]?.updatedAt ??
                      "2026-12-17T00:00:05.000Z",
                  },
                  error: null,
                };
              },
              then: (resolve: (val: unknown) => void) =>
                resolve({ data: [sampleDbRow], count: 1, error: null }),
            }),
          };
          return builder;
        },
      }),
    });

    const retriedRes = await getHymnsCatalog(
      new Request("http://127.0.0.1/api/hymns/catalog")
    );
    expect(retriedRes.status).toBe(200);
    expect(retriedRes.headers.get("etag")).toBe('W/"1:2026-12-17T00:00:05.000Z"');

    const notModifiedRes = await getHymnsCatalog(
      new Request("http://127.0.0.1/api/hymns/catalog", {
        headers: { "if-none-match": 'W/"1:2026-12-17T00:00:05.000Z"' },
      })
    );
    expect(notModifiedRes.status).toBe(304);

    // Now simulate continuous version drift across all 3 attempts -> 503
    let driftTick = 0;
    mockCreateSupabasePublicClient.mockReturnValue({
      from: () => ({
        select: (_cols: string, opts?: { head?: boolean }) => {
          if (opts?.head) {
            return {
              eq: async () => ({ count: 1, error: null }),
            };
          }
          const builder = {
            eq: () => builder,
            gt: () => builder,
            order: () => builder,
            limit: () => ({
              maybeSingle: async () => {
                driftTick += 1;
                return {
                  data: {
                    updated_at: `2026-12-17T00:00:0${driftTick}.000Z`,
                  },
                  error: null,
                };
              },
              then: (resolve: (val: unknown) => void) =>
                resolve({ data: [sampleDbRow], count: 1, error: null }),
            }),
          };
          return builder;
        },
      }),
    });

    const unstableRes = await getHymnsCatalog(
      new Request("http://127.0.0.1/api/hymns/catalog")
    );
    expect(unstableRes.status).toBe(503);
    expect(unstableRes.headers.get("cache-control")).toBe("no-store");
  });
});

describe("Presenter state PATCH atomic revision guard", () => {
  const baseRow = {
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
    revision: 2,
    updated_at: "2026-12-17T00:00:00.000Z",
    updated_by: null,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("accepts an uncontested newer revision with an atomic revision predicate", async () => {
    const eqCalls: Array<[string, unknown]> = [];
    const updatedRow = { ...baseRow, mode: "fullscreen", revision: 3 };

    mockRequireActiveAdminApi.mockResolvedValue({
      admin: { id: "admin-1" },
      supabase: {
        from: () => ({
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: baseRow, error: null }),
            }),
          }),
          update: () => {
            const builder = {
              eq: (col: string, val: unknown) => {
                eqCalls.push([col, val]);
                return builder;
              },
              select: () => ({
                maybeSingle: async () => ({ data: updatedRow, error: null }),
              }),
            };
            return builder;
          },
        }),
      },
    });

    const response = await patchPresenterState(
      new Request("http://127.0.0.1/api/admin/presenter/state", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "fullscreen",
          active_hymn_number: null,
          language: "en",
          slide_type: "title",
          stanza_index: 0,
          custom_notice: null,
          qr_overlay: "none",
          font_scale: "normal",
          queue: [],
          revision: 3,
        }),
      })
    );

    expect(response.status).toBe(200);
    expect(eqCalls).toEqual([
      ["id", 1],
      ["revision", 2],
    ]);
    const body = (await response.json()) as {
      stale: boolean;
      state: { revision: number; mode: string };
    };
    expect(body.stale).toBe(false);
    expect(body.state.revision).toBe(3);
    expect(body.state.mode).toBe("fullscreen");
  });

  it("returns stale: true and authoritative state when concurrent write changes revision before update", async () => {
    let selectCallCount = 0;
    const authoritativeRow = { ...baseRow, mode: "blank", revision: 4 };

    mockRequireActiveAdminApi.mockResolvedValue({
      admin: { id: "admin-1" },
      supabase: {
        from: () => ({
          select: () => ({
            eq: () => ({
              maybeSingle: async () => {
                selectCallCount += 1;
                return {
                  data: selectCallCount === 1 ? baseRow : authoritativeRow,
                  error: null,
                };
              },
            }),
          }),
          update: () => {
            const builder = {
              eq: () => builder,
              select: () => ({
                maybeSingle: async () => ({ data: null, error: null }),
              }),
            };
            return builder;
          },
        }),
      },
    });

    const response = await patchPresenterState(
      new Request("http://127.0.0.1/api/admin/presenter/state", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "fullscreen",
          active_hymn_number: null,
          language: "en",
          slide_type: "title",
          stanza_index: 0,
          custom_notice: null,
          qr_overlay: "none",
          font_scale: "normal",
          queue: [],
          revision: 3,
        }),
      })
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const body = (await response.json()) as {
      stale: boolean;
      state: { revision: number; mode: string };
    };
    expect(body.stale).toBe(true);
    expect(body.state.revision).toBe(4);
    expect(body.state.mode).toBe("blank");
  });
});

describe("Bulk hymn import separate insert vs targeted update", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("separates new inserts from targeted partial updates in english_only and full_bilingual modes", async () => {
    const inserts: Array<Record<string, unknown>> = [];
    const updates: Array<{
      hymnNumber: number;
      payload: Record<string, unknown>;
    }> = [];
    const upserts: unknown[] = [];

    mockRequireActiveAdminApi.mockResolvedValue({
      admin: { id: "admin-1" },
      supabase: {
        from: () => ({
          select: () => ({
            in: async () => ({
              data: [{ hymn_number: 1 }],
              error: null,
            }),
          }),
          insert: async (rows: Array<Record<string, unknown>>) => {
            inserts.push(...rows);
            return { error: null };
          },
          update: (payload: Record<string, unknown>) => ({
            eq: async (_col: string, num: number) => {
              updates.push({ hymnNumber: num, payload });
              return { error: null };
            },
          }),
          upsert: async (rows: unknown) => {
            upserts.push(rows);
            return { error: null };
          },
        }),
      },
    });

    const englishRes = await postBulkHymnImport(
      new Request("http://127.0.0.1/api/admin/hymns/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "english_only",
          dryRun: false,
          items: [
            {
              hymn_number: 1,
              title_en: "Updated Existing Hymn",
              stanzas_en: [{ number: 1, lines: ["Updated line"] }],
            },
            {
              hymn_number: 2,
              title_en: "Brand New Hymn",
              stanzas_en: [{ number: 1, lines: ["New line"] }],
            },
          ],
        }),
      })
    );

    expect(englishRes.status).toBe(200);
    expect(upserts).toHaveLength(0);
    expect(inserts).toHaveLength(1);
    expect(inserts[0]).toMatchObject({
      hymn_number: 2,
      title_en: "Brand New Hymn",
      category: null,
      author: null,
      tune: null,
      chorus_en: null,
      is_published: true,
      created_by: "admin-1",
    });

    expect(updates).toHaveLength(1);
    expect(updates[0]).toEqual({
      hymnNumber: 1,
      payload: {
        title_en: "Updated Existing Hymn",
        stanzas_en: [{ number: 1, lines: ["Updated line"] }],
      },
    });
    expect("created_by" in (updates[0]?.payload ?? {})).toBe(false);
    expect("category" in (updates[0]?.payload ?? {})).toBe(false);
    expect("is_published" in (updates[0]?.payload ?? {})).toBe(false);

    inserts.length = 0;
    updates.length = 0;

    const bilingualRes = await postBulkHymnImport(
      new Request("http://127.0.0.1/api/admin/hymns/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "full_bilingual",
          dryRun: false,
          items: [
            {
              hymn_number: 1,
              title_en: "Bilingual Existing",
              stanzas_en: [{ number: 1, lines: ["EN line"] }],
              title_yo: "Orin Yorùbá",
              stanzas_yo: [{ number: 1, lines: ["Ìlà Yorùbá"] }],
            },
            {
              hymn_number: 3,
              title_en: "Bilingual New",
              stanzas_en: [{ number: 1, lines: ["EN new"] }],
            },
          ],
        }),
      })
    );

    expect(bilingualRes.status).toBe(200);
    expect(upserts).toHaveLength(0);
    expect(inserts).toHaveLength(1);
    expect(inserts[0]).toMatchObject({
      hymn_number: 3,
      title_en: "Bilingual New",
      title_yo: null,
      stanzas_yo: null,
      chorus_yo: null,
      created_by: "admin-1",
    });

    expect(updates).toHaveLength(1);
    expect(updates[0]).toEqual({
      hymnNumber: 1,
      payload: {
        title_en: "Bilingual Existing",
        stanzas_en: [{ number: 1, lines: ["EN line"] }],
        title_yo: "Orin Yorùbá",
        stanzas_yo: [{ number: 1, lines: ["Ìlà Yorùbá"] }],
      },
    });
    expect("chorus_yo" in (updates[0]?.payload ?? {})).toBe(false);
    expect("created_by" in (updates[0]?.payload ?? {})).toBe(false);
  });
});

describe("Presenter equal-revision staleness & field-diff conflict resolution", () => {
  const baseSnapshot = {
    id: 1,
    mode: "fullscreen" as const,
    active_hymn_number: 10,
    language: "en" as const,
    slide_type: "stanza" as const,
    stanza_index: 0,
    custom_notice: null,
    custom_slides: [] as CustomSlide[],
    active_custom_slide_id: null as string | null,
    video_announcement: null as VideoAnnouncement | null,
    qr_overlay: "none" as const,
    font_scale: "normal" as const,
    queue: [10, 20],
    revision: 2,
    updated_at: "2026-12-17T00:00:00.000Z",
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("treats revision equal to currentRevision as stale without updating DB", async () => {
    let updateCalled = false;

    mockRequireActiveAdminApi.mockResolvedValue({
      admin: { id: "admin-1" },
      supabase: {
        from: () => ({
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { ...baseSnapshot, updated_by: null },
                error: null,
              }),
            }),
          }),
          update: () => {
            updateCalled = true;
            return {
              eq: () => ({
                eq: () => ({
                  select: () => ({
                    maybeSingle: async () => ({ data: null, error: null }),
                  }),
                }),
              }),
            };
          },
        }),
      },
    });

    const response = await patchPresenterState(
      new Request("http://127.0.0.1/api/admin/presenter/state", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "logo",
          active_hymn_number: 10,
          language: "en",
          slide_type: "stanza",
          stanza_index: 0,
          custom_notice: null,
          qr_overlay: "none",
          font_scale: "normal",
          queue: [10, 20],
          revision: 2,
        }),
      })
    );

    expect(response.status).toBe(200);
    expect(updateCalled).toBe(false);
    const body = (await response.json()) as {
      stale: boolean;
      state: { revision: number; mode: string };
    };
    expect(body.stale).toBe(true);
    expect(body.state.revision).toBe(2);
    expect(body.state.mode).toBe("fullscreen");
  });

  it("applies slide-group fields together and merges independent fields onto concurrent authoritative state", () => {
    // Another operator changed active_hymn_number/language/slide_type/stanza_index and qr_overlay concurrently
    const concurrentCurrent = {
      ...baseSnapshot,
      active_hymn_number: 42,
      language: "yo" as const,
      slide_type: "chorus" as const,
      stanza_index: 2,
      qr_overlay: "give" as const,
      revision: 5,
    };
    // This operator only advanced stanza_index 0 -> 1 within hymn #10
    const slidePending = {
      ...baseSnapshot,
      stanza_index: 1,
      revision: 3,
    };

    const mergedSlide = applyConflictedProjectionDiff(
      concurrentCurrent,
      baseSnapshot,
      slidePending
    );

    // Changing any slide-group field applies all four from pending while keeping independent concurrent qr_overlay
    expect(mergedSlide.active_hymn_number).toBe(10);
    expect(mergedSlide.language).toBe("en");
    expect(mergedSlide.slide_type).toBe("stanza");
    expect(mergedSlide.stanza_index).toBe(1);
    expect(mergedSlide.qr_overlay).toBe("give");
    expect(mergedSlide.mode).toBe("fullscreen");
    expect(mergedSlide.queue).toEqual([10, 20]);

    // Changing only an independent field (font_scale) preserves all four concurrent slide-group fields
    const independentPending = {
      ...baseSnapshot,
      font_scale: "xlarge" as const,
      revision: 3,
    };

    const mergedIndependent = applyConflictedProjectionDiff(
      concurrentCurrent,
      baseSnapshot,
      independentPending
    );

    expect(mergedIndependent.font_scale).toBe("xlarge");
    expect(mergedIndependent.active_hymn_number).toBe(42);
    expect(mergedIndependent.language).toBe("yo");
    expect(mergedIndependent.slide_type).toBe("chorus");
    expect(mergedIndependent.stanza_index).toBe(2);
    expect(mergedIndependent.qr_overlay).toBe("give");
  });
});

describe("Sprint 1.5: Custom slides, signed media APIs, orphan cleanup & active banner gating", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("validates custom slides, image_only requirement, and strict projection-media URLs/paths", () => {
    expect(
      isValidProjectionMediaPublicUrl(
        "https://pealdguwxukufodoupbp.supabase.co/storage/v1/object/public/projection-media/slides/123-bg.webp",
        "slides/123-bg.webp",
        "https://pealdguwxukufodoupbp.supabase.co"
      )
    ).toBe(true);

    expect(
      isValidProjectionMediaPublicUrl(
        "https://evil.example.com/storage/v1/object/public/projection-media/slides/123-bg.webp",
        "slides/123-bg.webp",
        "https://pealdguwxukufodoupbp.supabase.co"
      )
    ).toBe(false);

    // image_only requires uploaded background graphic
    expect(
      customSlideSchema.safeParse({
        id: "s-1",
        kicker: null,
        heading: null,
        body: null,
        footer_badge: null,
        chrome_style: "image_only",
        background_preset: "navy_classic",
        background_image_url: null,
        background_storage_path: null,
        scrim_opacity: 0,
      }).success
    ).toBe(false);

    // clean_banner allows optional blank kicker and blank footer_badge
    const cleanParsed = customSlideSchema.safeParse({
      id: "s-2",
      kicker: "",
      heading: "PRAISE & WORSHIP",
      body: "Enter His gates with thanksgiving.",
      footer_badge: "",
      chrome_style: "clean_banner",
      background_preset: "worship_violet",
      background_image_url: null,
      background_storage_path: null,
      scrim_opacity: 55,
    });
    expect(cleanParsed.success).toBe(true);
    if (cleanParsed.success) {
      expect(cleanParsed.data.kicker).toBeNull();
      expect(cleanParsed.data.footer_badge).toBeNull();
    }

    // Rejects path traversal in background_storage_path and delete schema
    expect(
      presenterMediaDeleteSchema.safeParse({
        action: "delete_slide_image",
        storagePath: "slides/../videos/secret.mp4",
      }).success
    ).toBe(false);

    expect(
      videoAnnouncementSchema.safeParse({
        url: "https://pealdguwxukufodoupbp.supabase.co/storage/v1/object/public/projection-media/videos/123-news.mp4",
        storage_path: "videos/123-news.mp4",
        title: "Sunday Video",
        size_bytes: 1024,
        uploaded_at: "2026-12-18T08:00:00.000Z",
        playback_status: "idle",
        seek_time: 0,
        command_seq: 1,
        muted: false,
      }).success
    ).toBe(true);
  });

  it("steps cleanly through custom slides and enforces media sign size/MIME caps", () => {
    const deck: CustomSlide[] = [
      {
        id: "s1",
        kicker: null,
        heading: "Slide 1",
        body: null,
        footer_badge: null,
        chrome_style: "clean_banner",
        background_preset: "navy_classic",
        background_image_url: null,
        background_storage_path: null,
        scrim_opacity: 55,
      },
      {
        id: "s2",
        kicker: null,
        heading: "Slide 2",
        body: null,
        footer_badge: null,
        chrome_style: "clean_banner",
        background_preset: "royal_gold",
        background_image_url: null,
        background_storage_path: null,
        scrim_opacity: 55,
      },
    ];
    expect(getNextCustomSlideId(deck, "s1")).toBe("s2");
    expect(getNextCustomSlideId(deck, "s2")).toBe("s2");
    expect(getPrevCustomSlideId(deck, "s2")).toBe("s1");
    expect(getPrevCustomSlideId(deck, "s1")).toBe("s1");

    expect(
      presenterMediaSignSchema.safeParse({
        kind: "slide_image",
        filename: "bg.png",
        contentType: "image/png",
        sizeBytes: 6 * 1024 * 1024,
      }).success
    ).toBe(false);

    expect(
      presenterMediaSignSchema.safeParse({
        kind: "announcement_video",
        filename: "clip.mp4",
        contentType: "video/mp4",
        sizeBytes: 46 * 1024 * 1024,
      }).success
    ).toBe(false);
  });

  it("issues signed upload URLs for authenticated admins and deletes orphan slide/video objects on PATCH", async () => {
    const createSignedUploadUrl = vi.fn().mockResolvedValue({
      data: {
        signedUrl: "https://pealdguwxukufodoupbp.supabase.co/storage/v1/object/upload/sign/projection-media/videos/test.mp4?token=abc",
        token: "abc",
      },
      error: null,
    });
    const getPublicUrl = vi.fn((path: string) => ({
      data: {
        publicUrl: `https://pealdguwxukufodoupbp.supabase.co/storage/v1/object/public/projection-media/${path}`,
      },
    }));

    mockRequireActiveAdminApi.mockResolvedValue({
      admin: { id: "admin-1" },
      supabase: {
        storage: {
          from: () => ({
            createSignedUploadUrl,
            getPublicUrl,
          }),
        },
      },
    });

    const signRes = await postPresenterMediaSign(
      new Request("http://127.0.0.1/api/admin/presenter/media/sign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "announcement_video",
          filename: "Notice Clip.mp4",
          contentType: "video/mp4",
          sizeBytes: 120_000,
        }),
      })
    );
    expect(signRes.status).toBe(200);
    const signBody = (await signRes.json()) as {
      storagePath: string;
      signedUrl: string;
      publicUrl: string;
    };
    expect(signBody.storagePath).toMatch(/^videos\/.*notice-clip\.mp4$/);
    expect(signBody.publicUrl).toContain(signBody.storagePath);

    // PATCH state diffs previous vs incoming slides & video and removes orphaned objects
    const removeMock = vi.fn().mockResolvedValue({ error: null });
    const prevRow = {
      id: 1,
      mode: "fullscreen",
      active_hymn_number: null,
      language: "en",
      slide_type: "custom",
      stanza_index: 0,
      custom_notice: null,
      custom_slides: [
        {
          id: "s-old",
          kicker: null,
          heading: "Old",
          body: null,
          footer_badge: null,
          chrome_style: "clean_banner",
          background_preset: "navy_classic",
          background_image_url:
            "https://pealdguwxukufodoupbp.supabase.co/storage/v1/object/public/projection-media/slides/old-bg.webp",
          background_storage_path: "slides/old-bg.webp",
          scrim_opacity: 55,
        },
      ],
      active_custom_slide_id: "s-old",
      video_announcement: {
        url: "https://pealdguwxukufodoupbp.supabase.co/storage/v1/object/public/projection-media/videos/old-vid.mp4",
        storage_path: "videos/old-vid.mp4",
        title: "Old Video",
        size_bytes: 5000,
        uploaded_at: "2026-12-18T00:00:00.000Z",
        playback_status: "idle",
        seek_time: 0,
        command_seq: 1,
        muted: false,
      },
      qr_overlay: "none",
      font_scale: "normal",
      queue: [],
      revision: 5,
      updated_at: "2026-12-18T00:00:00.000Z",
      updated_by: null,
    };
    const nextRow = {
      ...prevRow,
      custom_slides: [],
      active_custom_slide_id: null,
      video_announcement: null,
      revision: 6,
    };

    mockRequireActiveAdminApi.mockResolvedValue({
      admin: { id: "admin-1" },
      supabase: {
        storage: {
          from: () => ({
            remove: removeMock,
          }),
        },
        from: () => ({
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: prevRow, error: null }),
            }),
          }),
          update: () => {
            const builder = {
              eq: () => builder,
              select: () => ({
                maybeSingle: async () => ({ data: nextRow, error: null }),
              }),
            };
            return builder;
          },
        }),
      },
    });

    const patchRes = await patchPresenterState(
      new Request("http://127.0.0.1/api/admin/presenter/state", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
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
          revision: 6,
        }),
      })
    );
    expect(patchRes.status).toBe(200);
    expect(removeMock).toHaveBeenCalledTimes(1);
    const removedArgs = removeMock.mock.calls[0]?.[0] as string[];
    expect(removedArgs.sort()).toEqual(["slides/old-bg.webp", "videos/old-vid.mp4"]);
  });

  it("purges videos/ prefix and resets stage cleanly on end_service_reset", async () => {
    const removeMock = vi.fn().mockResolvedValue({ error: null });
    const listMock = vi.fn().mockResolvedValue({
      data: [{ name: "111-promo.mp4", metadata: { size: 2048 } }],
      error: null,
    });
    const resetRow = {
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
      revision: 8,
      updated_at: "2026-12-18T00:00:00.000Z",
      updated_by: "admin-1",
    };

    mockRequireActiveAdminApi.mockResolvedValue({
      admin: { id: "admin-1" },
      supabase: {
        storage: {
          from: () => ({
            list: listMock,
            remove: removeMock,
          }),
        },
        from: () => ({
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: { ...resetRow, slide_type: "video", revision: 7 },
                error: null,
              }),
            }),
          }),
          update: () => ({
            eq: () => ({
              select: () => ({
                maybeSingle: async () => ({ data: resetRow, error: null }),
              }),
            }),
          }),
        }),
      },
    });

    const delRes = await deletePresenterMedia(
      new Request("http://127.0.0.1/api/admin/presenter/media", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "end_service_reset" }),
      })
    );
    expect(delRes.status).toBe(200);
    const delBody = (await delRes.json()) as {
      deletedCount: number;
      freedBytes: number;
      state: { mode: string; active_hymn_number: null; video_announcement: null };
    };
    expect(removeMock).toHaveBeenCalledWith(["videos/111-promo.mp4"]);
    expect(delBody.deletedCount).toBe(1);
    expect(delBody.freedBytes).toBe(2048);
    expect(delBody.state.mode).toBe("logo");
    expect(delBody.state.active_hymn_number).toBeNull();
    expect(delBody.state.video_announcement).toBeNull();
  });

  it("gates /api/projection/active strictly to hymn slide_types", async () => {
    mockCreateSupabasePublicClient.mockReturnValue({
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: {
                mode: "fullscreen",
                slide_type: "custom",
                active_hymn_number: 10,
                language: "en",
                updated_at: "2026-12-18T00:00:00.000Z",
              },
              error: null,
            }),
          }),
        }),
      }),
    });

    const res = await getActiveProjection();
    expect(res.status).toBe(200);
    const json = (await res.json()) as { active: unknown };
    expect(json.active).toBeNull();
  });
});

describe("Sprint 1.5b: 13 Sunday templates, 9-slide Church Anthem, XXL validation & active gating", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("provides the exact 13 General + Youth Sunday templates and deduplicates within the 25-slide cap", () => {
    expect(SUNDAY_ORDER_TEMPLATES).toHaveLength(13);
    expect(SUNDAY_ORDER_TEMPLATES.map((t) => t.label)).toEqual([
      "Praise & Worship",
      "Bible Reading",
      "Tithe & Offering",
      "Hymn",
      "Special Ministration",
      "Choir Ministration",
      "Charge",
      "Sermon",
      "Announcement",
      "First Timer",
      "Father's Blessing",
      "Family Song",
      "Benediction",
    ]);

    const initialPlan = computeTemplatesToAdd([]);
    expect(initialPlan.addedCount).toBe(13);
    expect(initialPlan.alreadyPresentCount).toBe(0);
    expect(initialPlan.skippedDueToCap).toBe(0);
    expect(initialPlan.isFull).toBe(false);

    const existing = initialPlan.toAdd;
    const duplicatePlan = computeTemplatesToAdd(existing);
    expect(duplicatePlan.addedCount).toBe(0);
    expect(duplicatePlan.alreadyPresentCount).toBe(13);
    expect(duplicatePlan.isFull).toBe(false);

    // Near cap: 20 custom slides (none matching templates) -> caps safely at 5 additions
    const customFiller = Array.from({ length: 20 }, (_, i) => ({
      ...createSlideFromTemplate(SUNDAY_ORDER_TEMPLATES[0]!),
      id: `filler-${i}`,
      heading: `CUSTOM FILLER ${i}`,
    }));
    const cappedPlan = computeTemplatesToAdd(customFiller);
    expect(cappedPlan.addedCount).toBe(5);
    expect(cappedPlan.skippedDueToCap).toBe(8);
    expect(customFiller.length + cappedPlan.toAdd.length).toBe(MAX_CUSTOM_SLIDES);

    const fullFiller = Array.from({ length: MAX_CUSTOM_SLIDES }, (_, i) => ({
      ...createSlideFromTemplate(SUNDAY_ORDER_TEMPLATES[0]!),
      id: `full-${i}`,
      heading: `FULL ${i}`,
    }));
    const fullPlan = computeTemplatesToAdd(fullFiller);
    expect(fullPlan.isFull).toBe(true);
    expect(fullPlan.addedCount).toBe(0);
  });

  it("holds the permanent 9-slide Church Anthem with standardized Slide 5, corrected Slide 8, and clamped navigation", () => {
    expect(CHURCH_ANTHEM_SLIDES).toHaveLength(9);
    expect(CHURCH_ANTHEM_SLIDE_COUNT).toBe(9);

    const slide5 = getChurchAnthemSlide(4);
    expect(slide5.badge).toBe("VERSE 5");
    expect(slide5.segments[0]?.lines).toEqual([
      "HALLELUJAH",
      "HALLELUJAH",
      "HALLELUJAH",
      "HALLELUJAH",
    ]);

    const slide8 = getChurchAnthemSlide(7);
    expect(slide8.kind).toBe("chant_response");
    expect(slide8.badge).toBe("CHANT 3");
    expect(slide8.segments[0]?.lines[0]).toBe(
      "HAND IN HAND TOGETHER WE WILL WALK"
    );
    expect(flattenChurchAnthemLines(slide8)[0]).toBe(
      "CHANT: HAND IN HAND TOGETHER WE WILL WALK"
    );
    expect(flattenChurchAnthemLines(slide8)[1]).toBe(
      "RESPONSE: HAND IN HAND TOGETHER WE WILL WALK"
    );

    expect(getPrevChurchAnthemIndex(0)).toBe(0);
    expect(getNextChurchAnthemIndex(0)).toBe(1);
    expect(getNextChurchAnthemIndex(8)).toBe(8);
    expect(getPrevChurchAnthemIndex(8)).toBe(7);
  });

  it("validates anthem slide bounds and xxlarge font_scale, and keeps /api/projection/active + QR safe on anthem", async () => {
    expect(
      projectionStatePatchSchema.safeParse({
        mode: "fullscreen",
        active_hymn_number: null,
        language: "en",
        slide_type: "anthem",
        stanza_index: 8,
        custom_notice: null,
        qr_overlay: "hymns",
        font_scale: "xxlarge",
        queue: [],
        revision: 1,
      }).success
    ).toBe(true);

    expect(
      projectionStatePatchSchema.safeParse({
        mode: "fullscreen",
        active_hymn_number: null,
        language: "en",
        slide_type: "anthem",
        stanza_index: 9,
        custom_notice: null,
        qr_overlay: "none",
        font_scale: "xxlarge",
        queue: [],
        revision: 1,
      }).success
    ).toBe(false);

    expect(
      resolveQrOverlayTarget({
        qrOverlay: "hymns",
        mode: "fullscreen",
        activeHymnNumber: 12,
        slideType: "anthem",
        siteUrl: "https://rccgmzp.com",
      })
    ).toEqual({
      url: "https://rccgmzp.com/hymns",
      caption: "Scan for Offline Hymns",
    });

    mockCreateSupabasePublicClient.mockReturnValue({
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: {
                mode: "fullscreen",
                slide_type: "anthem",
                active_hymn_number: 12,
                language: "en",
                updated_at: "2026-12-21T00:00:00.000Z",
              },
              error: null,
            }),
          }),
        }),
      }),
    });

    const activeRes = await getActiveProjection();
    expect(activeRes.status).toBe(200);
    const activeJson = (await activeRes.json()) as { active: unknown };
    expect(activeJson.active).toBeNull();
  });
});

describe("Sprint 1.5c: Custom slide image_fit & image_backdrop defaults, normalization & conflict diff", () => {
  const sampleImageUrl =
    "https://pealdguwxukufodoupbp.supabase.co/storage/v1/object/public/projection-media/slides/123-flyer.png";

  it("resolves smart defaults for legacy and new slides and validates overrides via customSlideSchema", () => {
    expect(getDefaultCustomSlideImageFit("image_only")).toBe("contain");
    expect(getDefaultCustomSlideImageFit("branded_header")).toBe("cover");
    expect(getDefaultCustomSlideImageFit("clean_banner")).toBe("cover");

    expect(
      resolveCustomSlideImageFit({ chrome_style: "image_only" })
    ).toBe("contain");
    expect(
      resolveCustomSlideImageFit({ chrome_style: "branded_header" })
    ).toBe("cover");
    expect(resolveCustomSlideImageBackdrop({})).toBe("ambient_blur");

    // Legacy image_only slide omitting image_fit & image_backdrop defaults to contain + ambient_blur
    const legacyImageOnly = customSlideSchema.safeParse({
      id: "legacy-img",
      kicker: null,
      heading: null,
      body: null,
      footer_badge: null,
      chrome_style: "image_only",
      background_preset: "navy_classic",
      background_image_url: sampleImageUrl,
      background_storage_path: "slides/123-flyer.png",
      scrim_opacity: 0,
    });
    expect(legacyImageOnly.success).toBe(true);
    if (legacyImageOnly.success) {
      expect(legacyImageOnly.data.image_fit).toBe("contain");
      expect(legacyImageOnly.data.image_backdrop).toBe("ambient_blur");
    }

    // Legacy branded_header slide omitting image_fit defaults to cover
    const legacyBranded = customSlideSchema.safeParse({
      id: "legacy-branded",
      kicker: null,
      heading: "SERMON",
      body: null,
      footer_badge: null,
      chrome_style: "branded_header",
      background_preset: "navy_classic",
      background_image_url: sampleImageUrl,
      background_storage_path: "slides/123-flyer.png",
      scrim_opacity: 55,
    });
    expect(legacyBranded.success).toBe(true);
    if (legacyBranded.success) {
      expect(legacyBranded.data.image_fit).toBe("cover");
      expect(legacyBranded.data.image_backdrop).toBe("ambient_blur");
    }

    // Explicit overrides are preserved
    const explicitOverride = customSlideSchema.safeParse({
      id: "override-slide",
      kicker: null,
      heading: "YOUTH SUMMIT",
      body: null,
      footer_badge: null,
      chrome_style: "clean_banner",
      background_preset: "royal_gold",
      background_image_url: sampleImageUrl,
      background_storage_path: "slides/123-flyer.png",
      scrim_opacity: 35,
      image_fit: "contain",
      image_backdrop: "black",
    });
    expect(explicitOverride.success).toBe(true);
    if (explicitOverride.success) {
      expect(explicitOverride.data.image_fit).toBe("contain");
      expect(explicitOverride.data.image_backdrop).toBe("black");
    }

    // Invalid enum values are rejected
    expect(
      customSlideSchema.safeParse({
        id: "bad-fit",
        kicker: null,
        heading: null,
        body: null,
        footer_badge: null,
        chrome_style: "image_only",
        background_preset: "navy_classic",
        background_image_url: sampleImageUrl,
        background_storage_path: "slides/123-flyer.png",
        scrim_opacity: 0,
        image_fit: "stretch",
      }).success
    ).toBe(false);

    expect(
      customSlideSchema.safeParse({
        id: "bad-backdrop",
        kicker: null,
        heading: null,
        body: null,
        footer_badge: null,
        chrome_style: "image_only",
        background_preset: "navy_classic",
        background_image_url: sampleImageUrl,
        background_storage_path: "slides/123-flyer.png",
        scrim_opacity: 0,
        image_backdrop: "neon",
      }).success
    ).toBe(false);
  });

  it("backfills legacy JSONB custom_slides and preserves explicit fit/backdrop in mapProjectionRowToSnapshot", () => {
    const snapshot = mapProjectionRowToSnapshot({
      id: 1,
      mode: "fullscreen",
      active_hymn_number: null,
      language: "en",
      slide_type: "custom",
      stanza_index: 0,
      custom_notice: null,
      custom_slides: [
        {
          id: "s-legacy-flyer",
          kicker: null,
          heading: null,
          body: null,
          footer_badge: null,
          chrome_style: "image_only",
          background_preset: "navy_classic",
          background_image_url: sampleImageUrl,
          background_storage_path: "slides/123-flyer.png",
          scrim_opacity: 0,
        },
        {
          id: "s-explicit",
          kicker: null,
          heading: "FLYER",
          body: null,
          footer_badge: null,
          chrome_style: "image_only",
          background_preset: "royal_gold",
          background_image_url: sampleImageUrl,
          background_storage_path: "slides/123-flyer.png",
          scrim_opacity: 0,
          image_fit: "cover",
          image_backdrop: "preset",
        },
      ],
      active_custom_slide_id: "s-legacy-flyer",
      video_announcement: null,
      qr_overlay: "none",
      font_scale: "normal",
      queue: [],
      revision: 12,
      updated_at: "2026-12-22T00:00:00.000Z",
      updated_by: null,
    });

    expect(snapshot.custom_slides[0]?.image_fit).toBe("contain");
    expect(snapshot.custom_slides[0]?.image_backdrop).toBe("ambient_blur");
    expect(snapshot.custom_slides[1]?.image_fit).toBe("cover");
    expect(snapshot.custom_slides[1]?.image_backdrop).toBe("preset");
  });

  it("preserves image_fit and image_backdrop changes in applyConflictedProjectionDiff", () => {
    const baseSlide: CustomSlide = {
      id: "flyer-1",
      kicker: null,
      heading: null,
      body: null,
      footer_badge: null,
      chrome_style: "image_only",
      background_preset: "navy_classic",
      background_image_url: sampleImageUrl,
      background_storage_path: "slides/123-flyer.png",
      scrim_opacity: 0,
      image_fit: "contain",
      image_backdrop: "ambient_blur",
    };

    const baseSnapshot = {
      id: 1,
      mode: "fullscreen" as const,
      active_hymn_number: null,
      language: "en" as const,
      slide_type: "custom" as const,
      stanza_index: 0,
      custom_notice: null,
      custom_slides: [baseSlide],
      active_custom_slide_id: "flyer-1",
      video_announcement: null,
      qr_overlay: "none" as const,
      font_scale: "normal" as const,
      queue: [],
      revision: 5,
      updated_at: "2026-12-22T00:00:00.000Z",
    };

    const concurrentCurrent = {
      ...baseSnapshot,
      qr_overlay: "give" as const,
      revision: 6,
    };

    const pendingBackdropChange = {
      ...baseSnapshot,
      custom_slides: [
        {
          ...baseSlide,
          image_fit: "contain" as const,
          image_backdrop: "black" as const,
        },
      ],
      revision: 6,
    };

    const mergedBackdrop = applyConflictedProjectionDiff(
      concurrentCurrent,
      baseSnapshot,
      pendingBackdropChange
    );

    expect(mergedBackdrop.qr_overlay).toBe("give");
    expect(mergedBackdrop.custom_slides[0]?.image_backdrop).toBe("black");
    expect(mergedBackdrop.custom_slides[0]?.image_fit).toBe("contain");

    const pendingFitChange = {
      ...baseSnapshot,
      custom_slides: [
        {
          ...baseSlide,
          image_fit: "cover" as const,
          image_backdrop: "ambient_blur" as const,
        },
      ],
      revision: 6,
    };

    const mergedFit = applyConflictedProjectionDiff(
      concurrentCurrent,
      baseSnapshot,
      pendingFitChange
    );

    expect(mergedFit.qr_overlay).toBe("give");
    expect(mergedFit.custom_slides[0]?.image_fit).toBe("cover");
    expect(mergedFit.custom_slides[0]?.image_backdrop).toBe("ambient_blur");
  });
});

describe("getAdminHymnPickerOptions keyset pagination", () => {
  it("continues paginating across capped short pages until empty page and appends ensureHymnNumber if unpublished", async () => {
    const pages = [
      [
        { hymn_number: 1, title_en: "Hymn One", title_yo: null, is_published: true },
        { hymn_number: 2, title_en: "Hymn Two", title_yo: null, is_published: true },
      ],
      [
        { hymn_number: 409, title_en: "When We Walk with the Lord", title_yo: null, is_published: true },
      ],
      [],
    ];
    const seenCursors: number[] = [];

    const mockSupabase = {
      from: (table: string) => {
        expect(table).toBe("hymns");
        return {
          select: () => ({
            eq: (_col: string, val: unknown) => {
              if (val === 777) {
                return {
                  maybeSingle: async () => ({
                    data: {
                      hymn_number: 777,
                      title_en: "Unpublished Linked Hymn",
                      title_yo: null,
                      is_published: false,
                    },
                    error: null,
                  }),
                };
              }

              let cursor = 0;
              const chain = {
                gt: (_gtCol: string, gtVal: number) => {
                  cursor = gtVal;
                  return chain;
                },
                order: () => ({
                  limit: async () => {
                    seenCursors.push(cursor);
                    const nextPage = pages.shift() ?? [];
                    return { data: nextPage, error: null };
                  },
                }),
              };
              return chain;
            },
          }),
        };
      },
    };

    const result = await getAdminHymnPickerOptions(
      mockSupabase as unknown as Parameters<typeof getAdminHymnPickerOptions>[0],
      777
    );

    expect(seenCursors).toEqual([0, 2, 409]);
    expect(result.loadError).toBeNull();
    expect(result.options.map((h) => h.hymn_number)).toEqual([1, 2, 409, 777]);
    expect(
      result.options.find((h) => h.hymn_number === 777)?.is_published
    ).toBe(false);
  });

  it("returns explicit loadError on mid-pagination failure while preserving ensureHymnNumber lookup", async () => {
    let callCount = 0;
    const mockSupabase = {
      from: (table: string) => {
        expect(table).toBe("hymns");
        return {
          select: () => ({
            eq: (_col: string, val: unknown) => {
              if (val === 409) {
                return {
                  maybeSingle: async () => ({
                    data: {
                      hymn_number: 409,
                      title_en: "When We Walk with the Lord",
                      title_yo: null,
                      is_published: true,
                    },
                    error: null,
                  }),
                };
              }

              const chain = {
                gt: () => chain,
                order: () => ({
                  limit: async () => {
                    callCount += 1;
                    if (callCount === 1) {
                      return {
                        data: [
                          {
                            hymn_number: 1,
                            title_en: "Hymn One",
                            title_yo: null,
                            is_published: true,
                          },
                        ],
                        error: null,
                      };
                    }
                    return {
                      data: null,
                      error: { message: "Connection reset" },
                    };
                  },
                }),
              };
              return chain;
            },
          }),
        };
      },
    };

    const result = await getAdminHymnPickerOptions(
      mockSupabase as unknown as Parameters<typeof getAdminHymnPickerOptions>[0],
      409
    );

    expect(result.loadError).toBe("Connection reset");
    expect(result.options.map((h) => h.hymn_number)).toEqual([1, 409]);
  });
});
