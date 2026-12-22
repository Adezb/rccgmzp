"use client";

import { Headphones, ImageIcon, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import type { SermonActionState } from "@/app/admin/(dashboard)/sermons/actions";
import { Button } from "@/components/ui/Button";
import {
  compressImageForUpload,
  validateAudioMp3File,
} from "@/lib/media/compress-image";
import { DEFAULT_SERMON_COVER_IMAGE } from "@/lib/media/storage";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Sermon } from "@/types/database";

interface SermonFormProps {
  action: (
    prevState: SermonActionState,
    formData: FormData
  ) => Promise<SermonActionState>;
  initialSermon?: Sermon;
  submitLabel: string;
}

function sanitizeFilename(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9._-]+/g, "-");
}

export function SermonForm({
  action,
  initialSermon,
  submitLabel,
}: SermonFormProps) {
  const [state, formAction, isPending] = useActionState<
    SermonActionState,
    FormData
  >(action, {});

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

  const busy = isPending || uploadingCover || uploadingAudio;
  const activeCoverPreview = coverPreviewUrl ?? (coverUrl || null);

  return (
    <form
      action={formAction}
      className="max-w-5xl space-y-8 rounded-2xl border border-[#0b1d3a]/15 bg-white p-6 shadow-xs sm:p-8"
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
        <div className="flex flex-col gap-1.5 md:col-span-2">
          <label
            htmlFor="sermon-title"
            className="text-sm font-semibold text-[#0b1d3a]"
          >
            Sermon Title <span aria-hidden="true">*</span>
          </label>
          <input
            id="sermon-title"
            name="title"
            type="text"
            required
            defaultValue={initialSermon?.title ?? ""}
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
            Preacher <span aria-hidden="true">*</span>
          </label>
          <input
            id="sermon-preacher"
            name="preacher"
            type="text"
            required
            defaultValue={initialSermon?.preacher ?? ""}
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
            Scripture Reference <span aria-hidden="true">*</span>
          </label>
          <input
            id="sermon-scripture"
            name="scripture_reference"
            type="text"
            required
            defaultValue={initialSermon?.scripture_reference ?? ""}
            placeholder="e.g. Obadiah 1:17"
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
            htmlFor="sermon-date"
            className="text-sm font-semibold text-[#0b1d3a]"
          >
            Sermon Date <span aria-hidden="true">*</span>
          </label>
          <input
            id="sermon-date"
            name="sermon_date"
            type="date"
            required
            defaultValue={
              initialSermon?.sermon_date ??
              new Date().toISOString().slice(0, 10)
            }
            className="min-h-12 w-full rounded-lg border border-[#475569] bg-white px-3.5 py-2.5 text-base text-[#0b1d3a]"
          />
          {state.fieldErrors?.sermon_date?.[0] ? (
            <p role="alert" className="text-xs font-medium text-[#8b1e2d]">
              {state.fieldErrors.sermon_date[0]}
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
            defaultValue={initialSermon?.slug ?? ""}
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-describedby="slug-hint"
            placeholder="auto-generated-from-title"
            className="min-h-12 w-full rounded-lg border border-[#475569] bg-white px-3.5 py-2.5 text-base text-[#0b1d3a]"
          />
          <span id="slug-hint" className="text-xs text-[#64748b]">
            Leave blank to generate automatically from the sermon title.
          </span>
          {state.fieldErrors?.slug?.[0] ? (
            <p role="alert" className="text-xs font-medium text-[#8b1e2d]">
              {state.fieldErrors.slug[0]}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-1.5 md:col-span-2">
          <label
            htmlFor="sermon-devotional"
            className="text-sm font-semibold text-[#0b1d3a]"
          >
            Devotional / Sermon Notes <span aria-hidden="true">*</span>
          </label>
          <textarea
            id="sermon-devotional"
            name="devotional_text"
            required
            rows={9}
            defaultValue={initialSermon?.devotional_text ?? ""}
            className="w-full rounded-lg border border-[#475569] bg-white px-3.5 py-2.5 text-base leading-relaxed text-[#0b1d3a]"
          />
          {state.fieldErrors?.devotional_text?.[0] ? (
            <p role="alert" className="text-xs font-medium text-[#8b1e2d]">
              {state.fieldErrors.devotional_text[0]}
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
            defaultValue={initialSermon?.youtube_url ?? ""}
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
            Automatically compressed client-side to WebP (max 1600px, ≤ 400 KB
            target; JPEG fallback ≤ 512 KB). If omitted,{" "}
            <code>{DEFAULT_SERMON_COVER_IMAGE}</code> is used.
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
            <div className="max-w-xs overflow-hidden rounded-xl border border-[#0b1d3a]/15 bg-white">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activeCoverPreview}
                alt="Selected sermon cover preview"
                className="aspect-video w-full object-cover"
              />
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

      <div className="flex items-center gap-3">
        <input
          id="sermon-published"
          name="is_published"
          type="checkbox"
          defaultChecked={initialSermon?.is_published ?? true}
          className="size-5 rounded border-[#475569] accent-[#0b1d3a]"
        />
        <label
          htmlFor="sermon-published"
          className="text-sm font-semibold text-[#0b1d3a]"
        >
          Publish immediately on public website
        </label>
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
