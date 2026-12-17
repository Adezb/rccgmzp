"use client";

import { CheckCircle2, FileJson, Upload, AlertTriangle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import {
  MAX_BULK_IMPORT_BYTES,
  validateBulkImportPayload,
  type BulkImportMode,
} from "@/lib/validators/hymn";

interface PreviewRow {
  hymn_number: number;
  title: string;
  action: "insert" | "update" | "skipped";
  note: string;
}

interface DryRunPreview {
  revision: number;
  mode: BulkImportMode;
  rawJson: string;
  serializedItems: string;
  result: ImportApiResponse;
}

interface ImportApiResponse {
  mode: BulkImportMode;
  dryRun: boolean;
  counts: {
    total: number;
    toInsert: number;
    toUpdate: number;
    skipped: number;
  };
  skippedNumbers: number[];
  previewRows: PreviewRow[];
  previewTruncated: boolean;
}

const SAMPLE_TEMPLATES: Record<BulkImportMode, string> = {
  english_only: JSON.stringify(
    [
      {
        hymn_number: 1,
        category: "Adoration",
        author: "Reginald Heber",
        tune: "NICAEA",
        title_en: "Holy, Holy, Holy! Lord God Almighty",
        stanzas_en: [
          {
            number: 1,
            lines: [
              "Holy, holy, holy! Lord God Almighty!",
              "Early in the morning our song shall rise to Thee;",
              "Holy, holy, holy! Merciful and mighty!",
              "God in three Persons, blessed Trinity!",
            ],
          },
        ],
        chorus_en: null,
        is_published: true,
      },
    ],
    null,
    2
  ),
  yoruba_only: JSON.stringify(
    [
      {
        hymn_number: 1,
        title_yo: "Mímọ́, Mímọ́, Mímọ́, Olódùmarè",
        stanzas_yo: [
          {
            number: 1,
            lines: [
              "Mímọ́, mímọ́, mímọ́! Olódùmarè!",
              "Ní òwúrọ̀ kùtùkùtù l’a ó kọrin sí Ọ;",
              "Mímọ́, mímọ́, mímọ́! Aláàánú àti Alágbára,",
              "Ọlọ́run mẹ́talọ́kan tí a bùkún fún!",
            ],
          },
        ],
        chorus_yo: null,
      },
    ],
    null,
    2
  ),
  full_bilingual: JSON.stringify(
    [
      {
        hymn_number: 2,
        category: "Praise",
        title_en: "All Hail the Power of Jesus' Name",
        stanzas_en: [
          {
            number: 1,
            lines: [
              "All hail the power of Jesus' name!",
              "Let angels prostrate fall;",
            ],
          },
        ],
        chorus_en: null,
        title_yo: "Ẹ Kí Agbára Orúkọ Jésù",
        stanzas_yo: [
          {
            number: 1,
            lines: [
              "Ẹ kí agbára orúkọ Jésù,",
              "K’áwọn áńgẹ́lì wólẹ̀;",
            ],
          },
        ],
        chorus_yo: null,
        is_published: true,
      },
    ],
    null,
    2
  ),
};

export function HymnBulkImporter() {
  const router = useRouter();
  const [mode, setMode] = useState<BulkImportMode>("english_only");
  const [jsonText, setJsonText] = useState("");
  const [inputRevision, setInputRevision] = useState(0);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [dryRunPreview, setDryRunPreview] = useState<DryRunPreview | null>(
    null
  );
  const [commitResult, setCommitResult] = useState<ImportApiResponse | null>(
    null
  );
  const [isWorking, setIsWorking] = useState(false);

  const inputRevisionRef = useRef(0);
  const activeRequestSeqRef = useRef(0);
  const fileReadSeqRef = useRef(0);

  function invalidateInputs(cancelPendingFileRead = true) {
    if (cancelPendingFileRead) {
      fileReadSeqRef.current += 1;
    }
    inputRevisionRef.current += 1;
    setInputRevision(inputRevisionRef.current);
    setDryRunPreview(null);
    setCommitResult(null);
    setValidationErrors([]);
  }

  async function handleFileSelect(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    const readSeq = ++fileReadSeqRef.current;
    invalidateInputs(false);

    if (file.size > MAX_BULK_IMPORT_BYTES) {
      setValidationErrors(["Selected file exceeds the 5 MB upload limit."]);
      return;
    }

    try {
      const text = await file.text();
      if (readSeq !== fileReadSeqRef.current) return;
      invalidateInputs(false);
      setJsonText(text);
    } catch {
      if (readSeq !== fileReadSeqRef.current) return;
      setValidationErrors(["Could not read the selected JSON file."]);
    }
  }

  function parseAndValidateClient(): unknown[] | null {
    setValidationErrors([]);
    setCommitResult(null);

    if (new Blob([jsonText]).size > MAX_BULK_IMPORT_BYTES) {
      setValidationErrors(["JSON input exceeds the 5 MB limit."]);
      return null;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonText);
    } catch {
      setValidationErrors(["Invalid JSON syntax. Please check commas and quotes."]);
      return null;
    }

    const items = Array.isArray(parsed)
      ? parsed
      : parsed &&
          typeof parsed === "object" &&
          "items" in parsed &&
          Array.isArray((parsed as { items: unknown }).items)
        ? (parsed as { items: unknown[] }).items
        : null;

    if (!items) {
      setValidationErrors([
        "JSON must be an array of hymn objects (or { items: [...] }).",
      ]);
      return null;
    }

    const check = validateBulkImportPayload({ mode, dryRun: true, items });
    if (!check.success) {
      setValidationErrors(check.errors);
      setDryRunPreview(null);
      return null;
    }

    return items;
  }

  async function runImport(dryRun: boolean) {
    const items = parseAndValidateClient();
    if (!items) return;

    const requestRevision = inputRevisionRef.current;
    const requestMode = mode;
    const requestRawJson = jsonText;
    const requestSerializedItems = JSON.stringify(items);

    if (
      !dryRun &&
      (dryRunPreview === null ||
        dryRunPreview.revision !== requestRevision ||
        dryRunPreview.mode !== requestMode ||
        dryRunPreview.rawJson !== requestRawJson ||
        dryRunPreview.serializedItems !== requestSerializedItems)
    ) {
      setDryRunPreview(null);
      setValidationErrors([
        "Input changed since the last dry-run preview. Please run Validate & Dry-Run Preview again.",
      ]);
      return;
    }

    const requestSeq = ++activeRequestSeqRef.current;
    setIsWorking(true);
    try {
      const response = await fetch("/api/admin/hymns/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: requestMode, dryRun, items }),
      });

      if (!response.ok) {
        const errorBody = (await response.json().catch(() => ({}))) as {
          error?: string;
          details?: string[];
        };
        const isStale = requestRevision !== inputRevisionRef.current;

        if (!dryRun) {
          router.refresh();
          if (isStale) {
            const detail =
              errorBody.details && errorBody.details.length > 0
                ? errorBody.details.join("; ")
                : errorBody.error ?? "Import request failed.";
            setValidationErrors([
              `An earlier commit request failed and may have partially applied changes: ${detail} Review the catalog before retrying.`,
            ]);
          } else {
            setValidationErrors(
              errorBody.details && errorBody.details.length > 0
                ? errorBody.details
                : [errorBody.error ?? "Import request failed."]
            );
          }
        } else if (!isStale) {
          setValidationErrors(
            errorBody.details && errorBody.details.length > 0
              ? errorBody.details
              : [errorBody.error ?? "Import request failed."]
          );
        }
        return;
      }

      const body = (await response.json()) as ImportApiResponse;
      const isStale = requestRevision !== inputRevisionRef.current;

      if (dryRun) {
        if (isStale) {
          return;
        }
        setDryRunPreview({
          revision: requestRevision,
          mode: requestMode,
          rawJson: requestRawJson,
          serializedItems: requestSerializedItems,
          result: body,
        });
      } else {
        router.refresh();
        if (isStale) {
          return;
        }
        setCommitResult(body);
        setDryRunPreview(null);
      }
    } catch {
      const isStale = requestRevision !== inputRevisionRef.current;
      if (!dryRun) {
        router.refresh();
        setValidationErrors([
          isStale
            ? "A network error occurred during an earlier commit request and partial changes may have been applied. Review the catalog before retrying."
            : "Network error while contacting the import API.",
        ]);
        return;
      }
      if (isStale) {
        return;
      }
      setValidationErrors(["Network error while contacting the import API."]);
    } finally {
      if (requestSeq === activeRequestSeqRef.current) {
        setIsWorking(false);
      }
    }
  }

  const isPreviewCurrent =
    dryRunPreview !== null &&
    dryRunPreview.revision === inputRevision &&
    dryRunPreview.mode === mode &&
    dryRunPreview.rawJson === jsonText;

  const dryRunResult = isPreviewCurrent ? dryRunPreview.result : null;
  const actionableCount = dryRunResult
    ? dryRunResult.counts.toInsert + dryRunResult.counts.toUpdate
    : 0;

  return (
    <Card className="space-y-5 border-[#0b1d3a]/15 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#0b1d3a]">
            Bulk JSON Hymnal Importer
          </h2>
          <p className="mt-1 text-sm text-[#475569]">
            Upload or paste JSON to import English hymns first, merge Yorùbá
            lyrics later by <code className="text-xs">hymn_number</code>, or
            upsert full bilingual records.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            invalidateInputs();
            setJsonText(SAMPLE_TEMPLATES[mode]);
          }}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#0b1d3a]/20 bg-[#faf9f6] px-3 py-1.5 text-xs font-semibold text-[#0b1d3a] hover:bg-[#f2eee6]"
        >
          <FileJson aria-hidden="true" className="size-3.5" />
          <span>Load Sample ({mode})</span>
        </button>
      </div>

      {/* Mode Selector */}
      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold text-[#0b1d3a]">
          Upsert Mode (matched by hymn_number)
        </legend>
        <div className="grid gap-3 sm:grid-cols-3">
          {(
            [
              {
                id: "english_only",
                title: "English Only",
                desc: "Upserts English fields while preserving any existing Yoruba lyrics.",
              },
              {
                id: "yoruba_only",
                title: "Yorùbá Only (Merge)",
                desc: "Updates only Yoruba fields on existing matched hymn numbers.",
              },
              {
                id: "full_bilingual",
                title: "Full Bilingual",
                desc: "Upserts both English and Yoruba lyrics together.",
              },
            ] as const
          ).map((opt) => (
            <label
              key={opt.id}
              className={`cursor-pointer rounded-xl border p-3.5 transition ${
                mode === opt.id
                  ? "border-[#0b1d3a] bg-[#0b1d3a] text-white"
                  : "border-[#0b1d3a]/15 bg-[#faf9f6] text-[#0b1d3a] hover:border-[#0b1d3a]/40"
              }`}
            >
              <div className="flex items-center gap-2">
                <input
                  type="radio"
                  name="bulk_import_mode"
                  value={opt.id}
                  checked={mode === opt.id}
                  onChange={() => {
                    setMode(opt.id);
                    invalidateInputs();
                  }}
                  className="accent-[#c59b27]"
                />
                <span className="text-sm font-bold">{opt.title}</span>
              </div>
              <p
                className={`mt-1 text-xs leading-snug ${
                  mode === opt.id ? "text-white/80" : "text-[#475569]"
                }`}
              >
                {opt.desc}
              </p>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-wrap items-center gap-3">
        <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border border-[#0b1d3a]/25 bg-white px-4 py-2 text-xs font-semibold text-[#0b1d3a] hover:bg-[#f2eee6]">
          <Upload aria-hidden="true" className="size-4" />
          <span>Choose .json File (max 5 MB)</span>
          <input
            type="file"
            accept=".json,application/json"
            onChange={(e) => void handleFileSelect(e)}
            className="sr-only"
          />
        </label>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="bulk-hymns-json"
          className="block text-sm font-semibold text-[#0b1d3a]"
        >
          JSON Array Payload (max 1,000 hymns per batch)
        </label>
        <textarea
          id="bulk-hymns-json"
          rows={8}
          value={jsonText}
          onChange={(e) => {
            invalidateInputs();
            setJsonText(e.target.value);
          }}
          placeholder='[ { "hymn_number": 1, "title_en": "...", "stanzas_en": [...] } ]'
          className="w-full rounded-xl border border-[#475569] bg-white p-3.5 font-mono text-xs leading-relaxed text-[#0b1d3a]"
        />
      </div>

      {validationErrors.length > 0 ? (
        <div
          role="alert"
          className="space-y-1 rounded-xl border border-[#8b1e2d]/30 bg-[#8b1e2d]/10 p-4 text-xs text-[#8b1e2d]"
        >
          <p className="flex items-center gap-1.5 font-bold">
            <AlertTriangle aria-hidden="true" className="size-4" />
            <span>Validation Issues Found</span>
          </p>
          <ul className="list-disc space-y-0.5 pl-5">
            {validationErrors.map((err, idx) => (
              <li key={idx}>{err}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {commitResult ? (
        <div
          role="status"
          className="rounded-xl border border-[#15803d]/30 bg-[#15803d]/10 p-4 text-sm text-[#14532d]"
        >
          <p className="flex items-center gap-2 font-bold">
            <CheckCircle2 aria-hidden="true" className="size-4" />
            <span>
              Import Committed ({commitResult.counts.toInsert} inserted,{" "}
              {commitResult.counts.toUpdate} updated,{" "}
              {commitResult.counts.skipped} skipped)
            </span>
          </p>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="secondary"
          disabled={!jsonText.trim() || isWorking}
          onClick={() => void runImport(true)}
        >
          {isWorking ? "Checking..." : "Validate & Dry-Run Preview"}
        </Button>

        {isPreviewCurrent && dryRunResult && actionableCount > 0 ? (
          <Button
            variant="gold"
            disabled={isWorking}
            onClick={() => void runImport(false)}
          >
            {isWorking
              ? "Importing..."
              : `Confirm & Commit Import (${actionableCount} Hymns)`}
          </Button>
        ) : null}
      </div>

      {dryRunResult ? (
        <div className="space-y-3 rounded-xl border border-[#0b1d3a]/15 bg-[#faf9f6] p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="navy">Total: {dryRunResult.counts.total}</Badge>
            <Badge tone="gold">
              To Insert: {dryRunResult.counts.toInsert}
            </Badge>
            <Badge tone="neutral">
              To Update: {dryRunResult.counts.toUpdate}
            </Badge>
            {dryRunResult.counts.skipped > 0 ? (
              <Badge tone="crimson">
                Skipped (Unmatched): {dryRunResult.counts.skipped}
              </Badge>
            ) : null}
          </div>

          <div className="max-h-64 overflow-y-auto rounded-lg border border-[#0b1d3a]/10 bg-white">
            <table className="w-full border-collapse text-start text-xs">
              <thead className="bg-[#faf9f6] font-bold text-[#475569]">
                <tr>
                  <th className="px-3 py-2 text-start">#</th>
                  <th className="px-3 py-2 text-start">Title</th>
                  <th className="px-3 py-2 text-start">Action</th>
                  <th className="px-3 py-2 text-start">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0b1d3a]/10">
                {dryRunResult.previewRows.map((row) => (
                  <tr key={row.hymn_number}>
                    <td className="px-3 py-2 font-semibold text-[#0b1d3a]">
                      {row.hymn_number}
                    </td>
                    <td className="px-3 py-2 text-[#0b1d3a]">{row.title}</td>
                    <td className="px-3 py-2 uppercase font-bold">
                      {row.action}
                    </td>
                    <td className="px-3 py-2 text-[#475569]">{row.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </Card>
  );
}
