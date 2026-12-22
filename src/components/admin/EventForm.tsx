"use client";

import { ImageIcon, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import type { EventActionState } from "@/app/admin/(dashboard)/events/actions";
import { Button } from "@/components/ui/Button";
import { compressImageForUpload } from "@/lib/media/compress-image";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { toLagosDateTimeLocalInput } from "@/lib/validators/event";
import type { EventItem } from "@/types/database";

interface EventFormProps {
  action: (
    prevState: EventActionState,
    formData: FormData
  ) => Promise<EventActionState>;
  initialEvent?: EventItem;
  submitLabel: string;
}

function sanitizeFilename(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9._-]+/g, "-");
}

export function EventForm({
  action,
  initialEvent,
  submitLabel,
}: EventFormProps) {
  const [state, formAction, isPending] = useActionState<
    EventActionState,
    FormData
  >(action, {});

  const [flyerUrl, setFlyerUrl] = useState(
    initialEvent?.flyer_image_url ?? ""
  );
  const [flyerPreviewUrl, setFlyerPreviewUrl] = useState<string | null>(null);
  const [flyerStatus, setFlyerStatus] = useState<string | null>(null);
  const [flyerError, setFlyerError] = useState<string | null>(null);
  const [uploadingFlyer, setUploadingFlyer] = useState(false);

  useEffect(() => {
    return () => {
      if (flyerPreviewUrl) {
        URL.revokeObjectURL(flyerPreviewUrl);
      }
    };
  }, [flyerPreviewUrl]);

  async function handleFlyerUpload(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];
    if (!file) return;

    setFlyerError(null);
    setFlyerStatus("Compressing flyer to WebP...");
    setUploadingFlyer(true);

    try {
      const compressed = await compressImageForUpload(file);
      const localPreview = URL.createObjectURL(compressed.file);
      setFlyerPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return localPreview;
      });

      setFlyerStatus(
        `Uploading (${Math.round(compressed.bytes / 1024)} KB ${compressed.mimeType})...`
      );
      const supabase = createSupabaseBrowserClient();
      const objectPath = `${Date.now()}-${sanitizeFilename(compressed.file.name)}`;

      const { error } = await supabase.storage
        .from("event-flyers")
        .upload(objectPath, compressed.file, {
          contentType: compressed.mimeType,
          upsert: false,
        });

      if (error) {
        throw new Error(error.message);
      }

      const { data: urlData } = supabase.storage
        .from("event-flyers")
        .getPublicUrl(objectPath);

      setFlyerUrl(urlData.publicUrl);
      setFlyerStatus(
        `Flyer uploaded (${Math.round(compressed.bytes / 1024)} KB ${compressed.mimeType}).`
      );
    } catch (err) {
      setFlyerError(
        err instanceof Error ? err.message : "Flyer upload failed."
      );
      setFlyerStatus(null);
    } finally {
      setUploadingFlyer(false);
    }
  }

  const busy = isPending || uploadingFlyer;
  const activePreview = flyerPreviewUrl ?? (flyerUrl || null);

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
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="event-title"
            className="text-sm font-semibold text-[#0b1d3a]"
          >
            Event Title <span aria-hidden="true">*</span>
          </label>
          <input
            id="event-title"
            name="title"
            type="text"
            required
            defaultValue={initialEvent?.title ?? ""}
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
            htmlFor="event-theme"
            className="text-sm font-semibold text-[#0b1d3a]"
          >
            Program Theme (optional)
          </label>
          <input
            id="event-theme"
            name="theme"
            type="text"
            defaultValue={initialEvent?.theme ?? ""}
            placeholder="e.g. Possessing Your Possessions"
            className="min-h-12 w-full rounded-lg border border-[#475569] bg-white px-3.5 py-2.5 text-base text-[#0b1d3a]"
          />
          {state.fieldErrors?.theme?.[0] ? (
            <p role="alert" className="text-xs font-medium text-[#8b1e2d]">
              {state.fieldErrors.theme[0]}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="event-start"
            className="text-sm font-semibold text-[#0b1d3a]"
          >
            Start Date &amp; Time (WAT · Africa/Lagos){" "}
            <span aria-hidden="true">*</span>
          </label>
          <input
            id="event-start"
            name="start_at"
            type="datetime-local"
            required
            defaultValue={toLagosDateTimeLocalInput(initialEvent?.start_at)}
            className="min-h-12 w-full rounded-lg border border-[#475569] bg-white px-3.5 py-2.5 text-base text-[#0b1d3a]"
          />
          {state.fieldErrors?.start_at?.[0] ? (
            <p role="alert" className="text-xs font-medium text-[#8b1e2d]">
              {state.fieldErrors.start_at[0]}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="event-end"
            className="text-sm font-semibold text-[#0b1d3a]"
          >
            End Date &amp; Time (optional · WAT)
          </label>
          <input
            id="event-end"
            name="end_at"
            type="datetime-local"
            defaultValue={toLagosDateTimeLocalInput(initialEvent?.end_at)}
            className="min-h-12 w-full rounded-lg border border-[#475569] bg-white px-3.5 py-2.5 text-base text-[#0b1d3a]"
          />
          {state.fieldErrors?.end_at?.[0] ? (
            <p role="alert" className="text-xs font-medium text-[#8b1e2d]">
              {state.fieldErrors.end_at[0]}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="event-location"
            className="text-sm font-semibold text-[#0b1d3a]"
          >
            Location <span aria-hidden="true">*</span>
          </label>
          <input
            id="event-location"
            name="location"
            type="text"
            required
            defaultValue={
              initialEvent?.location ??
              "RCCG Mount Zion Parish, 45 Yetunde Brown Street, Ifako, Gbagada"
            }
            className="min-h-12 w-full rounded-lg border border-[#475569] bg-white px-3.5 py-2.5 text-base text-[#0b1d3a]"
          />
          {state.fieldErrors?.location?.[0] ? (
            <p role="alert" className="text-xs font-medium text-[#8b1e2d]">
              {state.fieldErrors.location[0]}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="event-slug"
            className="text-sm font-semibold text-[#0b1d3a]"
          >
            Custom URL Slug (optional)
          </label>
          <input
            id="event-slug"
            name="slug"
            type="text"
            defaultValue={initialEvent?.slug ?? ""}
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="auto-generated-from-title"
            className="min-h-12 w-full rounded-lg border border-[#475569] bg-white px-3.5 py-2.5 text-base text-[#0b1d3a]"
          />
          {state.fieldErrors?.slug?.[0] ? (
            <p role="alert" className="text-xs font-medium text-[#8b1e2d]">
              {state.fieldErrors.slug[0]}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-1.5 md:col-span-2">
          <label
            htmlFor="event-description"
            className="text-sm font-semibold text-[#0b1d3a]"
          >
            Description <span aria-hidden="true">*</span>
          </label>
          <textarea
            id="event-description"
            name="description"
            required
            rows={5}
            defaultValue={initialEvent?.description ?? ""}
            className="w-full rounded-lg border border-[#475569] bg-white px-3.5 py-2.5 text-base leading-relaxed text-[#0b1d3a]"
          />
          {state.fieldErrors?.description?.[0] ? (
            <p role="alert" className="text-xs font-medium text-[#8b1e2d]">
              {state.fieldErrors.description[0]}
            </p>
          ) : null}
        </div>
      </div>

      {/* Optional Flyer Uploader */}
      <div className="space-y-3 rounded-xl border border-[#0b1d3a]/15 bg-[#faf9f6] p-5">
        <input type="hidden" name="flyer_image_url" value={flyerUrl} />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="event-flyer-file"
            className="flex items-center gap-2 text-sm font-semibold text-[#0b1d3a]"
          >
            <ImageIcon aria-hidden="true" className="size-4 text-[#9a7209]" />
            <span>Event Flyer Image (optional)</span>
          </label>
          {flyerUrl ? (
            <Button
              variant="ghost"
              onClick={() => {
                setFlyerUrl("");
                setFlyerPreviewUrl((prev) => {
                  if (prev) URL.revokeObjectURL(prev);
                  return null;
                });
                setFlyerStatus(null);
                setFlyerError(null);
              }}
              className="min-h-9 px-2.5 py-1 text-xs text-[#8b1e2d]"
            >
              <Trash2 aria-hidden="true" className="size-3.5" />
              <span>Remove flyer</span>
            </Button>
          ) : null}
        </div>

        <input
          id="event-flyer-file"
          type="file"
          accept="image/*"
          disabled={uploadingFlyer}
          onChange={handleFlyerUpload}
          className="block w-full text-sm text-[#475569] file:mr-4 file:min-h-10 file:rounded-lg file:border-0 file:bg-[#0b1d3a] file:px-4 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-[#16325c]"
        />
        <p className="text-xs text-[#64748b]">
          Compressed client-side to WebP (max 1600px, ≤ 400 KB target; JPEG
          fallback ≤ 512 KB).
        </p>

        {flyerStatus ? (
          <p role="status" className="text-xs font-semibold text-[#16325c]">
            {flyerStatus}
          </p>
        ) : null}
        {flyerError ? (
          <p role="alert" className="text-xs font-semibold text-[#8b1e2d]">
            {flyerError}
          </p>
        ) : null}
        {activePreview ? (
          <div className="max-w-xs overflow-hidden rounded-xl border border-[#0b1d3a]/15 bg-white">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={activePreview}
              alt="Selected event flyer preview"
              className="aspect-[4/3] w-full object-cover"
            />
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-6">
        <div className="flex items-center gap-3">
          <input
            id="event-featured"
            name="is_featured"
            type="checkbox"
            defaultChecked={initialEvent?.is_featured ?? false}
            className="size-5 rounded border-[#475569] accent-[#0b1d3a]"
          />
          <label
            htmlFor="event-featured"
            className="text-sm font-semibold text-[#0b1d3a]"
          >
            Highlight as featured event
          </label>
        </div>

        <div className="flex items-center gap-3">
          <input
            id="event-published"
            name="is_published"
            type="checkbox"
            defaultChecked={initialEvent?.is_published ?? true}
            className="size-5 rounded border-[#475569] accent-[#0b1d3a]"
          />
          <label
            htmlFor="event-published"
            className="text-sm font-semibold text-[#0b1d3a]"
          >
            Publish immediately on public events page
          </label>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-[#0b1d3a]/10 pt-5">
        <Button type="submit" size="lg" disabled={busy}>
          <Upload aria-hidden="true" className="size-4" />
          <span>{isPending ? "Saving..." : submitLabel}</span>
        </Button>

        <Link
          href="/admin/events"
          className="inline-flex min-h-12 items-center rounded-lg border border-[#0b1d3a]/25 bg-white px-5 py-2.5 text-sm font-semibold text-[#0b1d3a] hover:bg-[#f2eee6]"
        >
          Cancel
        </Link>
      </div>
    </form>
  );
}
