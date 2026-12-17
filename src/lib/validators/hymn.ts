import { z } from "zod";

export const MAX_BULK_IMPORT_BYTES = 5 * 1024 * 1024;
export const MAX_BULK_IMPORT_ITEMS = 1000;

const lineSchema = z
  .string()
  .trim()
  .min(1, "Lyric line cannot be empty.")
  .max(200, "Each lyric line must be 200 characters or fewer.");

export const hymnStanzaSchema = z.object({
  number: z.number().int().min(1).max(30),
  lines: z.array(lineSchema).min(1).max(16),
});

export const hymnChorusSchema = z.array(lineSchema).min(1).max(16).nullable();

const optionalShortText = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((val) => {
    if (typeof val !== "string") return null;
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed : null;
  })
  .pipe(z.string().max(120, "Field must be 120 characters or fewer.").nullable());

const optionalTitleYoSchema = z
  .union([z.string(), z.null(), z.undefined()])
  .transform((val) => {
    if (typeof val !== "string") return null;
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed : null;
  })
  .pipe(
    z.string().max(200, "Yoruba title must be 200 characters or fewer.").nullable()
  );

const optionalStanzasYoSchema = z
  .union([z.array(hymnStanzaSchema).max(20), z.null(), z.undefined()])
  .transform((val) => {
    if (!val || val.length === 0) return null;
    return val;
  });

const optionalChorusSchema = z
  .union([z.array(lineSchema).max(16), z.null(), z.undefined()])
  .transform((val) => {
    if (!val || val.length === 0) return null;
    return val;
  });

export const singleHymnSchema = z
  .object({
    hymn_number: z.coerce
      .number()
      .int("Hymn number must be a whole number.")
      .min(1, "Hymn number must be at least 1.")
      .max(9999, "Hymn number must be 9999 or lower."),
    category: optionalShortText,
    author: optionalShortText,
    tune: optionalShortText,
    title_en: z
      .string()
      .trim()
      .min(1, "English title is required.")
      .max(200, "English title must be 200 characters or fewer."),
    stanzas_en: z
      .array(hymnStanzaSchema)
      .min(1, "At least one English stanza is required.")
      .max(20, "Maximum of 20 stanzas per hymn."),
    chorus_en: optionalChorusSchema,
    title_yo: optionalTitleYoSchema,
    stanzas_yo: optionalStanzasYoSchema,
    chorus_yo: optionalChorusSchema,
    is_published: z.boolean().default(true),
  })
  .superRefine((data, ctx) => {
    if (data.title_yo && !data.stanzas_yo) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["stanzas_yo"],
        message: "Provide Yoruba stanzas when a Yoruba title is entered.",
      });
    }
    if (data.stanzas_yo && !data.title_yo) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["title_yo"],
        message: "Provide a Yoruba title when Yoruba stanzas are entered.",
      });
    }
    if (data.chorus_yo && !data.stanzas_yo) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["stanzas_yo"],
        message: "Yoruba chorus requires Yoruba title and stanzas.",
      });
    }
  });

export type SingleHymnInput = z.infer<typeof singleHymnSchema>;

export const bulkImportModeSchema = z.enum([
  "english_only",
  "yoruba_only",
  "full_bilingual",
]);

export type BulkImportMode = z.infer<typeof bulkImportModeSchema>;

export const englishOnlyImportItemSchema = z.object({
  hymn_number: z.number().int().min(1).max(9999),
  category: optionalShortText,
  author: optionalShortText,
  tune: optionalShortText,
  title_en: z.string().trim().min(1).max(200),
  stanzas_en: z.array(hymnStanzaSchema).min(1).max(20),
  chorus_en: optionalChorusSchema,
  is_published: z.boolean().optional().default(true),
});

export const yorubaOnlyImportItemSchema = z.object({
  hymn_number: z.number().int().min(1).max(9999),
  title_yo: z.string().trim().min(1, "Yoruba title is required.").max(200),
  stanzas_yo: z
    .array(hymnStanzaSchema)
    .min(1, "At least one Yoruba stanza is required.")
    .max(20),
  chorus_yo: optionalChorusSchema,
});

export const fullBilingualImportItemSchema = singleHymnSchema;

export type EnglishOnlyImportItem = z.infer<typeof englishOnlyImportItemSchema>;
export type YorubaOnlyImportItem = z.infer<typeof yorubaOnlyImportItemSchema>;
export type FullBilingualImportItem = z.infer<typeof fullBilingualImportItemSchema>;

export const bulkImportRequestSchema = z
  .object({
    mode: bulkImportModeSchema,
    dryRun: z.boolean().default(true),
    items: z
      .array(z.unknown())
      .min(1, "Provide at least one hymn record to import.")
      .max(
        MAX_BULK_IMPORT_ITEMS,
        `Maximum of ${MAX_BULK_IMPORT_ITEMS} hymns per import batch.`
      ),
  })
  .superRefine((data, ctx) => {
    const seenNumbers = new Set<number>();
    const itemSchema =
      data.mode === "english_only"
        ? englishOnlyImportItemSchema
        : data.mode === "yoruba_only"
          ? yorubaOnlyImportItemSchema
          : fullBilingualImportItemSchema;

    data.items.forEach((rawItem, idx) => {
      const result = itemSchema.safeParse(rawItem);
      if (!result.success) {
        for (const issue of result.error.issues) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["items", idx, ...issue.path],
            message: `Row ${idx + 1}: ${issue.message}`,
          });
        }
        return;
      }

      const hymnNumber = result.data.hymn_number;
      if (seenNumbers.has(hymnNumber)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["items", idx, "hymn_number"],
          message: `Row ${idx + 1}: Duplicate hymn_number #${hymnNumber} in import batch.`,
        });
      }
      seenNumbers.add(hymnNumber);
    });
  });

export interface ValidatedBulkImportPayload {
  mode: BulkImportMode;
  dryRun: boolean;
  items:
    | EnglishOnlyImportItem[]
    | YorubaOnlyImportItem[]
    | FullBilingualImportItem[];
}

export function validateBulkImportPayload(input: unknown):
  | { success: true; data: ValidatedBulkImportPayload }
  | { success: false; errors: string[] } {
  const envelope = bulkImportRequestSchema.safeParse(input);
  if (!envelope.success) {
    return {
      success: false,
      errors: envelope.error.issues.slice(0, 25).map((issue) => issue.message),
    };
  }

  const { mode, dryRun, items } = envelope.data;
  if (mode === "english_only") {
    return {
      success: true,
      data: {
        mode,
        dryRun,
        items: items.map((item) => englishOnlyImportItemSchema.parse(item)),
      },
    };
  }
  if (mode === "yoruba_only") {
    return {
      success: true,
      data: {
        mode,
        dryRun,
        items: items.map((item) => yorubaOnlyImportItemSchema.parse(item)),
      },
    };
  }
  return {
    success: true,
    data: {
      mode,
      dryRun,
      items: items.map((item) => fullBilingualImportItemSchema.parse(item)),
    },
  };
}
