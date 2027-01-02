"use client";

import { Bell, Headphones, ImageIcon, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useMemo, useState } from "react";
import type { SermonActionState } from "@/app/admin/(dashboard)/sermons/actions";
import { HymnPickerField } from "@/components/admin/HymnPickerField";
import { RichTextEditor } from "@/components/admin/RichTextEditor";
import { Button } from "@/components/ui/Button";
import {
  compressImageForUpload,
  validateAudioMp3File,
} from "@/lib/media/compress-image";
import {
  DEFAULT_SERMON_COVER_IMAGE,
  isDefaultSermonCover,
  toCssBackgroundImageUrl,
} from "@/lib/media/storage";
import { composeSermonPushDraft, getAudienceLabel } from "@/lib/push/topics";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { formatLagosEventDateTime } from "@/lib/validators/event";
import { slugifyText } from "@/lib/validators/sermon";
import {
  extractPlainTextFromRichText,
  parseRichTextDoc,
  plainTextToRichTextDoc,
} from "@/lib/word/rich-text";
import type { HymnPickerOption, Sermon, WordSegment } from "@/types/database";

interface SermonFormProps {
  action: (
    prevState: SermonActionState,
    formData: FormData
  ) => Promise<SermonActionState>;
  segments: WordSegment[];
  hymns?: HymnPickerOption[];
  hymnsLoadError?: string | null;
  defaultSegmentId?: string;
  initialSermon?: Sermon;
  isPushConfigured?: boolean;
  lastNotifiedAt?: string | null;
  submitLabel: string;
}

function sanitizeFilename(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9._-]+/g, "-");
}

function getPlaceholdersForSegment(slug: string | undefined) {
  if (slug === "daily-devotionals") {
    return {
      preacher: "e.g. Pastor E.A. Adeboye",
      scripture: "e.g. Psalm 23:1–6 (optional)",
      memoryVerse:
        "e.g. The LORD is my shepherd; I shall not want. — Psalm 23:1",
      attribution: "e.g. Open Heavens by Pastor E.A. Adeboye",
      editor:
        "Write today's daily devotional message, reflection, and prayer point...",
    };
  }
  if (slug === "weekly-devotionals") {
    return {
      preacher: "e.g. Parish Pastor / Minister",
      scripture: "e.g. Proverbs 4:7 (optional)",
      memoryVerse: "Optional memory verse for midweek study",
      attribution: "e.g. Tuesday Wisdom Class / Thursday PPP",
      editor:
        "Write the Wisdom Class or PPP study outline, key points, and prayer focus...",
    };
  }
  return {
    preacher: "e.g. Pastor-in-Charge",
    scripture: "e.g. Obadiah 1:17 (optional)",
    memoryVerse: "Optional anchor verse or key takeaway",
    attribution: "e.g. Sunday Worship Service (optional)",
    editor:
      "Write sermon outline, devotional notes, scripture insights, and prayer points...",
  };
}

function getLocalIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function SermonForm({
  action,
  segments,
  hymns = [],
  hymnsLoadError = null,
  defaultSegmentId,
  initialSermon,
  isPushConfigured = false,
  lastNotifiedAt = null,
  submitLabel,
}: SermonFormProps) {
  const [state, formAction, isPending] = useActionState<
    SermonActionState,
    FormData
  >(action, {});

  const resolvedDefaultSegmentId =
    initialSermon?.segment_id ??
    defaultSegmentId ??
    segments.find((s) => s.slug === "sermons")?.id ??
    segments[0]?.id ??
    "";

  const [selectedSegmentId, setSelectedSegmentId] = useState(
    resolvedDefaultSegmentId
  );
  const [sermonDate, setSermonDate] = useState(
    () => initialSermon?.sermon_date ?? getLocalIsoDate()
  );
  const [title, setTitle] = useState(initialSermon?.title ?? "");
  const [preacher, setPreacher] = useState(initialSermon?.preacher ?? "");
  const [scriptureReference, setScriptureReference] = useState(
    initialSermon?.scripture_reference ?? ""
  );
  const [attribution, setAttribution] = useState(
    initialSermon?.attribution ?? ""
  );
  const [slug, setSlug] = useState(initialSermon?.slug ?? "");
  const [memoryVerse, setMemoryVerse] = useState(
    initialSermon?.memory_verse ?? ""
  );
  const [linkedHymnNumber, setLinkedHymnNumber] = useState<number | null>(
    initialSermon?.linked_hymn_number ?? null
  );
  const [youtubeUrl, setYoutubeUrl] = useState(
    initialSermon?.youtube_url ?? ""
  );
  const [isPublished, setIsPublished] = useState(
    initialSermon?.is_published ?? true
  );
  const [notifySubscribers, setNotifySubscribers] = useState(false);

  const initialRichDoc = useMemo(() => {
    const parsed = parseRichTextDoc(initialSermon?.content_json);
    if (parsed) return parsed;
    return plainTextToRichTextDoc(initialSermon?.devotional_text ?? "");
  }, [initialSermon?.content_json, initialSermon?.devotional_text]);

  const [contentJsonString, setContentJsonString] = useState(() =>
    JSON.stringify(initialRichDoc)
  );
  const [plainTextValue, setPlainTextValue] = useState(() =>
    extractPlainTextFromRichText(initialRichDoc)
  );

  const [coverUrl, setCoverUrl] = useState(
    initialSermon?.cover_image_url ?? ""
  );
  const [coverPreviewUrl, setCoverPreviewUrl] = useState<string | null>(null);
  const [coverStatus, setCoverStatus] = useState<string | null>(null);
  const [coverError, setCoverError] = useState<string | null>(null);
  const [uploadingCover, setUploadingCover] = useState(false);

  const [audioUrl, setAudioUrl] = useState(initialSermon?.audio_mp3_url ?? "");
  const [audioStatus, setAudioStatus] = useState<string | null>(null);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [uploadingAudio, setUploadingAudio] = useState(false);

  useEffect(() => {
    return () => {
      if (coverPreviewUrl) {
        URL.revokeObjectURL(coverPreviewUrl);
      }
    };
  }, [coverPreviewUrl]);

  async function handleCoverUpload(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];
    if (!file) return;

    setCoverError(null);
    setCoverStatus("Compressing image to WebP...");
    setUploadingCover(true);

    try {
      const compressed = await compressImageForUpload(file);
      const localPreview = URL.createObjectURL(compressed.file);
      setCoverPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return localPreview;
      });

      setCoverStatus(
        `Uploading (${Math.round(compressed.bytes / 1024)} KB ${compressed.mimeType})...`
      );
      const supabase = createSupabaseBrowserClient();
      const objectPath = `${Date.now()}-${sanitizeFilename(compressed.file.name)}`;

      const { error } = await supabase.storage
        .from("sermon-covers")
        .upload(objectPath, compressed.file, {
          contentType: compressed.mimeType,
          upsert: false,
        });

      if (error) {
        throw new Error(error.message);
      }

      const { data: urlData } = supabase.storage
        .from("sermon-covers")
        .getPublicUrl(objectPath);

      setCoverUrl(urlData.publicUrl);
      setCoverStatus(
        `Uploaded (${Math.round(compressed.bytes / 1024)} KB ${compressed.mimeType}).`
      );
    } catch (err) {
      setCoverError(
        err instanceof Error ? err.message : "Cover image upload failed."
      );
      setCoverStatus(null);
    } finally {
      setUploadingCover(false);
    }
  }

  async function handleAudioUpload(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];
    if (!file) return;

    setAudioError(null);
    const validation = validateAudioMp3File(file);
    if (!validation.ok) {
      setAudioError(validation.error);
      setAudioStatus(null);
      return;
    }

    setUploadingAudio(true);
    setAudioStatus(
      `Uploading MP3 (${(file.size / (1024 * 1024)).toFixed(1)} MB)...`
    );

    try {
      const supabase = createSupabaseBrowserClient();
      const objectPath = `${Date.now()}-${sanitizeFilename(file.name)}`;
      const { error } = await supabase.storage
        .from("sermon-audio")
        .upload(objectPath, file, {
          contentType: "audio/mpeg",
          upsert: false,
        });

      if (error) {
        throw new Error(error.message);
      }

      const { data: urlData } = supabase.storage
        .from("sermon-audio")
        .getPublicUrl(objectPath);

      setAudioUrl(urlData.publicUrl);
      setAudioStatus(
        `MP3 uploaded (${(file.size / (1024 * 1024)).toFixed(1)} MB).`
      );
    } catch (err) {
      setAudioError(
        err instanceof Error ? err.message : "MP3 audio upload failed."
      );
      setAudioStatus(null);
    } finally {
      setUploadingAudio(false);
    }
  }

  const activeSegment = segments.find((s) => s.id === selectedSegmentId);
  const placeholders = getPlaceholdersForSegment(activeSegment?.slug);
  const bodyError =
    state.fieldErrors?.content_json?.[0] ??
    state.fieldErrors?.devotional_text?.[0];

  const canNotify = isPublished && isPushConfigured;
  const pushPreview = useMemo(
    () =>
      composeSermonPushDraft({
        segmentSlug: activeSegment?.slug,
        title,
        preacher,
        scriptureReference,
        memoryVerse,
        devotionalText: plainTextValue,
        slug: slug || slugifyText(title) || "sermon",
      }),
    [
      activeSegment?.slug,
      title,
      preacher,
      scriptureReference,
      memoryVerse,
      plainTextValue,
      slug,
    ]
  );

  const busy = isPending || uploadingCover || uploadingAudio;
  const activeCoverPreview = coverPreviewUrl ?? (coverUrl || null);

  return (
    <form
      action={formAction}
      className="max-w-4xl space-y-8 rounded-2xl border border-[#0b1d3a]/15 bg-white p-6 shadow-xs sm:p-8"
      noValidate
    >
      {state.error ? (
        <div
          role="alert"
          className="rounded-lg border border-[#8b1e2d]/35 bg-[#8b1e2d]/10 px-4 py-3 text-sm font-semibold text-[#8b1e2d]"
        >
          {state.error}
        </div>
      ) : null}

      <div className="grid gap-6 md:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="sermon-segment"
            className="text-sm font-semibold text-[#0b1d3a]"
          >
            Content Segment <span aria-hidden="true">*</span>
          </label>
          <select
            id="sermon-segment"
            name="segment_id"
            required
            value={selectedSegmentId}
            onChange={(e) => setSelectedSegmentId(e.target.value)}
            className="min-h-12 w-full rounded-lg border border-[#475569] bg-white px-3.5 py-2.5 text-base text-[#0b1d3a]"
          >
            {segments.map((seg) => (
              <option key={seg.id} value={seg.id}>
                {seg.name}
                {seg.is_active ? "" : " (Hidden)"}
              </option>
            ))}
          </select>
          {activeSegment?.description ? (
            <p className="text-xs text-[#64748b]">{activeSegment.description}</p>
          ) : null}
          {state.fieldErrors?.segment_id?.[0] ? (
            <p role="alert" className="text-xs font-medium text-[#8b1e2d]">
              {state.fieldErrors.segment_id[0]}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="sermon-date"
            className="text-sm font-semibold text-[#0b1d3a]"
          >
            Date <span aria-hidden="true">*</span>
          </label>
          <input
            id="sermon-date"
            name="sermon_date"
            type="date"
            required
            value={sermonDate}
            onChange={(e) => setSermonDate(e.target.value)}
            className="min-h-12 w-full rounded-lg border border-[#475569] bg-white px-3.5 py-2.5 text-base text-[#0b1d3a]"
          />
          {state.fieldErrors?.sermon_date?.[0] ? (
            <p role="alert" className="text-xs font-medium text-[#8b1e2d]">
              {state.fieldErrors.sermon_date[0]}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-1.5 md:col-span-2">
          <label
            htmlFor="sermon-title"
            className="text-sm font-semibold text-[#0b1d3a]"
          >
            Title <span aria-hidden="true">*</span>
          </label>
          <input
            id="sermon-title"
            name="title"
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="min-h-12 w-full rounded-lg border border-[#475569] bg-white px-3.5 py-2.5 text-base text-[#0b1d3a]"
          />
          {state.fieldErrors?.title?.[0] ? (
            <p role="alert" className="text-xs font-medium text-[#8b1e2d]">
              {state.fieldErrors.title[0]}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="sermon-preacher"
            className="text-sm font-semibold text-[#0b1d3a]"
          >
            Preacher / Author <span aria-hidden="true">*</span>
          </label>
          <input
            id="sermon-preacher"
            name="preacher"
            type="text"
            required
            placeholder={placeholders.preacher}
            value={preacher}
            onChange={(e) => setPreacher(e.target.value)}
            className="min-h-12 w-full rounded-lg border border-[#475569] bg-white px-3.5 py-2.5 text-base text-[#0b1d3a]"
          />
          {state.fieldErrors?.preacher?.[0] ? (
            <p role="alert" className="text-xs font-medium text-[#8b1e2d]">
              {state.fieldErrors.preacher[0]}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="sermon-scripture"
            className="text-sm font-semibold text-[#0b1d3a]"
          >
            Scripture Reference (optional)
          </label>
          <input
            id="sermon-scripture"
            name="scripture_reference"
            type="text"
            value={scriptureReference}
            onChange={(e) => setScriptureReference(e.target.value)}
            placeholder={placeholders.scripture}
            className="min-h-12 w-full rounded-lg border border-[#475569] bg-white px-3.5 py-2.5 text-base text-[#0b1d3a]"
          />
          {state.fieldErrors?.scripture_reference?.[0] ? (
            <p role="alert" className="text-xs font-medium text-[#8b1e2d]">
              {state.fieldErrors.scripture_reference[0]}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="sermon-attribution"
            className="text-sm font-semibold text-[#0b1d3a]"
          >
            Source / Attribution (optional)
          </label>
          <input
            id="sermon-attribution"
            name="attribution"
            type="text"
            value={attribution}
            onChange={(e) => setAttribution(e.target.value)}
            placeholder={placeholders.attribution}
            className="min-h-12 w-full rounded-lg border border-[#475569] bg-white px-3.5 py-2.5 text-base text-[#0b1d3a]"
          />
          {state.fieldErrors?.attribution?.[0] ? (
            <p role="alert" className="text-xs font-medium text-[#8b1e2d]">
              {state.fieldErrors.attribution[0]}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="sermon-slug"
            className="text-sm font-semibold text-[#0b1d3a]"
          >
            Custom URL Slug (optional)
          </label>
          <input
            id="sermon-slug"
            name="slug"
            type="text"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-describedby="slug-hint"
            placeholder="auto-generated-from-title"
            className="min-h-12 w-full rounded-lg border border-[#475569] bg-white px-3.5 py-2.5 text-base text-[#0b1d3a]"
          />
          <span id="slug-hint" className="text-xs text-[#64748b]">
            Leave blank to generate automatically from the title.
          </span>
          {state.fieldErrors?.slug?.[0] ? (
            <p role="alert" className="text-xs font-medium text-[#8b1e2d]">
              {state.fieldErrors.slug[0]}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-1.5 md:col-span-2">
          <label
            htmlFor="sermon-memory-verse"
            className="text-sm font-semibold text-[#0b1d3a]"
          >
            Memory Verse (optional — highlighted on devotional cards &amp; reader)
          </label>
          <textarea
            id="sermon-memory-verse"
            name="memory_verse"
            rows={2}
            value={memoryVerse}
            onChange={(e) => setMemoryVerse(e.target.value)}
            placeholder={placeholders.memoryVerse}
            className="w-full rounded-lg border border-[#475569] bg-white px-3.5 py-2.5 text-sm leading-relaxed text-[#0b1d3a]"
          />
          {state.fieldErrors?.memory_verse?.[0] ? (
            <p role="alert" className="text-xs font-medium text-[#8b1e2d]">
              {state.fieldErrors.memory_verse[0]}
            </p>
          ) : null}
        </div>

        <HymnPickerField
          hymns={hymns}
          value={linkedHymnNumber}
          onChange={setLinkedHymnNumber}
          error={state.fieldErrors?.linked_hymn_number?.[0]}
          loadError={hymnsLoadError}
        />

        <div className="flex flex-col gap-1.5 md:col-span-2">
          <span
            id="sermon-body-label"
            className="text-sm font-semibold text-[#0b1d3a]"
          >
            Message / Devotional Content <span aria-hidden="true">*</span>
          </span>
          <input type="hidden" name="content_json" value={contentJsonString} />
          <input type="hidden" name="devotional_text" value={plainTextValue} />

          <RichTextEditor
            id="sermon-rich-body"
            labelId="sermon-body-label"
            initialDoc={initialRichDoc}
            placeholder={placeholders.editor}
            describedBy={bodyError ? "sermon-body-error" : undefined}
            hasError={Boolean(bodyError)}
            onChange={(serializedJson, plainText) => {
              setContentJsonString(serializedJson);
              setPlainTextValue(plainText);
            }}
          />

          {bodyError ? (
            <p
              id="sermon-body-error"
              role="alert"
              className="text-xs font-medium text-[#8b1e2d]"
            >
              {bodyError}
            </p>
          ) : null}
        </div>
      </div>

      {/* Optional Media Section (ADR-0004) */}
      <fieldset className="space-y-6 rounded-xl border border-[#0b1d3a]/15 bg-[#faf9f6] p-5">
        <legend className="px-2 font-display text-xl font-bold text-[#0b1d3a]">
          Optional Media (Leave blank for text-only devotionals)
        </legend>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="sermon-youtube"
            className="text-sm font-semibold text-[#0b1d3a]"
          >
            YouTube Video URL (optional)
          </label>
          <input
            id="sermon-youtube"
            name="youtube_url"
            type="url"
            value={youtubeUrl}
            onChange={(e) => setYoutubeUrl(e.target.value)}
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="https://www.youtube.com/watch?v=..."
            className="min-h-12 w-full rounded-lg border border-[#475569] bg-white px-3.5 py-2.5 text-base text-[#0b1d3a]"
          />
          {state.fieldErrors?.youtube_url?.[0] ? (
            <p role="alert" className="text-xs font-medium text-[#8b1e2d]">
              {state.fieldErrors.youtube_url[0]}
            </p>
          ) : null}
        </div>

        {/* Cover Image Upload */}
        <div className="space-y-3 border-t border-[#0b1d3a]/10 pt-4">
          <input type="hidden" name="cover_image_url" value={coverUrl} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="sermon-cover-file"
              className="flex items-center gap-2 text-sm font-semibold text-[#0b1d3a]"
            >
              <ImageIcon aria-hidden="true" className="size-4 text-[#9a7209]" />
              <span>Cover Artwork (optional — defaults to parish cover)</span>
            </label>
            {coverUrl ? (
              <Button
                variant="ghost"
                onClick={() => {
                  setCoverUrl("");
                  setCoverPreviewUrl((prev) => {
                    if (prev) URL.revokeObjectURL(prev);
                    return null;
                  });
                  setCoverStatus(null);
                  setCoverError(null);
                }}
                className="min-h-9 px-2.5 py-1 text-xs text-[#8b1e2d]"
              >
                <Trash2 aria-hidden="true" className="size-3.5" />
                <span>Remove cover</span>
              </Button>
            ) : null}
          </div>

          <input
            id="sermon-cover-file"
            type="file"
            accept="image/*"
            disabled={uploadingCover}
            onChange={handleCoverUpload}
            className="block w-full text-sm text-[#475569] file:mr-4 file:min-h-10 file:rounded-lg file:border-0 file:bg-[#0b1d3a] file:px-4 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-[#16325c]"
          />
          <p className="text-xs text-[#64748b]">
            Automatically compressed client-side to WebP (max 1600px, original
            aspect ratio preserved, ≤ 400 KB target; JPEG fallback ≤ 512 KB). If
            omitted, <code>{DEFAULT_SERMON_COVER_IMAGE}</code> is used.
          </p>

          {coverStatus ? (
            <p role="status" className="text-xs font-semibold text-[#16325c]">
              {coverStatus}
            </p>
          ) : null}
          {coverError ? (
            <p role="alert" className="text-xs font-semibold text-[#8b1e2d]">
              {coverError}
            </p>
          ) : null}
          {activeCoverPreview ? (
            <div className="relative aspect-video max-w-xs overflow-hidden rounded-xl border border-[#0b1d3a]/15 bg-[#0b1d3a]">
              {isDefaultSermonCover(activeCoverPreview) ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={activeCoverPreview}
                    alt="Selected cover preview"
                    className="h-full w-full object-cover"
                  />
                </>
              ) : (
                <>
                  <div
                    aria-hidden="true"
                    data-testid="sermon-cover-backdrop"
                    className="pointer-events-none absolute inset-0 scale-110 bg-cover bg-center blur-xl brightness-75 opacity-65"
                    style={{
                      backgroundImage:
                        toCssBackgroundImageUrl(activeCoverPreview),
                    }}
                  />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={activeCoverPreview}
                    alt="Selected cover preview"
                    className="relative z-10 h-full w-full object-contain p-1.5 drop-shadow-[0_6px_18px_rgba(11,29,58,0.35)]"
                  />
                </>
              )}
            </div>
          ) : null}
        </div>

        {/* MP3 Audio Upload */}
        <div className="space-y-3 border-t border-[#0b1d3a]/10 pt-4">
          <input type="hidden" name="audio_mp3_url" value={audioUrl} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="sermon-audio-file"
              className="flex items-center gap-2 text-sm font-semibold text-[#0b1d3a]"
            >
              <Headphones
                aria-hidden="true"
                className="size-4 text-[#9a7209]"
              />
              <span>Audio MP3 Recording (optional, ≤ 25 MB)</span>
            </label>
            {audioUrl ? (
              <Button
                variant="ghost"
                onClick={() => {
                  setAudioUrl("");
                  setAudioStatus(null);
                  setAudioError(null);
                }}
                className="min-h-9 px-2.5 py-1 text-xs text-[#8b1e2d]"
              >
                <Trash2 aria-hidden="true" className="size-3.5" />
                <span>Remove audio</span>
              </Button>
            ) : null}
          </div>

          <input
            id="sermon-audio-file"
            type="file"
            accept="audio/mpeg,.mp3"
            disabled={uploadingAudio}
            onChange={handleAudioUpload}
            className="block w-full text-sm text-[#475569] file:mr-4 file:min-h-10 file:rounded-lg file:border-0 file:bg-[#0b1d3a] file:px-4 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-[#16325c]"
          />

          {audioStatus ? (
            <p role="status" className="text-xs font-semibold text-[#16325c]">
              {audioStatus}
            </p>
          ) : null}
          {audioError ? (
            <p role="alert" className="text-xs font-semibold text-[#8b1e2d]">
              {audioError}
            </p>
          ) : null}
          {audioUrl ? (
            <audio controls preload="none" src={audioUrl} className="w-full" />
          ) : null}
        </div>
      </fieldset>

      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <input
            id="sermon-published"
            name="is_published"
            type="checkbox"
            checked={isPublished}
            onChange={(e) => {
              const checked = e.target.checked;
              setIsPublished(checked);
              if (!checked) setNotifySubscribers(false);
            }}
            className="size-5 rounded border-[#475569] accent-[#0b1d3a]"
          />
          <label
            htmlFor="sermon-published"
            className="text-sm font-semibold text-[#0b1d3a]"
          >
            Publish immediately on public website
          </label>
        </div>

        <div className="space-y-3 rounded-xl border border-[#0b1d3a]/15 bg-[#faf9f6] p-4">
          <div className="flex items-start gap-3">
            <input
              id="sermon-notify-subscribers"
              name="notify_subscribers"
              type="checkbox"
              checked={notifySubscribers && canNotify}
              disabled={!canNotify}
              onChange={(e) => setNotifySubscribers(e.target.checked)}
              className="mt-0.5 size-5 rounded border-[#475569] accent-[#0b1d3a] disabled:cursor-not-allowed disabled:opacity-50"
            />
            <div className="space-y-1">
              <label
                htmlFor="sermon-notify-subscribers"
                className="flex items-center gap-2 text-sm font-semibold text-[#0b1d3a]"
              >
                <Bell aria-hidden="true" className="size-4 text-[#9a7209]" />
                <span>Notify push subscribers when saved</span>
              </label>
              <p className="text-xs text-[#64748b]">
                {!isPushConfigured
                  ? "Push alerts are not configured yet (set OneSignal keys to enable)."
                  : !isPublished
                    ? "Enable 'Publish immediately' above before sending a subscriber alert."
                    : `Targets the ${getAudienceLabel(pushPreview.topic)} audience. Unchecked by default so routine edits never spam members.`}
              </p>
              {lastNotifiedAt ? (
                <p className="text-xs font-medium text-[#9a7209]">
                  Already notified on {formatLagosEventDateTime(lastNotifiedAt)}.
                  Leave unchecked for routine edits.
                </p>
              ) : null}
            </div>
          </div>

          {notifySubscribers && canNotify ? (
            <div className="rounded-lg border border-[#c59b27]/45 bg-white p-3 text-xs">
              <p className="font-bold text-[#16325c] uppercase">
                Push Alert Preview · {getAudienceLabel(pushPreview.topic)}
              </p>
              <p className="mt-1 font-semibold text-[#0b1d3a]">
                {pushPreview.title}
              </p>
              <p className="mt-0.5 text-[#475569]">{pushPreview.body}</p>
              <p className="mt-1 font-mono text-[11px] text-[#9a7209]">
                {pushPreview.targetPath}
              </p>
            </div>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-[#0b1d3a]/10 pt-5">
        <Button type="submit" size="lg" disabled={busy}>
          <Upload aria-hidden="true" className="size-4" />
          <span>{isPending ? "Saving..." : submitLabel}</span>
        </Button>

        <Link
          href="/admin/sermons"
          className="inline-flex min-h-12 items-center rounded-lg border border-[#0b1d3a]/25 bg-white px-5 py-2.5 text-sm font-semibold text-[#0b1d3a] hover:bg-[#f2eee6]"
        >
          Cancel
        </Link>
      </div>
    </form>
  );
}
