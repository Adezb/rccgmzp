"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import type { HymnActionState } from "@/app/admin/(dashboard)/hymns/actions";
import { Button } from "@/components/ui/Button";
import {
  formatChorusText,
  formatStanzasText,
  normalizeYorubaDisplay,
} from "@/lib/hymns/text";
import type { HymnPublicRecord } from "@/types/database";

interface HymnFormProps {
  action: (
    prevState: HymnActionState,
    formData: FormData
  ) => Promise<HymnActionState>;
  initialHymn?: HymnPublicRecord;
  submitLabel: string;
}

export function HymnForm({ action, initialHymn, submitLabel }: HymnFormProps) {
  const [state, formAction, isPending] = useActionState<
    HymnActionState,
    FormData
  >(action, {});

  const [activeTab, setActiveTab] = useState<"en" | "yo">("en");
  const [titleYoPreview, setTitleYoPreview] = useState(
    initialHymn?.title_yo ?? ""
  );

  const initialStanzasEn = formatStanzasText(initialHymn?.stanzas_en);
  const initialChorusEn = formatChorusText(initialHymn?.chorus_en);
  const initialStanzasYo = formatStanzasText(initialHymn?.stanzas_yo);
  const initialChorusYo = formatChorusText(initialHymn?.chorus_yo);

  return (
    <form
      action={formAction}
      className="max-w-5xl space-y-6 rounded-2xl border border-[#0b1d3a]/15 bg-white p-6 shadow-xs"
    >
      {state.error ? (
        <div
          role="alert"
          className="rounded-xl border border-[#8b1e2d]/30 bg-[#8b1e2d]/10 p-4 text-sm font-medium text-[#8b1e2d]"
        >
          {state.error}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1.5">
          <label
            htmlFor="hymn_number"
            className="block text-sm font-semibold text-[#0b1d3a]"
          >
            Hymn Number *
          </label>
          <input
            id="hymn_number"
            name="hymn_number"
            type="number"
            min={1}
            max={9999}
            required
            defaultValue={initialHymn?.hymn_number ?? ""}
            className="min-h-11 w-full rounded-lg border border-[#475569] bg-white px-3.5 py-2 text-base text-[#0b1d3a]"
          />
          {state.fieldErrors?.hymn_number?.[0] ? (
            <p className="text-xs font-medium text-[#8b1e2d]">
              {state.fieldErrors.hymn_number[0]}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="category"
            className="block text-sm font-semibold text-[#0b1d3a]"
          >
            Category
          </label>
          <input
            id="category"
            name="category"
            type="text"
            placeholder="e.g. Praise & Adoration"
            defaultValue={initialHymn?.category ?? ""}
            className="min-h-11 w-full rounded-lg border border-[#475569] bg-white px-3.5 py-2 text-base text-[#0b1d3a]"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="author"
            className="block text-sm font-semibold text-[#0b1d3a]"
          >
            Author
          </label>
          <input
            id="author"
            name="author"
            type="text"
            placeholder="e.g. Charles Wesley"
            defaultValue={initialHymn?.author ?? ""}
            className="min-h-11 w-full rounded-lg border border-[#475569] bg-white px-3.5 py-2 text-base text-[#0b1d3a]"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="tune"
            className="block text-sm font-semibold text-[#0b1d3a]"
          >
            Tune / Meter
          </label>
          <input
            id="tune"
            name="tune"
            type="text"
            placeholder="e.g. NICAEA / 8.7.8.7"
            defaultValue={initialHymn?.tune ?? ""}
            className="min-h-11 w-full rounded-lg border border-[#475569] bg-white px-3.5 py-2 text-base text-[#0b1d3a]"
          />
        </div>
      </div>

      {/* Language Tabs (both panels remain mounted so FormData includes EN + YO fields) */}
      <div className="space-y-4">
        <div
          role="tablist"
          aria-label="Hymn language editor"
          className="inline-flex rounded-xl border border-[#0b1d3a]/15 bg-[#faf9f6] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "en"}
            onClick={() => setActiveTab("en")}
            className={`inline-flex min-h-10 items-center rounded-lg px-4 py-1.5 text-sm font-semibold transition ${
              activeTab === "en"
                ? "bg-[#0b1d3a] text-[#f3e4b2]"
                : "text-[#0b1d3a] hover:bg-white"
            }`}
          >
            English Lyrics *
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "yo"}
            onClick={() => setActiveTab("yo")}
            className={`inline-flex min-h-10 items-center rounded-lg px-4 py-1.5 text-sm font-semibold transition ${
              activeTab === "yo"
                ? "bg-[#0b1d3a] text-[#f3e4b2]"
                : "text-[#0b1d3a] hover:bg-white"
            }`}
          >
            Yorùbá Lyrics (Optional)
          </button>
        </div>

        {/* English Panel */}
        <div className={activeTab === "en" ? "space-y-4" : "hidden"}>
          <div className="space-y-1.5">
            <label
              htmlFor="title_en"
              className="block text-sm font-semibold text-[#0b1d3a]"
            >
              English Title *
            </label>
            <input
              id="title_en"
              name="title_en"
              type="text"
              required
              defaultValue={initialHymn?.title_en ?? ""}
              className="min-h-11 w-full rounded-lg border border-[#475569] bg-white px-3.5 py-2 text-base text-[#0b1d3a]"
            />
            {state.fieldErrors?.title_en?.[0] ? (
              <p className="text-xs font-medium text-[#8b1e2d]">
                {state.fieldErrors.title_en[0]}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="stanzas_en_text"
              className="block text-sm font-semibold text-[#0b1d3a]"
            >
              English Stanzas * (separate stanzas with a blank line)
            </label>
            <textarea
              id="stanzas_en_text"
              name="stanzas_en_text"
              rows={10}
              required
              defaultValue={initialStanzasEn}
              placeholder={"Holy, holy, holy! Lord God Almighty!\nEarly in the morning our song shall rise to Thee.\n\nHoly, holy, holy! Merciful and mighty..."}
              className="w-full rounded-lg border border-[#475569] bg-white px-3.5 py-2.5 text-base leading-relaxed text-[#0b1d3a]"
            />
            {state.fieldErrors?.stanzas_en?.[0] ? (
              <p className="text-xs font-medium text-[#8b1e2d]">
                {state.fieldErrors.stanzas_en[0]}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="chorus_en_text"
              className="block text-sm font-semibold text-[#0b1d3a]"
            >
              English Chorus / Refrain (optional)
            </label>
            <textarea
              id="chorus_en_text"
              name="chorus_en_text"
              rows={4}
              defaultValue={initialChorusEn}
              className="w-full rounded-lg border border-[#475569] bg-white px-3.5 py-2.5 text-base leading-relaxed text-[#0b1d3a]"
            />
          </div>
        </div>

        {/* Yoruba Panel */}
        <div className={activeTab === "yo" ? "space-y-4" : "hidden"}>
          <div className="space-y-1.5">
            <label
              htmlFor="title_yo"
              className="block text-sm font-semibold text-[#0b1d3a]"
            >
              Yorùbá Title
            </label>
            <input
              id="title_yo"
              name="title_yo"
              type="text"
              defaultValue={initialHymn?.title_yo ?? ""}
              onChange={(e) => setTitleYoPreview(e.target.value)}
              placeholder="e.g. Mímọ́, Mímọ́, Mímọ́, Olódùmarè"
              className="min-h-11 w-full rounded-lg border border-[#475569] bg-white px-3.5 py-2 text-base text-[#0b1d3a]"
            />
            {titleYoPreview ? (
              <p className="text-xs text-[#475569]">
                Display preview:{" "}
                <strong className="text-[#0b1d3a]">
                  {normalizeYorubaDisplay(titleYoPreview)}
                </strong>
              </p>
            ) : null}
            {state.fieldErrors?.title_yo?.[0] ? (
              <p className="text-xs font-medium text-[#8b1e2d]">
                {state.fieldErrors.title_yo[0]}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="stanzas_yo_text"
              className="block text-sm font-semibold text-[#0b1d3a]"
            >
              Yorùbá Stanzas (separate stanzas with a blank line)
            </label>
            <textarea
              id="stanzas_yo_text"
              name="stanzas_yo_text"
              rows={10}
              defaultValue={initialStanzasYo}
              placeholder={"Mímọ́, mímọ́, mímọ́, Olódùmarè!\nNí kùtùkùtù ni àwọn òrìṣà máa kọrin sí Ọ..."}
              className="w-full rounded-lg border border-[#475569] bg-white px-3.5 py-2.5 text-base leading-relaxed text-[#0b1d3a]"
            />
            {state.fieldErrors?.stanzas_yo?.[0] ? (
              <p className="text-xs font-medium text-[#8b1e2d]">
                {state.fieldErrors.stanzas_yo[0]}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="chorus_yo_text"
              className="block text-sm font-semibold text-[#0b1d3a]"
            >
              Yorùbá Chorus / Ègbè (optional)
            </label>
            <textarea
              id="chorus_yo_text"
              name="chorus_yo_text"
              rows={4}
              defaultValue={initialChorusYo}
              className="w-full rounded-lg border border-[#475569] bg-white px-3.5 py-2.5 text-base leading-relaxed text-[#0b1d3a]"
            />
          </div>
        </div>
      </div>

      <div className="flex items-center gap-3 rounded-xl border border-[#0b1d3a]/12 bg-[#faf9f6] px-4 py-3">
        <input
          id="is_published"
          name="is_published"
          type="checkbox"
          defaultChecked={initialHymn ? initialHymn.is_published : true}
          className="size-5 accent-[#0b1d3a]"
        />
        <label
          htmlFor="is_published"
          className="text-sm font-semibold text-[#0b1d3a]"
        >
          Published (visible on public offline hymnal &amp; synced to devices)
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
        <Link
          href="/admin/hymns"
          className="inline-flex min-h-11 items-center rounded-lg border border-[#0b1d3a]/25 bg-white px-4 py-2 text-sm font-semibold text-[#0b1d3a] hover:bg-[#f2eee6]"
        >
          Cancel
        </Link>
        <Button type="submit" disabled={isPending} size="lg">
          {isPending ? "Saving..." : submitLabel}
        </Button>
      </div>
    </form>
  );
}
