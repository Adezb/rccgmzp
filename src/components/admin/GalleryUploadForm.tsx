"use client";

import { ImagePlus, Trash2, Upload } from "lucide-react";
import { useActionState, useEffect, useRef, useState } from "react";
import {
  createGalleryItemAction,
  type GalleryActionState,
} from "@/app/admin/(dashboard)/gallery/actions";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/ToastRegion";
import { compressImageForUpload } from "@/lib/media/compress-image";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { GALLERY_CATEGORIES } from "@/lib/validators/gallery";

function sanitizeFilename(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9._-]+/g, "-");
}

export function GalleryUploadForm() {
  const { showToast } = useToast();
  const formRef = useRef<HTMLFormElement | null>(null);
  const [state, formAction, isPending] = useActionState<
    GalleryActionState,
    FormData
  >(createGalleryItemAction, {});

  const [imageUrl, setImageUrl] = useState("");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    if (state.ok && state.message) {
      formRef.current?.reset();
      setImageUrl("");
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      setUploadStatus(null);
      setUploadError(null);
      showToast({ title: state.message, tone: "success" });
    }
  }, [state, showToast]);

  async function handlePhotoSelect(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];
    if (!file) return;

    setUploadError(null);
    setUploadStatus("Compressing photo to WebP...");
    setUploading(true);

    try {
      const compressed = await compressImageForUpload(file);
      const localPreview = URL.createObjectURL(compressed.file);
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return localPreview;
      });

      setUploadStatus(
        `Uploading (${Math.round(compressed.bytes / 1024)} KB ${compressed.mimeType})...`
      );
      const supabase = createSupabaseBrowserClient();
      const objectPath = `${Date.now()}-${sanitizeFilename(compressed.file.name)}`;

      const { error } = await supabase.storage
        .from("gallery-media")
        .upload(objectPath, compressed.file, {
          contentType: compressed.mimeType,
          upsert: false,
        });

      if (error) {
        throw new Error(error.message);
      }

      const { data: urlData } = supabase.storage
        .from("gallery-media")
        .getPublicUrl(objectPath);

      setImageUrl(urlData.publicUrl);
      setUploadStatus(
        `Uploaded (${Math.round(compressed.bytes / 1024)} KB ${compressed.mimeType}).`
      );
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Gallery photo upload failed."
      );
      setUploadStatus(null);
    } finally {
      setUploading(false);
    }
  }

  return (
    <form
      ref={formRef}
      action={formAction}
      className="space-y-6 rounded-2xl border border-[#0b1d3a]/15 bg-white p-6 shadow-xs"
      noValidate
    >
      <div className="flex items-center gap-2">
        <ImagePlus aria-hidden="true" className="size-5 text-[#9a7209]" />
        <h2 className="font-display text-2xl font-bold text-[#0b1d3a]">
          Upload Parish Gallery Photo
        </h2>
      </div>

      {state.error ? (
        <div
          role="alert"
          className="rounded-lg border border-[#8b1e2d]/35 bg-[#8b1e2d]/10 px-4 py-3 text-sm font-semibold text-[#8b1e2d]"
        >
          {state.error}
        </div>
      ) : null}

      <input type="hidden" name="image_url" value={imageUrl} />

      <div className="space-y-3 rounded-xl border border-[#0b1d3a]/15 bg-[#faf9f6] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="gallery-photo-file"
            className="text-sm font-semibold text-[#0b1d3a]"
          >
            Photo File <span aria-hidden="true">*</span>
          </label>
          {imageUrl ? (
            <Button
              variant="ghost"
              onClick={() => {
                setImageUrl("");
                setPreviewUrl((prev) => {
                  if (prev) URL.revokeObjectURL(prev);
                  return null;
                });
                setUploadStatus(null);
                setUploadError(null);
              }}
              className="min-h-9 px-2.5 py-1 text-xs text-[#8b1e2d]"
            >
              <Trash2 aria-hidden="true" className="size-3.5" />
              <span>Clear photo</span>
            </Button>
          ) : null}
        </div>

        <input
          id="gallery-photo-file"
          type="file"
          accept="image/*"
          disabled={uploading}
          onChange={handlePhotoSelect}
          className="block w-full text-sm text-[#475569] file:mr-4 file:min-h-10 file:rounded-lg file:border-0 file:bg-[#0b1d3a] file:px-4 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-[#16325c]"
        />
        <p className="text-xs text-[#64748b]">
          Compressed client-side to WebP (max 1600px, ≤ 400 KB target; JPEG
          fallback ≤ 512 KB).
        </p>

        {uploadStatus ? (
          <p role="status" className="text-xs font-semibold text-[#16325c]">
            {uploadStatus}
          </p>
        ) : null}
        {uploadError ? (
          <p role="alert" className="text-xs font-semibold text-[#8b1e2d]">
            {uploadError}
          </p>
        ) : null}
        {state.fieldErrors?.image_url?.[0] ? (
          <p role="alert" className="text-xs font-semibold text-[#8b1e2d]">
            {state.fieldErrors.image_url[0]}
          </p>
        ) : null}
        {previewUrl ? (
          <div className="max-w-xs overflow-hidden rounded-xl border border-[#0b1d3a]/15 bg-white">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewUrl}
              alt="Compressed gallery photo preview"
              className="aspect-[4/3] w-full object-cover"
            />
          </div>
        ) : null}
      </div>

      <div className="grid gap-5 md:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="gallery-title"
            className="text-sm font-semibold text-[#0b1d3a]"
          >
            Title <span aria-hidden="true">*</span>
          </label>
          <input
            id="gallery-title"
            name="title"
            type="text"
            required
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
            htmlFor="gallery-category"
            className="text-sm font-semibold text-[#0b1d3a]"
          >
            Category
          </label>
          <select
            id="gallery-category"
            name="category"
            defaultValue="Worship"
            className="min-h-12 w-full rounded-lg border border-[#475569] bg-white px-3.5 py-2.5 text-base text-[#0b1d3a]"
          >
            {GALLERY_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="gallery-order"
            className="text-sm font-semibold text-[#0b1d3a]"
          >
            Display Order
          </label>
          <input
            id="gallery-order"
            name="display_order"
            type="text"
            inputMode="numeric"
            defaultValue="0"
            className="min-h-12 w-full rounded-lg border border-[#475569] bg-white px-3.5 py-2.5 text-base text-[#0b1d3a]"
          />
        </div>

        <div className="flex flex-col gap-1.5 md:col-span-3">
          <label
            htmlFor="gallery-caption"
            className="text-sm font-semibold text-[#0b1d3a]"
          >
            Caption (optional)
          </label>
          <input
            id="gallery-caption"
            name="caption"
            type="text"
            className="min-h-12 w-full rounded-lg border border-[#475569] bg-white px-3.5 py-2.5 text-base text-[#0b1d3a]"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <input
            id="gallery-published"
            name="is_published"
            type="checkbox"
            defaultChecked
            className="size-5 rounded border-[#475569] accent-[#0b1d3a]"
          />
          <label
            htmlFor="gallery-published"
            className="text-sm font-semibold text-[#0b1d3a]"
          >
            Publish immediately on About page
          </label>
        </div>

        <Button type="submit" size="lg" disabled={isPending || uploading}>
          <Upload aria-hidden="true" className="size-4" />
          <span>{isPending ? "Saving..." : "Add to Gallery"}</span>
        </Button>
      </div>
    </form>
  );
}
