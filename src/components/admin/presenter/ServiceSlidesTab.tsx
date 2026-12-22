"use client";

import {
  ArrowDown,
  ArrowUp,
  Copy,
  ImagePlus,
  Layers,
  Music2,
  Pencil,
  Play,
  Plus,
  Save,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ChurchAnthemPanel } from "@/components/admin/presenter/ChurchAnthemPanel";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/ToastRegion";
import { uploadFileToSignedUrl } from "@/lib/media/upload-signed";
import {
  CUSTOM_SLIDE_BACKGROUND_PRESETS,
  CUSTOM_SLIDE_CHROME_OPTIONS,
  CUSTOM_SLIDE_IMAGE_BACKDROP_OPTIONS,
  CUSTOM_SLIDE_IMAGE_FIT_OPTIONS,
  CUSTOM_SLIDE_KICKER_PRESETS,
  MAX_CUSTOM_SLIDES,
  SUNDAY_ORDER_TEMPLATES,
  computeTemplatesToAdd,
  createBlankCustomSlide,
  createSlideFromTemplate,
  generateCustomSlideId,
  getDefaultCustomSlideImageFit,
  resolveCustomSlideImageBackdrop,
  resolveCustomSlideImageFit,
} from "@/lib/projection/slides";
import {
  SLIDE_IMAGE_MAX_BYTES,
  SLIDE_IMAGE_MIME_TYPES,
  customSlideSchema,
} from "@/lib/validators/projection";
import type {
  CustomSlide,
  CustomSlideBackgroundPreset,
  CustomSlideChromeStyle,
  CustomSlideImageBackdrop,
  CustomSlideImageFit,
} from "@/types/database";

interface ServiceSlidesTabProps {
  slides: CustomSlide[];
  activeSlideId: string | null;
  isCustomSlideLive: boolean;
  isAnthemLive: boolean;
  activeAnthemIndex: number;
  initialAnthemOpen?: boolean;
  onSaveSlides: (
    nextSlides: CustomSlide[],
    projectSlideId?: string | null
  ) => void;
  onProjectSlide: (slideId: string) => void;
  onDeleteSlide: (slideId: string) => void;
  onProjectAnthemSlide: (index: number) => void;
  onPrevAnthemSlide: () => void;
  onNextAnthemSlide: () => void;
}

function getSlideDisplayTitle(slide: CustomSlide): string {
  if (slide.heading) return slide.heading;
  if (slide.kicker) return slide.kicker;
  if (slide.body) return slide.body.split(/\r?\n/)[0] ?? "Service Slide";
  if (slide.chrome_style === "image_only") return "Graphic / Flyer Slide";
  return "Untitled Service Slide";
}

async function deleteSlideImageFromStorage(storagePath: string) {
  await fetch("/api/admin/presenter/media", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "delete_slide_image",
      storagePath,
    }),
  }).catch(() => undefined);
}

export function ServiceSlidesTab({
  slides,
  activeSlideId,
  isCustomSlideLive,
  isAnthemLive,
  activeAnthemIndex,
  initialAnthemOpen = false,
  onSaveSlides,
  onProjectSlide,
  onDeleteSlide,
  onProjectAnthemSlide,
  onPrevAnthemSlide,
  onNextAnthemSlide,
}: ServiceSlidesTabProps) {
  const { showToast } = useToast();
  const [editingIsNew, setEditingIsNew] = useState(false);
  const [draft, setDraft] = useState<CustomSlide | null>(null);
  const [hasManualFitOverride, setHasManualFitOverride] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [templateMenuOpen, setTemplateMenuOpen] = useState(false);
  const [anthemPanelOpen, setAnthemPanelOpen] = useState(initialAnthemOpen);
  const uploadAbortRef = useRef<AbortController | null>(null);
  const tempUploadedPathRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      uploadAbortRef.current?.abort();
    };
  }, []);

  function openNewSlideEditor() {
    if (slides.length >= MAX_CUSTOM_SLIDES) {
      setDraftError(`Maximum ${MAX_CUSTOM_SLIDES} service slides reached.`);
      return;
    }
    tempUploadedPathRef.current = null;
    setDraft(createBlankCustomSlide());
    setHasManualFitOverride(false);
    setEditingIsNew(true);
    setDraftError(null);
    setTemplateMenuOpen(false);
  }

  function openEditSlide(slide: CustomSlide) {
    tempUploadedPathRef.current = null;
    setDraft({
      ...slide,
      image_fit: resolveCustomSlideImageFit(slide),
      image_backdrop: resolveCustomSlideImageBackdrop(slide),
    });
    setHasManualFitOverride(
      slide.image_fit !== undefined &&
        slide.image_fit !== getDefaultCustomSlideImageFit(slide.chrome_style)
    );
    setEditingIsNew(false);
    setDraftError(null);
    setTemplateMenuOpen(false);
  }

  async function cancelDraft() {
    uploadAbortRef.current?.abort();
    const unsavedTempPath = tempUploadedPathRef.current;
    tempUploadedPathRef.current = null;
    if (
      unsavedTempPath &&
      !slides.some((s) => s.background_storage_path === unsavedTempPath)
    ) {
      await deleteSlideImageFromStorage(unsavedTempPath);
    }
    setDraft(null);
    setHasManualFitOverride(false);
    setEditingIsNew(false);
    setDraftError(null);
    setUploadingImage(false);
    setUploadProgress(null);
  }

  function handleAddAllSundayTemplates() {
    const plan = computeTemplatesToAdd(
      slides,
      SUNDAY_ORDER_TEMPLATES,
      MAX_CUSTOM_SLIDES
    );

    if (plan.isFull) {
      setDraftError(`Maximum ${MAX_CUSTOM_SLIDES} service slides reached.`);
      setTemplateMenuOpen(false);
      showToast({
        tone: "info",
        title: "Service slide deck is full",
        description: `All ${MAX_CUSTOM_SLIDES} slots are already in use.`,
      });
      return;
    }

    if (plan.addedCount === 0) {
      setDraftError(null);
      setTemplateMenuOpen(false);
      showToast({
        tone: "info",
        title: "All order templates already present",
        description: `All ${plan.alreadyPresentCount} Sunday templates are already in your deck.`,
      });
      return;
    }

    onSaveSlides([...slides, ...plan.toAdd]);
    setTemplateMenuOpen(false);
    setDraftError(null);

    const summaryParts: string[] = [];
    if (plan.alreadyPresentCount > 0) {
      summaryParts.push(`${plan.alreadyPresentCount} already present`);
    }
    if (plan.skippedDueToCap > 0) {
      summaryParts.push(
        `${plan.skippedDueToCap} skipped at ${MAX_CUSTOM_SLIDES}-slide cap`
      );
    }

    showToast({
      tone: "success",
      title: `Added ${plan.addedCount} template${plan.addedCount === 1 ? "" : "s"}`,
      description:
        summaryParts.length > 0
          ? summaryParts.join(" · ")
          : "Sunday Order-of-Service deck updated.",
    });
  }

  function handleAddSingleTemplate(index: number) {
    if (slides.length >= MAX_CUSTOM_SLIDES) {
      setDraftError(`Maximum ${MAX_CUSTOM_SLIDES} service slides reached.`);
      return;
    }
    const template = SUNDAY_ORDER_TEMPLATES[index];
    if (!template) return;
    const created = createSlideFromTemplate(template);
    onSaveSlides([...slides, created]);
    setTemplateMenuOpen(false);
    setDraftError(null);
  }

  function handleMoveSlide(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= slides.length) return;
    const next = [...slides];
    const [moved] = next.splice(index, 1);
    if (!moved) return;
    next.splice(target, 0, moved);
    onSaveSlides(next);
  }

  function handleDuplicateSlide(slide: CustomSlide) {
    if (slides.length >= MAX_CUSTOM_SLIDES) {
      setDraftError(`Maximum ${MAX_CUSTOM_SLIDES} service slides reached.`);
      return;
    }
    const copy: CustomSlide = {
      ...slide,
      id: generateCustomSlideId(),
      heading: slide.heading ? `${slide.heading} (Copy)` : null,
      image_fit: resolveCustomSlideImageFit(slide),
      image_backdrop: resolveCustomSlideImageBackdrop(slide),
    };
    const idx = slides.findIndex((s) => s.id === slide.id);
    const next = [...slides];
    next.splice(idx >= 0 ? idx + 1 : next.length, 0, copy);
    onSaveSlides(next);
  }

  async function handleImageUpload(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !draft) return;

    const mime = file.type.toLowerCase();
    if (!(SLIDE_IMAGE_MIME_TYPES as ReadonlyArray<string>).includes(mime)) {
      setDraftError("Slide background must be a JPG, PNG, or WebP image.");
      return;
    }
    if (file.size <= 0 || file.size > SLIDE_IMAGE_MAX_BYTES) {
      setDraftError("Slide background image must be 5 MB or smaller.");
      return;
    }

    setDraftError(null);
    setUploadingImage(true);
    setUploadProgress(0);

    const abortController = new AbortController();
    uploadAbortRef.current = abortController;

    try {
      const signRes = await fetch("/api/admin/presenter/media/sign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "slide_image",
          filename: file.name,
          contentType: mime,
          sizeBytes: file.size,
        }),
        signal: abortController.signal,
      });

      const signJson = (await signRes.json().catch(() => ({}))) as {
        signedUrl?: string;
        storagePath?: string;
        publicUrl?: string;
        error?: string;
      };

      if (
        !signRes.ok ||
        !signJson.signedUrl ||
        !signJson.storagePath ||
        !signJson.publicUrl
      ) {
        throw new Error(
          signJson.error ?? "Failed to initialize slide image upload."
        );
      }

      await uploadFileToSignedUrl({
        signedUrl: signJson.signedUrl,
        file,
        onProgress: setUploadProgress,
        signal: abortController.signal,
      });

      const previousTempPath = tempUploadedPathRef.current;
      if (
        previousTempPath &&
        previousTempPath !== signJson.storagePath &&
        !slides.some((s) => s.background_storage_path === previousTempPath)
      ) {
        await deleteSlideImageFromStorage(previousTempPath);
      }

      tempUploadedPathRef.current = signJson.storagePath;
      setDraft((prev) =>
        prev
          ? {
              ...prev,
              background_image_url: signJson.publicUrl ?? null,
              background_storage_path: signJson.storagePath ?? null,
              scrim_opacity:
                prev.chrome_style === "image_only" ? 0 : prev.scrim_opacity,
              image_fit: resolveCustomSlideImageFit(prev),
              image_backdrop: resolveCustomSlideImageBackdrop(prev),
            }
          : prev
      );
    } catch (err) {
      setDraftError(
        err instanceof Error ? err.message : "Slide background upload failed."
      );
    } finally {
      uploadAbortRef.current = null;
      setUploadingImage(false);
      setUploadProgress(null);
    }
  }

  async function handleRemoveDraftImage() {
    if (!draft) return;
    const removedPath = draft.background_storage_path;
    if (
      removedPath &&
      !slides.some((s) => s.background_storage_path === removedPath)
    ) {
      await deleteSlideImageFromStorage(removedPath);
      if (tempUploadedPathRef.current === removedPath) {
        tempUploadedPathRef.current = null;
      }
    }
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            background_image_url: null,
            background_storage_path: null,
          }
        : prev
    );
  }

  function handleCommitDraft(goLiveAfterSave: boolean) {
    if (!draft) return;
    const parsed = customSlideSchema.safeParse(draft);
    if (!parsed.success) {
      setDraftError(
        parsed.error.issues[0]?.message ?? "Please complete slide details."
      );
      return;
    }

    const validated = parsed.data;
    const nextSlides = editingIsNew
      ? [...slides, validated]
      : slides.map((s) => (s.id === validated.id ? validated : s));

    if (nextSlides.length > MAX_CUSTOM_SLIDES) {
      setDraftError(`Maximum ${MAX_CUSTOM_SLIDES} service slides allowed.`);
      return;
    }

    tempUploadedPathRef.current = null;
    onSaveSlides(nextSlides, goLiveAfterSave ? validated.id : undefined);
    setDraft(null);
    setHasManualFitOverride(false);
    setEditingIsNew(false);
    setDraftError(null);
  }

  const draftFit = draft ? resolveCustomSlideImageFit(draft) : "cover";
  const draftBackdrop = draft
    ? resolveCustomSlideImageBackdrop(draft)
    : "ambient_blur";
  const draftBgCfg = draft
    ? CUSTOM_SLIDE_BACKGROUND_PRESETS[draft.background_preset]
    : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-2xl font-bold text-[#0b1d3a]">
            <Layers aria-hidden="true" className="size-5 text-[#9a7209]" />
            <span>Order-of-Service Slide Deck</span>
            <Badge tone="neutral">
              {slides.length} / {MAX_CUSTOM_SLIDES}
            </Badge>
          </h2>
          <p className="mt-0.5 text-xs text-[#475569]">
            Pre-build Sunday sessions, announcements, or full-bleed graphics.
            Use ← / → keys when a service slide is live.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-expanded={anthemPanelOpen}
            onClick={() => {
              setTemplateMenuOpen(false);
              setAnthemPanelOpen((prev) => !prev);
            }}
            className={`inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
              isAnthemLive || anthemPanelOpen
                ? "border-[#c59b27] bg-[#0b1d3a] text-[#f3e4b2] shadow-xs hover:bg-[#16325c]"
                : "border-[#c59b27]/65 bg-[#f3e4b2]/35 text-[#0b1d3a] hover:bg-[#f3e4b2]/65"
            }`}
          >
            <Music2
              aria-hidden="true"
              className="size-3.5 shrink-0 text-[#c59b27]"
            />
            <span>Church Anthem</span>
            {isAnthemLive ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#c59b27] px-1.5 py-0.5 text-[10px] font-extrabold text-[#0b1d3a]">
                <span className="size-1.5 rounded-full bg-[#0b1d3a]" />
                ON AIR
              </span>
            ) : null}
          </button>

          <div className="relative">
            <Button
              variant="secondary"
              size="md"
              onClick={() => setTemplateMenuOpen((prev) => !prev)}
              aria-expanded={templateMenuOpen}
              className="min-h-10 px-3 py-1.5 text-xs"
            >
              <Sparkles aria-hidden="true" className="size-3.5 text-[#9a7209]" />
              <span>Sunday Templates</span>
            </Button>

            {templateMenuOpen ? (
              <div className="absolute right-0 z-30 mt-2 w-68 rounded-xl border border-[#0b1d3a]/20 bg-white p-2 shadow-xl">
                <button
                  type="button"
                  onClick={handleAddAllSundayTemplates}
                  className="mb-1.5 flex w-full items-center justify-between rounded-lg bg-[#0b1d3a] px-3 py-2 text-start text-xs font-bold text-[#f3e4b2] hover:bg-[#16325c]"
                >
                  <span>+ Add All Order Templates</span>
                  <span>{SUNDAY_ORDER_TEMPLATES.length}</span>
                </button>
                <div className="max-h-72 space-y-1 overflow-y-auto">
                  {SUNDAY_ORDER_TEMPLATES.map((tpl, idx) => (
                    <button
                      key={tpl.label}
                      type="button"
                      onClick={() => handleAddSingleTemplate(idx)}
                      className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-start text-xs font-semibold text-[#0b1d3a] hover:bg-[#f2eee6]"
                    >
                      <span>{tpl.label}</span>
                      <Plus aria-hidden="true" className="size-3.5" />
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          <Button
            variant="primary"
            size="md"
            disabled={slides.length >= MAX_CUSTOM_SLIDES}
            onClick={openNewSlideEditor}
            className="min-h-10 px-3.5 py-1.5 text-xs"
          >
            <Plus aria-hidden="true" className="size-3.5" />
            <span>New Slide</span>
          </Button>
        </div>
      </div>

      {draftError && !draft ? (
        <div
          role="alert"
          className="rounded-xl border border-[#8b1e2d]/30 bg-[#8b1e2d]/10 px-4 py-2.5 text-xs font-semibold text-[#8b1e2d]"
        >
          {draftError}
        </div>
      ) : null}

      {anthemPanelOpen ? (
        <ChurchAnthemPanel
          isAnthemLive={isAnthemLive}
          activeAnthemIndex={activeAnthemIndex}
          onProjectSlide={onProjectAnthemSlide}
          onPrevSlide={onPrevAnthemSlide}
          onNextSlide={onNextAnthemSlide}
          onClose={() => setAnthemPanelOpen(false)}
        />
      ) : null}

      {/* Draft-Isolated Slide Editor */}
      {draft ? (
        <div className="space-y-4 rounded-2xl border-2 border-[#c59b27]/65 bg-[#faf9f6] p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2 border-b border-[#0b1d3a]/10 pb-2.5">
            <h3 className="font-display text-xl font-bold text-[#0b1d3a]">
              {editingIsNew ? "Create Service Slide" : "Edit Service Slide"}
            </h3>
            <button
              type="button"
              onClick={() => void cancelDraft()}
              aria-label="Close slide editor"
              className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg border border-[#0b1d3a]/15 bg-white text-[#0b1d3a] hover:bg-[#f2eee6]"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          </div>

          {draftError ? (
            <div
              role="alert"
              className="rounded-lg border border-[#8b1e2d]/30 bg-[#8b1e2d]/10 px-3 py-2 text-xs font-semibold text-[#8b1e2d]"
            >
              {draftError}
            </div>
          ) : null}

          {/* Chrome Style Selector */}
          <div className="space-y-1.5">
            <p className="text-xs font-bold tracking-wider text-[#0b1d3a] uppercase">
              Slide Layout Style
            </p>
            <div className="grid gap-2 sm:grid-cols-3">
              {CUSTOM_SLIDE_CHROME_OPTIONS.map((opt) => {
                const selected = draft.chrome_style === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      const nextStyle = opt.id as CustomSlideChromeStyle;
                      setDraft((prev) => {
                        if (!prev) return prev;
                        const nextFit = hasManualFitOverride
                          ? resolveCustomSlideImageFit(prev)
                          : getDefaultCustomSlideImageFit(nextStyle);
                        const nextBackdrop =
                          nextStyle === "image_only"
                            ? prev.image_backdrop ?? "ambient_blur"
                            : resolveCustomSlideImageBackdrop(prev);
                        return {
                          ...prev,
                          chrome_style: nextStyle,
                          scrim_opacity:
                            nextStyle === "image_only"
                              ? 0
                              : prev.scrim_opacity || 55,
                          image_fit: nextFit,
                          image_backdrop: nextBackdrop,
                        };
                      });
                    }}
                    className={`rounded-xl border p-2.5 text-start transition ${
                      selected
                        ? "border-[#c59b27] bg-[#0b1d3a] text-white"
                        : "border-[#0b1d3a]/15 bg-white text-[#0b1d3a] hover:bg-[#f2eee6]"
                    }`}
                  >
                    <p className="text-xs font-bold">{opt.label}</p>
                    <p
                      className={`mt-0.5 text-[11px] ${
                        selected ? "text-[#f3e4b2]" : "text-[#475569]"
                      }`}
                    >
                      {opt.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {draft.chrome_style !== "image_only" ? (
            <>
              {/* Kicker Label + Quick Preset Chips */}
              <div className="space-y-1.5">
                <label
                  htmlFor="slide-kicker"
                  className="block text-xs font-semibold text-[#0b1d3a]"
                >
                  Top Pill / Kicker (Optional — leave blank to hide)
                </label>
                <div className="flex flex-wrap gap-1.5 pb-1">
                  {CUSTOM_SLIDE_KICKER_PRESETS.map((preset) => {
                    const active = (draft.kicker ?? "") === preset.value;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() =>
                          setDraft((prev) =>
                            prev
                              ? { ...prev, kicker: preset.value || null }
                              : prev
                          )
                        }
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                          active
                            ? "border-[#0b1d3a] bg-[#0b1d3a] text-[#f3e4b2]"
                            : "border-[#0b1d3a]/20 bg-white text-[#0b1d3a] hover:bg-[#f2eee6]"
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
                <input
                  id="slide-kicker"
                  type="text"
                  maxLength={80}
                  value={draft.kicker ?? ""}
                  onChange={(e) =>
                    setDraft((prev) =>
                      prev ? { ...prev, kicker: e.target.value || null } : prev
                    )
                  }
                  placeholder="Optional kicker label..."
                  className="min-h-10 w-full rounded-lg border border-[#475569] bg-white px-3 py-1.5 text-sm text-[#0b1d3a]"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label
                    htmlFor="slide-heading"
                    className="block text-xs font-semibold text-[#0b1d3a]"
                  >
                    Headline (Optional)
                  </label>
                  <input
                    id="slide-heading"
                    type="text"
                    maxLength={140}
                    value={draft.heading ?? ""}
                    onChange={(e) =>
                      setDraft((prev) =>
                        prev
                          ? { ...prev, heading: e.target.value || null }
                          : prev
                      )
                    }
                    placeholder="e.g. PRAISE & WORSHIP"
                    className="min-h-10 w-full rounded-lg border border-[#475569] bg-white px-3 py-1.5 text-sm text-[#0b1d3a]"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="slide-footer-badge"
                    className="block text-xs font-semibold text-[#0b1d3a]"
                  >
                    Sub-Badge / Time / Scripture (Optional)
                  </label>
                  <input
                    id="slide-footer-badge"
                    type="text"
                    maxLength={80}
                    value={draft.footer_badge ?? ""}
                    onChange={(e) =>
                      setDraft((prev) =>
                        prev
                          ? { ...prev, footer_badge: e.target.value || null }
                          : prev
                      )
                    }
                    placeholder="e.g. Psalm 136:1 or 7:30 AM – 7:50 AM"
                    className="min-h-10 w-full rounded-lg border border-[#475569] bg-white px-3 py-1.5 text-sm text-[#0b1d3a]"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="slide-body"
                  className="block text-xs font-semibold text-[#0b1d3a]"
                >
                  Body / Scripture Lines (Optional)
                </label>
                <textarea
                  id="slide-body"
                  rows={3}
                  maxLength={800}
                  value={draft.body ?? ""}
                  onChange={(e) =>
                    setDraft((prev) =>
                      prev ? { ...prev, body: e.target.value || null } : prev
                    )
                  }
                  placeholder="Optional supporting lines..."
                  className="w-full rounded-lg border border-[#475569] bg-white px-3 py-2 text-sm text-[#0b1d3a]"
                />
              </div>
            </>
          ) : null}

          {/* Background Palette + Optional Uploaded Graphic */}
          <div className="grid gap-4 rounded-xl border border-[#0b1d3a]/12 bg-white p-3.5 sm:grid-cols-2">
            <div className="space-y-2">
              <p className="text-xs font-bold text-[#0b1d3a]">
                Background Color Preset
              </p>
              <div className="flex flex-wrap gap-2">
                {(
                  Object.keys(
                    CUSTOM_SLIDE_BACKGROUND_PRESETS
                  ) as CustomSlideBackgroundPreset[]
                ).map((presetKey) => {
                  const cfg = CUSTOM_SLIDE_BACKGROUND_PRESETS[presetKey];
                  const selected = draft.background_preset === presetKey;
                  return (
                    <button
                      key={presetKey}
                      type="button"
                      onClick={() =>
                        setDraft((prev) =>
                          prev
                            ? { ...prev, background_preset: presetKey }
                            : prev
                        )
                      }
                      aria-label={cfg.label}
                      title={cfg.label}
                      className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${
                        selected
                          ? "border-[#c59b27] ring-2 ring-[#c59b27]"
                          : "border-[#0b1d3a]/15 hover:bg-[#f2eee6]"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`size-4 rounded ${cfg.swatchClass}`}
                      />
                      <span>{cfg.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="slide-bg-upload"
                  className="text-xs font-bold text-[#0b1d3a]"
                >
                  Custom Graphic / Photo (≤ 5 MB)
                </label>
                {draft.background_image_url ? (
                  <button
                    type="button"
                    onClick={() => void handleRemoveDraftImage()}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#8b1e2d] hover:underline"
                  >
                    <Trash2 aria-hidden="true" className="size-3.5" />
                    <span>Remove Image</span>
                  </button>
                ) : null}
              </div>

              <label
                htmlFor="slide-bg-upload"
                className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#0b1d3a]/25 bg-[#faf9f6] px-3 py-1.5 text-xs font-semibold text-[#0b1d3a] hover:bg-[#f2eee6]"
              >
                <ImagePlus aria-hidden="true" className="size-3.5" />
                <span>
                  {uploadingImage
                    ? `Uploading ${uploadProgress ?? 0}%...`
                    : draft.background_image_url
                      ? "Replace Background Image"
                      : "Upload JPG / PNG / WebP"}
                </span>
                <input
                  id="slide-bg-upload"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={uploadingImage}
                  onChange={(e) => void handleImageUpload(e)}
                  className="sr-only"
                />
              </label>

              {draft.background_image_url ? (
                <div className="space-y-3 pt-1">
                  <div
                    className={`relative aspect-video w-36 overflow-hidden rounded-lg border border-[#0b1d3a]/15 [container-type:size] ${
                      draftFit === "contain"
                        ? draftBackdrop === "black"
                          ? "bg-black"
                          : draftBackdrop === "preset" && draftBgCfg
                            ? draftBgCfg.swatchClass
                            : "bg-[#081428]"
                        : ""
                    }`}
                  >
                    {draftFit === "contain" ? (
                      <>
                        {draftBackdrop === "ambient_blur" ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={draft.background_image_url}
                            alt=""
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 z-0 size-full scale-110 object-cover blur-[2.2cqw] brightness-[0.38] transform-gpu"
                          />
                        ) : null}
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={draft.background_image_url}
                          alt="Slide background preview"
                          className="relative z-10 size-full object-contain p-[2.5cqh]"
                        />
                      </>
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={draft.background_image_url}
                        alt="Slide background preview"
                        className="size-full object-cover"
                      />
                    )}
                  </div>

                  {draft.chrome_style !== "image_only" ? (
                    <div className="space-y-1">
                      <label
                        htmlFor="slide-scrim"
                        className="flex items-center justify-between text-[11px] font-semibold text-[#475569]"
                      >
                        <span>Dark Readability Scrim</span>
                        <span>{draft.scrim_opacity}%</span>
                      </label>
                      <input
                        id="slide-scrim"
                        type="range"
                        min={0}
                        max={85}
                        step={5}
                        value={draft.scrim_opacity}
                        onChange={(e) =>
                          setDraft((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  scrim_opacity: Number(e.target.value),
                                }
                              : prev
                          )
                        }
                        className="w-full accent-[#0b1d3a]"
                      />
                    </div>
                  ) : null}
                </div>
              ) : null}

              {draft.background_image_url || draft.chrome_style === "image_only" ? (
                <div className="space-y-2.5 border-t border-[#0b1d3a]/10 pt-2.5">
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-bold tracking-wider text-[#0b1d3a] uppercase">
                      Image Fit
                    </p>
                    <div
                      role="group"
                      aria-label="Slide image fit"
                      className="grid gap-1.5 sm:grid-cols-2"
                    >
                      {CUSTOM_SLIDE_IMAGE_FIT_OPTIONS.map((opt) => {
                        const selected = draftFit === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => {
                              setHasManualFitOverride(true);
                              setDraft((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      image_fit: opt.id as CustomSlideImageFit,
                                      image_backdrop:
                                        resolveCustomSlideImageBackdrop(prev),
                                    }
                                  : prev
                              );
                            }}
                            className={`min-h-10 rounded-lg border px-2.5 py-1.5 text-start transition ${
                              selected
                                ? "border-[#c59b27] bg-[#0b1d3a] text-white"
                                : "border-[#0b1d3a]/15 bg-[#faf9f6] text-[#0b1d3a] hover:bg-[#f2eee6]"
                            }`}
                          >
                            <p className="text-xs font-bold">{opt.label}</p>
                            <p
                              className={`text-[10px] leading-tight ${
                                selected ? "text-[#f3e4b2]" : "text-[#475569]"
                              }`}
                            >
                              {opt.description}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {draftFit === "contain" ? (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-bold tracking-wider text-[#0b1d3a] uppercase">
                        Side Margin Backdrop
                      </p>
                      <div
                        role="group"
                        aria-label="Side margin backdrop"
                        className="flex flex-wrap gap-1.5"
                      >
                        {CUSTOM_SLIDE_IMAGE_BACKDROP_OPTIONS.map((opt) => {
                          const selected = draftBackdrop === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              aria-pressed={selected}
                              onClick={() =>
                                setDraft((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        image_backdrop:
                                          opt.id as CustomSlideImageBackdrop,
                                      }
                                    : prev
                                )
                              }
                              className={`min-h-10 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                                selected
                                  ? "border-[#c59b27] bg-[#0b1d3a] text-[#f3e4b2]"
                                  : "border-[#0b1d3a]/15 bg-[#faf9f6] text-[#0b1d3a] hover:bg-[#f2eee6]"
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <Button
              variant="secondary"
              size="md"
              disabled={uploadingImage}
              onClick={() => void cancelDraft()}
              className="min-h-10 px-3.5 py-1.5 text-xs"
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="md"
              disabled={uploadingImage}
              onClick={() => handleCommitDraft(false)}
              className="min-h-10 px-4 py-1.5 text-xs"
            >
              <Save aria-hidden="true" className="size-3.5" />
              <span>Save Slide</span>
            </Button>
            <Button
              variant="gold"
              size="md"
              disabled={uploadingImage}
              onClick={() => handleCommitDraft(true)}
              className="min-h-10 px-4 py-1.5 text-xs"
            >
              <Play aria-hidden="true" className="size-3.5 fill-current" />
              <span>Save &amp; Go Live</span>
            </Button>
          </div>
        </div>
      ) : null}

      {/* Saved Deck List */}
      {slides.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#0b1d3a]/25 bg-[#faf9f6] p-8 text-center">
          <p className="text-sm font-semibold text-[#0b1d3a]">
            No Order-of-Service slides saved yet
          </p>
          <p className="mt-1 text-xs text-[#475569]">
            Click <strong>Sunday Templates</strong> to pre-load Praise &amp;
            Worship, Bible Reading, Tithe &amp; Offering, and Announcements, or
            create a custom slide.
          </p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {slides.map((slide, idx) => {
            const isLive = isCustomSlideLive && activeSlideId === slide.id;
            const bgCfg =
              CUSTOM_SLIDE_BACKGROUND_PRESETS[slide.background_preset];
            const thumbFit = resolveCustomSlideImageFit(slide);
            const thumbBackdrop = resolveCustomSlideImageBackdrop(slide);
            const thumbBackdropClass =
              slide.background_image_url && thumbFit === "contain"
                ? thumbBackdrop === "black"
                  ? "bg-black"
                  : thumbBackdrop === "preset"
                    ? bgCfg.swatchClass
                    : "bg-[#081428]"
                : "";
            return (
              <li
                key={slide.id}
                data-testid="service-slide-card"
                className={`flex flex-col gap-2.5 rounded-xl border p-3 transition ${
                  isLive
                    ? "border-[#c59b27] bg-[#0b1d3a] text-white ring-2 ring-[#c59b27]"
                    : "border-[#0b1d3a]/15 bg-white text-[#0b1d3a]"
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    data-testid="service-slide-thumb"
                    className={`relative h-10 w-16 shrink-0 overflow-hidden rounded-lg border border-white/20 ${thumbBackdropClass}`}
                  >
                    {slide.background_image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={slide.background_image_url}
                        alt=""
                        className={`size-full ${
                          thumbFit === "contain" ? "object-contain" : "object-cover"
                        }`}
                      />
                    ) : (
                      <div className={`size-full ${bgCfg.swatchClass}`} />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {isLive ? <Badge tone="gold">ON AIR</Badge> : null}
                      {slide.kicker ? (
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                            isLive
                              ? "bg-[#c59b27]/25 text-[#f3e4b2]"
                              : "bg-[#f2eee6] text-[#16325c]"
                          }`}
                        >
                          {slide.kicker}
                        </span>
                      ) : null}
                      <span
                        className={`text-[10px] font-semibold uppercase ${
                          isLive ? "text-white/75" : "text-[#64748b]"
                        }`}
                      >
                        {slide.chrome_style.replace("_", " ")}
                      </span>
                    </div>

                    <p className="truncate font-display text-lg font-bold">
                      {getSlideDisplayTitle(slide)}
                    </p>
                    {slide.footer_badge ? (
                      <p
                        className={`truncate text-xs ${
                          isLive ? "text-[#f3e4b2]" : "text-[#475569]"
                        }`}
                      >
                        {slide.footer_badge}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div
                  data-testid="service-slide-actions"
                  className="flex flex-wrap items-center justify-between gap-2 border-t border-current/12 pt-2"
                >
                  <button
                    type="button"
                    onClick={() => onProjectSlide(slide.id)}
                    className={`inline-flex min-h-9 items-center gap-1 rounded-lg px-3 py-1 text-xs font-bold transition ${
                      isLive
                        ? "bg-[#c59b27] text-[#0b1d3a]"
                        : "bg-[#0b1d3a] text-[#f3e4b2] hover:bg-[#16325c]"
                    }`}
                  >
                    <Play aria-hidden="true" className="size-3 fill-current" />
                    <span>{isLive ? "Live" : "Go Live"}</span>
                  </button>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditSlide(slide)}
                      aria-label={`Edit ${getSlideDisplayTitle(slide)}`}
                      className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg border border-current/20 hover:bg-black/10"
                    >
                      <Pencil aria-hidden="true" className="size-3.5" />
                    </button>

                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMoveSlide(idx, -1)}
                      aria-label={`Move ${getSlideDisplayTitle(slide)} up`}
                      className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg border border-current/20 disabled:opacity-30"
                    >
                      <ArrowUp aria-hidden="true" className="size-3.5" />
                    </button>

                    <button
                      type="button"
                      disabled={idx === slides.length - 1}
                      onClick={() => handleMoveSlide(idx, 1)}
                      aria-label={`Move ${getSlideDisplayTitle(slide)} down`}
                      className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg border border-current/20 disabled:opacity-30"
                    >
                      <ArrowDown aria-hidden="true" className="size-3.5" />
                    </button>

                    <button
                      type="button"
                      disabled={slides.length >= MAX_CUSTOM_SLIDES}
                      onClick={() => handleDuplicateSlide(slide)}
                      aria-label={`Duplicate ${getSlideDisplayTitle(slide)}`}
                      className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg border border-current/20 disabled:opacity-30"
                    >
                      <Copy aria-hidden="true" className="size-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteSlide(slide.id)}
                      aria-label={`Delete ${getSlideDisplayTitle(slide)}`}
                      className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg border border-current/20 hover:bg-[#8b1e2d] hover:text-white"
                    >
                      <Trash2 aria-hidden="true" className="size-3.5" />
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
