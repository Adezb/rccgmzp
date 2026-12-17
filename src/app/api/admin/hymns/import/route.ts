import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { requireActiveAdminApi } from "@/lib/auth/admin";
import { HYMNS_CACHE_TAG } from "@/lib/hymns/queries";
import {
  MAX_BULK_IMPORT_BYTES,
  validateBulkImportPayload,
  type EnglishOnlyImportItem,
  type FullBilingualImportItem,
  type YorubaOnlyImportItem,
} from "@/lib/validators/hymn";
import type { Database, Json } from "@/types/database";

export const dynamic = "force-dynamic";

interface PreviewRow {
  hymn_number: number;
  title: string;
  action: "insert" | "update" | "skipped";
  note: string;
}

function chunkArray<T>(items: ReadonlyArray<T>, size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

function hasProvidedField(raw: unknown, key: string): boolean {
  return (
    Boolean(raw) &&
    typeof raw === "object" &&
    !Array.isArray(raw) &&
    Object.prototype.hasOwnProperty.call(raw, key) &&
    (raw as Record<string, unknown>)[key] !== undefined
  );
}

function buildExistingUpdatePayload(
  item: EnglishOnlyImportItem | FullBilingualImportItem,
  raw: unknown,
  includeYoruba: boolean
): Database["public"]["Tables"]["hymns"]["Update"] {
  const update: Database["public"]["Tables"]["hymns"]["Update"] = {
    title_en: item.title_en,
    stanzas_en: item.stanzas_en as unknown as Json,
  };

  if (hasProvidedField(raw, "category")) {
    update.category = item.category ?? null;
  }
  if (hasProvidedField(raw, "author")) {
    update.author = item.author ?? null;
  }
  if (hasProvidedField(raw, "tune")) {
    update.tune = item.tune ?? null;
  }
  if (hasProvidedField(raw, "chorus_en")) {
    update.chorus_en = (item.chorus_en ?? null) as unknown as Json | null;
  }
  if (hasProvidedField(raw, "is_published")) {
    update.is_published = item.is_published;
  }

  if (includeYoruba) {
    const biItem = item as FullBilingualImportItem;
    if (hasProvidedField(raw, "title_yo")) {
      update.title_yo = biItem.title_yo ?? null;
    }
    if (hasProvidedField(raw, "stanzas_yo")) {
      update.stanzas_yo = (biItem.stanzas_yo ?? null) as unknown as Json | null;
    }
    if (hasProvidedField(raw, "chorus_yo")) {
      update.chorus_yo = (biItem.chorus_yo ?? null) as unknown as Json | null;
    }
  }

  return update;
}

export async function POST(request: Request) {
  const authResult = await requireActiveAdminApi();
  if ("response" in authResult) {
    return authResult.response;
  }

  const { admin, supabase } = authResult;

  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const declaredBytes = Number(contentLengthHeader);
    if (Number.isFinite(declaredBytes) && declaredBytes > MAX_BULK_IMPORT_BYTES) {
      return NextResponse.json(
        { error: "Payload exceeds maximum 5 MB import limit." },
        { status: 413 }
      );
    }
  }

  let rawBody: string;
  try {
    rawBody = await request.text();
  } catch {
    return NextResponse.json(
      { error: "Could not read request body." },
      { status: 400 }
    );
  }

  if (Buffer.byteLength(rawBody, "utf8") > MAX_BULK_IMPORT_BYTES) {
    return NextResponse.json(
      { error: "Payload exceeds maximum 5 MB import limit." },
      { status: 413 }
    );
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawBody);
  } catch {
    return NextResponse.json(
      { error: "Request body is not valid JSON." },
      { status: 400 }
    );
  }

  const validation = validateBulkImportPayload(parsedJson);
  if (!validation.success) {
    return NextResponse.json(
      {
        error: "Import schema validation failed.",
        details: validation.errors,
      },
      { status: 400 }
    );
  }

  const rawItems: ReadonlyArray<unknown> =
    parsedJson &&
    typeof parsedJson === "object" &&
    "items" in parsedJson &&
    Array.isArray((parsedJson as { items: unknown }).items)
      ? (parsedJson as { items: unknown[] }).items
      : [];

  const { mode, dryRun, items } = validation.data;
  const hymnNumbers = items.map((item) => item.hymn_number);

  const existingNumbers = new Set<number>();
  for (const numBatch of chunkArray(hymnNumbers, 500)) {
    const { data: matchedRows, error: lookupError } = await supabase
      .from("hymns")
      .select("hymn_number")
      .in("hymn_number", numBatch);

    if (lookupError) {
      return NextResponse.json(
        { error: lookupError.message || "Failed to inspect existing hymns." },
        { status: 500 }
      );
    }

    for (const row of matchedRows ?? []) {
      existingNumbers.add(row.hymn_number);
    }
  }

  let toInsert = 0;
  let toUpdate = 0;
  let skipped = 0;
  const previewRows: PreviewRow[] = [];
  const skippedNumbers: number[] = [];

  for (const item of items) {
    const exists = existingNumbers.has(item.hymn_number);
    if (mode === "yoruba_only") {
      const yoItem = item as YorubaOnlyImportItem;
      if (exists) {
        toUpdate += 1;
        if (previewRows.length < 150) {
          previewRows.push({
            hymn_number: yoItem.hymn_number,
            title: yoItem.title_yo,
            action: "update",
            note: "Merges Yoruba lyrics onto existing hymn (English preserved)",
          });
        }
      } else {
        skipped += 1;
        skippedNumbers.push(yoItem.hymn_number);
        if (previewRows.length < 150) {
          previewRows.push({
            hymn_number: yoItem.hymn_number,
            title: yoItem.title_yo,
            action: "skipped",
            note: "No matching base English hymn number exists",
          });
        }
      }
    } else if (mode === "english_only") {
      const enItem = item as EnglishOnlyImportItem;
      if (exists) {
        toUpdate += 1;
      } else {
        toInsert += 1;
      }
      if (previewRows.length < 150) {
        previewRows.push({
          hymn_number: enItem.hymn_number,
          title: enItem.title_en,
          action: exists ? "update" : "insert",
          note: exists
            ? "Updates English fields (preserves existing Yoruba lyrics)"
            : "Inserts new English hymn",
        });
      }
    } else {
      const biItem = item as FullBilingualImportItem;
      if (exists) {
        toUpdate += 1;
      } else {
        toInsert += 1;
      }
      if (previewRows.length < 150) {
        previewRows.push({
          hymn_number: biItem.hymn_number,
          title: biItem.title_yo
            ? `${biItem.title_en} / ${biItem.title_yo}`
            : biItem.title_en,
          action: exists ? "update" : "insert",
          note: exists
            ? "Overwrites full bilingual hymn"
            : "Inserts new bilingual hymn",
        });
      }
    }
  }

  const summary = {
    mode,
    dryRun,
    counts: {
      total: items.length,
      toInsert,
      toUpdate,
      skipped,
    },
    skippedNumbers,
    previewRows,
    previewTruncated: items.length > previewRows.length,
  };

  if (dryRun) {
    return NextResponse.json(summary, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  }

  if (mode === "english_only" || mode === "full_bilingual") {
    const includeYoruba = mode === "full_bilingual";
    const pairedItems = (
      items as Array<EnglishOnlyImportItem | FullBilingualImportItem>
    ).map((item, index) => ({
      item,
      raw: rawItems[index],
    }));

    const newEntries = pairedItems.filter(
      ({ item }) => !existingNumbers.has(item.hymn_number)
    );
    const existingEntries = pairedItems.filter(({ item }) =>
      existingNumbers.has(item.hymn_number)
    );

    for (const batch of chunkArray(newEntries, 100)) {
      const insertPayload: Database["public"]["Tables"]["hymns"]["Insert"][] =
        batch.map(({ item }) => {
          const base: Database["public"]["Tables"]["hymns"]["Insert"] = {
            hymn_number: item.hymn_number,
            category: item.category ?? null,
            author: item.author ?? null,
            tune: item.tune ?? null,
            title_en: item.title_en,
            stanzas_en: item.stanzas_en as unknown as Json,
            chorus_en: (item.chorus_en ?? null) as unknown as Json | null,
            is_published: item.is_published ?? true,
            created_by: admin.id,
          };
          if (includeYoruba) {
            const biItem = item as FullBilingualImportItem;
            base.title_yo = biItem.title_yo ?? null;
            base.stanzas_yo = (biItem.stanzas_yo ?? null) as unknown as Json | null;
            base.chorus_yo = (biItem.chorus_yo ?? null) as unknown as Json | null;
          }
          return base;
        });

      const { error } = await supabase.from("hymns").insert(insertPayload);

      if (error) {
        return NextResponse.json(
          {
            error:
              error.message ||
              (includeYoruba
                ? "Bulk bilingual insert failed."
                : "Bulk English insert failed."),
          },
          { status: 500 }
        );
      }
    }

    for (const batch of chunkArray(existingEntries, 20)) {
      const results = await Promise.all(
        batch.map(({ item, raw }) =>
          supabase
            .from("hymns")
            .update(buildExistingUpdatePayload(item, raw, includeYoruba))
            .eq("hymn_number", item.hymn_number)
        )
      );

      const failed = results.find((res) => res.error);
      if (failed?.error) {
        return NextResponse.json(
          {
            error:
              failed.error.message ||
              (includeYoruba
                ? "Bulk bilingual update failed."
                : "Bulk English update failed."),
          },
          { status: 500 }
        );
      }
    }
  } else {
    // Refinement 2: Targeted UPDATE statements strictly on existing matched hymn_number rows.
    const matchedItems = (items as YorubaOnlyImportItem[]).filter((item) =>
      existingNumbers.has(item.hymn_number)
    );

    for (const batch of chunkArray(matchedItems, 20)) {
      const results = await Promise.all(
        batch.map((item) =>
          supabase
            .from("hymns")
            .update({
              title_yo: item.title_yo,
              stanzas_yo: item.stanzas_yo as unknown as Json,
              chorus_yo: (item.chorus_yo ?? null) as unknown as Json | null,
            })
            .eq("hymn_number", item.hymn_number)
        )
      );

      const failed = results.find((res) => res.error);
      if (failed?.error) {
        return NextResponse.json(
          { error: failed.error.message || "Bulk Yoruba merge failed." },
          { status: 500 }
        );
      }
    }
  }

  revalidateTag(HYMNS_CACHE_TAG);
  revalidatePath("/api/hymns/version");
  revalidatePath("/api/hymns/catalog");
  revalidatePath("/hymns");
  revalidatePath("/admin");
  revalidatePath("/admin/hymns");
  revalidatePath("/admin/presenter");

  return NextResponse.json(summary, {
    status: 200,
    headers: { "Cache-Control": "no-store" },
  });
}
