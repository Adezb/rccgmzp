"use client";

import Image from "next/image";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { QrOverlayCard } from "@/components/projection/QrOverlayCard";
import { normalizeYorubaDisplay } from "@/lib/hymns/text";
import {
  computeBaseSlideRem,
  getFontScaleMultiplier,
  resolveHymnLanguageContent,
} from "@/lib/projection/channel";
import {
  CHURCH_ANTHEM_SLIDE_COUNT,
  flattenChurchAnthemLines,
  getChurchAnthemSlide,
} from "@/lib/projection/church-anthem";
import {
  CUSTOM_SLIDE_BACKGROUND_PRESETS,
  resolveCustomSlideImageBackdrop,
  resolveCustomSlideImageFit,
} from "@/lib/projection/slides";
import type {
  CustomSlide,
  HymnPublicRecord,
  LiveProjectionSnapshot,
} from "@/types/database";

interface ProjectionStageProps {
  state: LiveProjectionSnapshot;
  activeHymn: HymnPublicRecord | null;
  preview?: boolean;
  siteUrl?: string;
}

function getCustomSlideLines(slide: CustomSlide): string[] {
  if (!slide.body) return [];
  return slide.body
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

export function ProjectionStage({
  state,
  activeHymn,
  preview = false,
  siteUrl,
}: ProjectionStageProps) {
  const lyricsViewportRef = useRef<HTMLDivElement | null>(null);
  const lyricsContentRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lastVideoKeyRef = useRef<string | null>(null);
  const lastCommandSeqRef = useRef<number | null>(null);
  const fitStepsRef = useRef(0);

  const [fitScale, setFitScale] = useState(1);
  const [endedVideoKey, setEndedVideoKey] = useState<string | null>(null);

  const activeCustomSlide = useMemo(() => {
    if (state.slide_type !== "custom") return null;
    const slides = state.custom_slides ?? [];
    if (slides.length === 0) return null;
    if (state.active_custom_slide_id) {
      const matched = slides.find(
        (slide) => slide.id === state.active_custom_slide_id
      );
      if (matched) return matched;
    }
    return slides[0] ?? null;
  }, [state.active_custom_slide_id, state.custom_slides, state.slide_type]);

  const activeVideo =
    state.slide_type === "video" ? state.video_announcement : null;
  const activeVideoKey = activeVideo
    ? `${activeVideo.url}:${activeVideo.command_seq}`
    : null;
  const isVideoEnded = Boolean(
    activeVideoKey && endedVideoKey === activeVideoKey
  );

  const slideContent = useMemo(() => {
    if (state.slide_type === "custom" && activeCustomSlide) {
      const lines = getCustomSlideLines(activeCustomSlide);
      return {
        kind: "custom" as const,
        kicker: activeCustomSlide.kicker,
        title: activeCustomSlide.heading,
        footerBadge: activeCustomSlide.footer_badge,
        lines,
        chromeStyle: activeCustomSlide.chrome_style,
        backgroundPreset: activeCustomSlide.background_preset,
        backgroundImageUrl: activeCustomSlide.background_image_url,
        scrimOpacity: activeCustomSlide.scrim_opacity,
        imageFit: resolveCustomSlideImageFit(activeCustomSlide),
        imageBackdrop: resolveCustomSlideImageBackdrop(activeCustomSlide),
      };
    }

    if (state.slide_type === "notice" && state.custom_notice) {
      const noticeLines = state.custom_notice.body
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
      return {
        kind: "notice" as const,
        kicker: null,
        title: state.custom_notice.heading,
        footerBadge: state.custom_notice.reference ?? null,
        lines: noticeLines.length > 0 ? noticeLines : [state.custom_notice.body],
      };
    }

    if (state.slide_type === "anthem") {
      const anthemSlide = getChurchAnthemSlide(state.stanza_index);
      return {
        kind: "anthem" as const,
        slide: anthemSlide,
        lines: flattenChurchAnthemLines(anthemSlide),
      };
    }

    if (
      state.slide_type === "custom" ||
      state.slide_type === "video" ||
      !activeHymn
    ) {
      return null;
    }

    const resolved = resolveHymnLanguageContent(activeHymn, state.language);
    const formatText = (text: string) =>
      resolved.effectiveLanguage === "yo"
        ? normalizeYorubaDisplay(text)
        : text;

    const safeIndex = Math.min(
      Math.max(0, state.stanza_index),
      Math.max(0, resolved.stanzas.length - 1)
    );

    if (state.slide_type === "chorus" && resolved.chorus?.length) {
      return {
        kind: "hymn" as const,
        badge: "CHORUS",
        headerLabel: `HYMN #${activeHymn.hymn_number}`,
        title: formatText(resolved.title),
        subtitle: null,
        lines: resolved.chorus.map(formatText),
        isTitleSlide: false,
        languageLabel:
          resolved.effectiveLanguage === "yo" ? ("YO" as const) : ("EN" as const),
      };
    }

    if (state.slide_type === "stanza" && resolved.stanzas[safeIndex]) {
      const stanza = resolved.stanzas[safeIndex];
      return {
        kind: "hymn" as const,
        badge: `VERSE ${stanza.number}`,
        headerLabel: `HYMN #${activeHymn.hymn_number}`,
        title: formatText(resolved.title),
        subtitle: null,
        lines: stanza.lines.map(formatText),
        isTitleSlide: false,
        languageLabel:
          resolved.effectiveLanguage === "yo" ? ("YO" as const) : ("EN" as const),
      };
    }

    return {
      kind: "hymn" as const,
      badge: "HYMN",
      headerLabel: `HYMN #${activeHymn.hymn_number}`,
      title: formatText(resolved.title),
      subtitle: activeHymn.tune
        ? `Tune: ${activeHymn.tune}`
        : activeHymn.author ?? null,
      lines: [formatText(resolved.title)],
      isTitleSlide: true,
      languageLabel:
        resolved.effectiveLanguage === "yo" ? ("YO" as const) : ("EN" as const),
    };
  }, [
    activeCustomSlide,
    activeHymn,
    state.custom_notice,
    state.language,
    state.slide_type,
    state.stanza_index,
  ]);

  const scaleMult = getFontScaleMultiplier(state.font_scale);

  const baseRem = useMemo(() => {
    const lines =
      slideContent && slideContent.lines.length > 0
        ? slideContent.lines
        : slideContent && "title" in slideContent && slideContent.title
          ? [slideContent.title]
          : ["RCCG Mount Zion Parish"];
    return computeBaseSlideRem(lines, state.font_scale, state.mode);
  }, [slideContent, state.font_scale, state.mode]);

  useLayoutEffect(() => {
    fitStepsRef.current = 0;
    setFitScale(1);
  }, [
    state.mode,
    state.slide_type,
    state.stanza_index,
    state.language,
    state.font_scale,
    state.active_hymn_number,
    activeHymn?.updated_at,
    state.active_custom_slide_id,
    activeCustomSlide?.kicker,
    activeCustomSlide?.heading,
    activeCustomSlide?.body,
    activeCustomSlide?.footer_badge,
    activeCustomSlide?.chrome_style,
    state.custom_notice?.body,
    state.custom_notice?.heading,
  ]);

  useEffect(() => {
    const viewport = lyricsViewportRef.current;
    const content = lyricsContentRef.current;
    if (!viewport || !content) return;

    const adjustScale = () => {
      if (fitStepsRef.current >= 10) return;
      const availH = viewport.clientHeight;
      const availW = viewport.clientWidth;
      const needH = content.scrollHeight;
      const needW = content.scrollWidth;
      const overflowH = availH > 0 && needH > availH + 2;
      const overflowW = availW > 0 && needW > availW + 2;

      if (overflowH || overflowW) {
        const ratioH = overflowH ? availH / needH : 1;
        const ratioW = overflowW ? availW / needW : 1;
        const factor = Math.max(Math.min(ratioH, ratioW, 0.92), 0.78);
        fitStepsRef.current += 1;
        setFitScale((prev) =>
          prev > 0.42
            ? Math.max(0.42, Number((prev * factor).toFixed(3)))
            : prev
        );
      }
    };

    adjustScale();
    const observer = new ResizeObserver(adjustScale);
    observer.observe(viewport);
    observer.observe(content);
    return () => observer.disconnect();
  }, [fitScale, slideContent, state.font_scale, state.mode]);

  // Video remote playback & strict preview mute enforcement
  useEffect(() => {
    const el = videoRef.current;
    if (
      !el ||
      state.mode !== "fullscreen" ||
      state.slide_type !== "video" ||
      !activeVideo ||
      isVideoEnded
    ) {
      if (state.slide_type !== "video") {
        lastVideoKeyRef.current = null;
        lastCommandSeqRef.current = null;
      }
      return;
    }

    // Strict echo safety: presenter Live Preview Mirror MUST always stay muted
    if (preview) {
      el.muted = true;
      el.volume = 0;
    } else {
      el.muted = activeVideo.muted;
      if (!activeVideo.muted) {
        el.volume = 1;
      }
    }

    const urlChanged = lastVideoKeyRef.current !== activeVideo.url;
    const seqChanged = lastCommandSeqRef.current !== activeVideo.command_seq;

    if (!urlChanged && !seqChanged) {
      return;
    }

    lastVideoKeyRef.current = activeVideo.url;
    lastCommandSeqRef.current = activeVideo.command_seq;

    if (
      activeVideo.seek_time === 0 ||
      Math.abs(el.currentTime - activeVideo.seek_time) > 0.75
    ) {
      try {
        el.currentTime = activeVideo.seek_time;
      } catch {
        // Ignore seek timing errors before metadata loads.
      }
    }

    if (activeVideo.playback_status === "playing") {
      const playPromise = el.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch((err: unknown) => {
          if (
            err &&
            typeof err === "object" &&
            "name" in err &&
            err.name === "NotAllowedError"
          ) {
            el.muted = true;
            void el.play().catch(() => undefined);
          }
        });
      }
    } else {
      el.pause();
    }
  }, [activeVideo, isVideoEnded, preview, state.mode, state.slide_type]);

  const stageSizeClass = preview
    ? "relative w-full aspect-video overflow-hidden select-none [container-type:size]"
    : "relative h-dvh w-dvw overflow-hidden select-none [container-type:size]";

  // 1. Blackout Mode
  if (state.mode === "blank") {
    return (
      <div
        data-testid="projection-stage"
        data-projection-mode="blank"
        data-projection-slide-type={state.slide_type}
        data-font-scale={state.font_scale}
        className={`${stageSizeClass} bg-black`}
      />
    );
  }

  // 2. Full-Screen Video Announcement Mode (transitions to Logo Standby onEnded)
  if (
    state.mode === "fullscreen" &&
    state.slide_type === "video" &&
    activeVideo &&
    !isVideoEnded
  ) {
    return (
      <div
        data-testid="projection-stage"
        data-projection-mode="fullscreen"
        data-projection-slide-type="video"
        data-font-scale={state.font_scale}
        className={`${stageSizeClass} flex items-center justify-center bg-black`}
      >
        <video
          ref={videoRef}
          src={activeVideo.url}
          playsInline
          preload="auto"
          muted={preview ? true : activeVideo.muted}
          onEnded={() => setEndedVideoKey(activeVideoKey)}
          className="h-full w-full bg-black object-contain"
        />

        <QrOverlayCard
          qrOverlay={state.qr_overlay}
          mode={state.mode}
          activeHymnNumber={state.active_hymn_number}
          slideType={state.slide_type}
          siteUrl={siteUrl}
          preview={preview}
        />
      </div>
    );
  }

  // 3. Logo Standby Mode (also triggered when video finishes or no active content)
  const shouldShowLogoStandby =
    state.mode === "logo" ||
    isVideoEnded ||
    (!slideContent && state.mode === "fullscreen");

  if (shouldShowLogoStandby) {
    return (
      <div
        data-testid="projection-stage"
        data-projection-mode="logo"
        data-projection-slide-type={state.slide_type}
        data-font-scale={state.font_scale}
        data-video-ended={isVideoEnded ? "true" : undefined}
        className={`${stageSizeClass} flex flex-col items-center justify-center bg-[radial-gradient(ellipse_at_top,#122b54_0%,#0b1d3a_45%,#081428_100%)] px-[5cqw] py-[5cqh] text-center text-white`}
      >
        <div className="flex flex-col items-center gap-[2.4cqh]">
          <div className="inline-flex size-[15cqh] items-center justify-center rounded-full bg-white p-[1.1cqh] shadow-2xl ring-[0.35cqw] ring-[#c59b27]/70">
            <Image
              src="/images/rccg-site-icon.png"
              alt="RCCG Logo"
              width={300}
              height={300}
              priority={!preview}
              unoptimized
              className="size-full rounded-full object-contain"
            />
          </div>

          <Image
            src="/images/mount-zion-mark.svg"
            alt=""
            aria-hidden="true"
            width={123}
            height={64}
            unoptimized
            className="h-[6.5cqh] w-auto"
          />

          <h1 className="font-display text-[4.6cqw] font-bold tracking-tight text-white">
            RCCG Mount Zion Parish
          </h1>

          <p className="text-[1.65cqw] font-bold tracking-[0.22em] text-[#f3e4b2] uppercase">
            AREA 15 · ZONE 3 · LP 44 · GBAGADA, LAGOS
          </p>

          <p className="mt-[1.2cqh] rounded-full border border-[#c59b27]/50 bg-[#16325c]/80 px-[2cqw] py-[0.7cqh] text-[1.45cqw] font-semibold text-[#f3e4b2]">
            Obadiah 1:17
          </p>
        </div>

        <QrOverlayCard
          qrOverlay={state.qr_overlay}
          mode={state.mode}
          activeHymnNumber={state.active_hymn_number}
          slideType={state.slide_type}
          siteUrl={siteUrl}
          preview={preview}
        />
      </div>
    );
  }

  // 4. Transparent Lower-Third Mode
  if (state.mode === "lower_third") {
    const isTransparentLive = !preview;

    let lowerThirdHeaderLeft: string[] = [];
    let lowerThirdBadge: string | null = null;
    let lowerThirdLines: string[] = [];

    if (slideContent?.kind === "hymn") {
      lowerThirdHeaderLeft = [slideContent.headerLabel, slideContent.title];
      lowerThirdBadge = slideContent.badge;
      lowerThirdLines = slideContent.lines;
    } else if (slideContent?.kind === "anthem") {
      lowerThirdHeaderLeft = ["CHURCH ANTHEM", "FAMILY SONG"];
      lowerThirdBadge = `${slideContent.slide.badge} · ${slideContent.slide.slideNumber}/${CHURCH_ANTHEM_SLIDE_COUNT}`;
      lowerThirdLines = slideContent.lines;
    } else if (slideContent?.kind === "custom") {
      lowerThirdHeaderLeft = [slideContent.kicker, slideContent.title].filter(
        (v): v is string => Boolean(v)
      );
      lowerThirdBadge = slideContent.footerBadge;
      lowerThirdLines =
        slideContent.lines.length > 0
          ? slideContent.lines
          : slideContent.title
            ? [slideContent.title]
            : [];
    } else if (slideContent?.kind === "notice") {
      lowerThirdHeaderLeft = [slideContent.title].filter(Boolean);
      lowerThirdBadge = slideContent.footerBadge;
      lowerThirdLines = slideContent.lines;
    }

    return (
      <div
        data-testid="projection-stage"
        data-projection-mode="lower_third"
        data-projection-slide-type={state.slide_type}
        data-font-scale={state.font_scale}
        data-projection-transparent={isTransparentLive ? "true" : undefined}
        className={`${stageSizeClass} bg-transparent text-white`}
      >
        {slideContent &&
        (slideContent.kind !== "custom" ||
          slideContent.chromeStyle !== "image_only") &&
        lowerThirdLines.length > 0 ? (
          <div className="absolute inset-x-[3.5cqw] bottom-[3.5cqh] flex max-h-[27cqh] flex-col justify-center rounded-[1cqw] border-t-[0.38cqw] border-[#c59b27] bg-[#081428]/92 px-[2.6cqw] py-[1.4cqh] shadow-[0_12px_40px_rgba(0,0,0,0.65)] backdrop-blur-sm">
            {lowerThirdHeaderLeft.length > 0 || lowerThirdBadge ? (
              <div className="mb-[0.65cqh] flex items-center justify-between gap-4 text-[1.25cqw] font-bold tracking-[0.14em] uppercase">
                <div className="flex min-w-0 items-center gap-[1cqw] text-[#f3e4b2]">
                  {lowerThirdHeaderLeft.map((segment, index) => (
                    <span
                      key={`${segment}-${index}`}
                      className={`truncate ${index > 0 ? "text-white/90" : ""}`}
                    >
                      {index > 0 ? `· ${segment}` : segment}
                    </span>
                  ))}
                </div>
                {lowerThirdBadge ? (
                  <span className="shrink-0 rounded-full bg-[#c59b27] px-[1.1cqw] py-[0.25cqh] text-[1.05cqw] font-extrabold text-[#0b1d3a]">
                    {lowerThirdBadge}
                  </span>
                ) : null}
              </div>
            ) : null}

            <div
              ref={lyricsViewportRef}
              className="flex min-h-0 flex-1 items-center justify-center overflow-hidden"
            >
              <div
                ref={lyricsContentRef}
                style={{
                  fontSize: `calc(min(${(baseRem * 0.94).toFixed(2)}cqw, 5.2cqw) * ${fitScale})`,
                }}
                className="w-full space-y-[0.26em] text-center leading-[1.22] font-extrabold text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.65)]"
              >
                {slideContent.kind === "anthem" &&
                slideContent.slide.kind === "chant_response" ? (
                  slideContent.slide.segments.map((segment, segIdx) =>
                    segment.lines.map((line, lineIdx) => {
                      const isChant = segment.role === "chant";
                      return (
                        <p
                          key={`${segIdx}-${lineIdx}`}
                          className={`text-balance ${
                            isChant ? "text-[#f3e4b2]" : "text-white"
                          }`}
                        >
                          {lineIdx === 0 && segment.label ? (
                            <span
                              className={`mr-[0.35em] font-black tracking-wide uppercase ${
                                isChant ? "text-[#c59b27]" : "text-white/90"
                              }`}
                            >
                              {segment.label}:
                            </span>
                          ) : null}
                          <span>{line}</span>
                        </p>
                      );
                    })
                  )
                ) : (
                  lowerThirdLines.map((line, idx) => (
                    <p key={idx} className="text-balance">
                      {line}
                    </p>
                  ))
                )}
              </div>
            </div>
          </div>
        ) : null}

        <QrOverlayCard
          qrOverlay={state.qr_overlay}
          mode={state.mode}
          activeHymnNumber={state.active_hymn_number}
          slideType={state.slide_type}
          siteUrl={siteUrl}
          preview={preview}
        />
      </div>
    );
  }

  // 5. Full-Screen Order-of-Service Custom Slide Mode
  if (slideContent?.kind === "custom") {
    const bgConfig =
      CUSTOM_SLIDE_BACKGROUND_PRESETS[slideContent.backgroundPreset] ??
      CUSTOM_SLIDE_BACKGROUND_PRESETS.navy_classic;
    const scrimAlpha = Math.min(85, Math.max(0, slideContent.scrimOpacity)) / 100;
    const hasImage = Boolean(slideContent.backgroundImageUrl);
    const isContainedImage = hasImage && slideContent.imageFit === "contain";
    const stageBackground = isContainedImage
      ? slideContent.imageBackdrop === "black"
        ? "#000000"
        : slideContent.imageBackdrop === "ambient_blur"
          ? "#081428"
          : bgConfig.stageStyle
      : bgConfig.stageStyle;

    return (
      <div
        data-testid="projection-stage"
        data-projection-mode="fullscreen"
        data-projection-slide-type="custom"
        data-font-scale={state.font_scale}
        data-projection-chrome={slideContent.chromeStyle}
        data-projection-image-fit={hasImage ? slideContent.imageFit : undefined}
        data-projection-image-backdrop={
          hasImage ? slideContent.imageBackdrop : undefined
        }
        style={{ background: stageBackground }}
        className={`${stageSizeClass} flex flex-col justify-between text-white ${
          slideContent.chromeStyle === "image_only"
            ? ""
            : "px-[3.5cqw] py-[3.5cqh]"
        }`}
      >
        {slideContent.backgroundImageUrl && isContainedImage ? (
          <>
            {slideContent.imageBackdrop === "ambient_blur" ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                data-testid="projection-slide-backdrop"
                src={slideContent.backgroundImageUrl}
                alt=""
                aria-hidden="true"
                decoding="async"
                className="pointer-events-none absolute inset-0 z-0 size-full scale-110 object-cover blur-[2.2cqw] brightness-[0.38] transform-gpu"
              />
            ) : null}
            <div className="pointer-events-none absolute inset-0 z-[1] flex items-center justify-center p-[2.5cqh]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                data-testid="projection-slide-image"
                src={slideContent.backgroundImageUrl}
                alt=""
                aria-hidden="true"
                className="relative h-full w-full object-contain drop-shadow-[0_12px_36px_rgba(0,0,0,0.65)]"
              />
            </div>
          </>
        ) : slideContent.backgroundImageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            data-testid="projection-slide-image"
            src={slideContent.backgroundImageUrl}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 z-0 size-full object-cover"
          />
        ) : null}

        {slideContent.backgroundImageUrl && scrimAlpha > 0 ? (
          <div
            aria-hidden="true"
            style={{ backgroundColor: `rgba(8, 20, 40, ${scrimAlpha})` }}
            className="pointer-events-none absolute inset-0 z-[2]"
          />
        ) : null}

        {slideContent.chromeStyle === "image_only" ? null : slideContent.chromeStyle ===
          "branded_header" ? (
          <>
            <header className="relative z-10 flex h-[8.5cqh] shrink-0 items-center justify-between gap-[2cqw] border-b border-[#c59b27]/35 pb-[1.2cqh]">
              <div className="flex min-w-0 items-center gap-[1.4cqw]">
                <div className="inline-flex size-[5.8cqh] shrink-0 items-center justify-center rounded-full bg-white p-[0.4cqh] shadow-md">
                  <Image
                    src="/images/rccg-site-icon.png"
                    alt="RCCG Logo"
                    width={300}
                    height={300}
                    priority={!preview}
                    unoptimized
                    className="size-full rounded-full object-contain"
                  />
                </div>
                <div className="min-w-0">
                  {slideContent.kicker ? (
                    <span className="inline-block rounded-full bg-[#c59b27] px-[1.1cqw] py-[0.25cqh] text-[1.18cqw] font-extrabold tracking-wider text-[#0b1d3a] uppercase">
                      {slideContent.kicker}
                    </span>
                  ) : null}
                  <p className="truncate font-display text-[2.1cqw] font-bold text-[#f3e4b2]">
                    RCCG Mount Zion Parish
                  </p>
                </div>
              </div>

              {slideContent.footerBadge ? (
                <div className="shrink-0">
                  <span className="inline-flex items-center rounded-[0.8cqw] border border-[#c59b27]/70 bg-[#16325c]/90 px-[1.6cqw] py-[0.65cqh] text-[1.35cqw] font-extrabold tracking-[0.12em] text-[#f3e4b2]">
                    {slideContent.footerBadge}
                  </span>
                </div>
              ) : null}
            </header>

            <div
              ref={lyricsViewportRef}
              className="relative z-10 flex min-h-0 flex-1 items-center justify-center py-[2cqh]"
            >
              <div
                ref={lyricsContentRef}
                className="w-full max-w-[92cqw] space-y-[2.2cqh] text-center drop-shadow-[0_3px_16px_rgba(0,0,0,0.72)]"
              >
                {slideContent.title ? (
                  <h1
                    style={{
                      fontSize: `calc(min(${(5.2 * scaleMult).toFixed(2)}cqw, 8.4cqw) * ${fitScale})`,
                    }}
                    className="font-display leading-[1.1] font-bold text-white text-balance"
                  >
                    {slideContent.title}
                  </h1>
                ) : null}
                {slideContent.lines.length > 0 ? (
                  <div
                    style={{
                      fontSize: `calc(min(${(baseRem * 0.88).toFixed(2)}cqw, 7.4cqw) * ${fitScale})`,
                    }}
                    className="space-y-[0.36em] leading-[1.28] font-bold text-white/95"
                  >
                    {slideContent.lines.map((line, idx) => (
                      <p key={idx} className="text-balance">
                        {line}
                      </p>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          </>
        ) : (
          /* clean_banner: zero top chrome bar */
          <div
            ref={lyricsViewportRef}
            className="relative z-10 flex min-h-0 flex-1 items-center justify-center py-[1.5cqh]"
          >
            <div
              ref={lyricsContentRef}
              className="w-full max-w-[92cqw] space-y-[2.2cqh] text-center drop-shadow-[0_4px_18px_rgba(0,0,0,0.78)]"
            >
              {slideContent.kicker ? (
                <div>
                  <span className="inline-block rounded-full border border-[#c59b27]/70 bg-[#0b1d3a]/80 px-[1.8cqw] py-[0.5cqh] text-[1.45cqw] font-extrabold tracking-[0.18em] text-[#f3e4b2] uppercase">
                    {slideContent.kicker}
                  </span>
                </div>
              ) : null}
              {slideContent.title ? (
                <h1
                  style={{
                    fontSize: `calc(min(${(5.8 * scaleMult).toFixed(2)}cqw, 9.2cqw) * ${fitScale})`,
                  }}
                  className="font-display leading-[1.08] font-bold tracking-tight text-white text-balance"
                >
                  {slideContent.title}
                </h1>
              ) : null}
              {slideContent.lines.length > 0 ? (
                <div
                  style={{
                    fontSize: `calc(min(${(baseRem * 0.88).toFixed(2)}cqw, 7.4cqw) * ${fitScale})`,
                  }}
                  className="space-y-[0.36em] leading-[1.28] font-bold text-white/95"
                >
                  {slideContent.lines.map((line, idx) => (
                    <p key={idx} className="text-balance">
                      {line}
                    </p>
                  ))}
                </div>
              ) : null}
              {slideContent.footerBadge ? (
                <p className="pt-[0.6cqh] text-[1.85cqw] font-bold tracking-wider text-[#f3e4b2]">
                  {slideContent.footerBadge}
                </p>
              ) : null}
            </div>
          </div>
        )}

        <QrOverlayCard
          qrOverlay={state.qr_overlay}
          mode={state.mode}
          activeHymnNumber={state.active_hymn_number}
          slideType={state.slide_type}
          siteUrl={siteUrl}
          preview={preview}
        />
      </div>
    );
  }

  // 6. Full-Screen Branded Worship Mode (Church Anthem, Hymn, or legacy notice)
  return (
    <div
      data-testid="projection-stage"
      data-projection-mode="fullscreen"
      data-projection-slide-type={state.slide_type}
      data-font-scale={state.font_scale}
      className={`${stageSizeClass} flex flex-col justify-between bg-[radial-gradient(ellipse_at_top,#122b54_0%,#0b1d3a_45%,#081428_100%)] px-[3.5cqw] py-[3.5cqh] text-white`}
    >
      {/* Top Sanctuary Header Strip */}
      <header className="flex h-[8.5cqh] shrink-0 items-center justify-between gap-[2cqw] border-b border-[#c59b27]/35 pb-[1.2cqh]">
        <div className="flex min-w-0 items-center gap-[1.4cqw]">
          <div className="inline-flex size-[5.8cqh] shrink-0 items-center justify-center rounded-full bg-white p-[0.4cqh] shadow-md">
            <Image
              src="/images/rccg-site-icon.png"
              alt="RCCG Logo"
              width={300}
              height={300}
              priority={!preview}
              unoptimized
              className="size-full rounded-full object-contain"
            />
          </div>
          <div className="min-w-0">
            {slideContent?.kind === "hymn" ? (
              <>
                <div className="flex items-center gap-[0.9cqw]">
                  <span className="rounded-full bg-[#c59b27] px-[1cqw] py-[0.22cqh] text-[1.15cqw] font-extrabold tracking-wider text-[#0b1d3a] uppercase">
                    {slideContent.headerLabel}
                  </span>
                  <span className="text-[1.1cqw] font-bold tracking-widest text-[#f3e4b2]/85 uppercase">
                    {slideContent.languageLabel}
                  </span>
                </div>
                <p className="truncate font-display text-[2.2cqw] font-bold text-[#f3e4b2]">
                  {slideContent.title}
                </p>
              </>
            ) : slideContent?.kind === "anthem" ? (
              <>
                <div className="flex items-center gap-[0.9cqw]">
                  <span className="rounded-full bg-[#c59b27] px-[1cqw] py-[0.22cqh] text-[1.15cqw] font-extrabold tracking-wider text-[#0b1d3a] uppercase">
                    CHURCH ANTHEM
                  </span>
                  <span className="text-[1.1cqw] font-bold tracking-widest text-[#f3e4b2]/85 uppercase">
                    SLIDE {slideContent.slide.slideNumber} /{" "}
                    {CHURCH_ANTHEM_SLIDE_COUNT}
                  </span>
                </div>
                <p className="truncate font-display text-[2.2cqw] font-bold text-[#f3e4b2]">
                  FAMILY SONG
                </p>
              </>
            ) : (
              <p className="truncate font-display text-[2.2cqw] font-bold text-[#f3e4b2]">
                {slideContent?.title}
              </p>
            )}
          </div>
        </div>

        {slideContent?.kind === "hymn" ? (
          <div className="shrink-0">
            <span className="inline-flex items-center rounded-[0.8cqw] border border-[#c59b27]/70 bg-[#16325c] px-[1.6cqw] py-[0.65cqh] text-[1.4cqw] font-extrabold tracking-[0.14em] text-[#f3e4b2] uppercase">
              {slideContent.badge}
            </span>
          </div>
        ) : slideContent?.kind === "anthem" ? (
          <div className="shrink-0">
            <span className="inline-flex items-center rounded-[0.8cqw] border border-[#c59b27]/70 bg-[#16325c] px-[1.6cqw] py-[0.65cqh] text-[1.4cqw] font-extrabold tracking-[0.14em] text-[#f3e4b2] uppercase">
              {slideContent.slide.badge}
            </span>
          </div>
        ) : slideContent?.kind === "notice" && slideContent.footerBadge ? (
          <div className="shrink-0">
            <span className="inline-flex items-center rounded-[0.8cqw] border border-[#c59b27]/70 bg-[#16325c] px-[1.6cqw] py-[0.65cqh] text-[1.4cqw] font-extrabold tracking-[0.14em] text-[#f3e4b2]">
              {slideContent.footerBadge}
            </span>
          </div>
        ) : null}
      </header>

      {/* Main Auto-Fitted Sanctuary Lyrics Stage */}
      <div
        ref={lyricsViewportRef}
        className="flex min-h-0 flex-1 items-center justify-center py-[2cqh]"
      >
        <div
          ref={lyricsContentRef}
          style={{
            fontSize: `calc(min(${(baseRem * 0.96).toFixed(2)}cqw, 8.6cqw) * ${fitScale})`,
          }}
          className="w-full max-w-[92cqw] space-y-[0.36em] text-center leading-[1.24] font-extrabold text-white drop-shadow-[0_3px_14px_rgba(0,0,0,0.6)]"
        >
          {slideContent?.kind === "hymn" && slideContent.isTitleSlide ? (
            <div className="space-y-[2.2cqh]">
              <p className="text-[1.7cqw] font-bold tracking-[0.24em] text-[#f3e4b2] uppercase">
                {slideContent.headerLabel}
              </p>
              <h1
                style={{
                  fontSize: `calc(min(${(5.2 * scaleMult).toFixed(2)}cqw, 8.4cqw) * ${fitScale})`,
                }}
                className="font-display leading-[1.12] font-bold text-white text-balance"
              >
                {slideContent.title}
              </h1>
              {slideContent.subtitle ? (
                <p className="text-[2cqw] font-medium text-white/80">
                  {slideContent.subtitle}
                </p>
              ) : null}
            </div>
          ) : slideContent?.kind === "anthem" &&
            slideContent.slide.kind === "chant_response" ? (
            <div className="space-y-[0.45em]">
              {slideContent.slide.segments.map((segment, segIdx) => {
                const isChant = segment.role === "chant";
                return (
                  <div
                    key={segIdx}
                    className={`space-y-[0.22em] ${isChant ? "" : "pt-[0.15em]"}`}
                  >
                    {segment.label ? (
                      <div>
                        <span
                          className={`inline-block rounded-full border px-[0.75em] py-[0.12em] align-middle text-[0.36em] font-extrabold tracking-[0.2em] uppercase ${
                            isChant
                              ? "border-[#c59b27]/75 bg-[#c59b27]/20 text-[#f3e4b2]"
                              : "border-white/35 bg-white/10 text-white/95"
                          }`}
                        >
                          {segment.label}
                        </span>
                      </div>
                    ) : null}
                    {segment.lines.map((line, lineIdx) => (
                      <p
                        key={lineIdx}
                        className={`font-extrabold text-balance ${
                          isChant ? "text-[#f3e4b2]" : "text-white"
                        }`}
                      >
                        {line}
                      </p>
                    ))}
                  </div>
                );
              })}
            </div>
          ) : (
            <>
              {slideContent?.lines.map((line, idx) => (
                <p key={idx} className="text-balance">
                  {line}
                </p>
              ))}
              {slideContent?.kind === "notice" && slideContent.footerBadge ? (
                <p className="pt-[1.2cqh] text-[1.8cqw] font-bold tracking-wider text-[#f3e4b2]">
                  — {slideContent.footerBadge}
                </p>
              ) : null}
            </>
          )}
        </div>
      </div>

      <QrOverlayCard
        qrOverlay={state.qr_overlay}
        mode={state.mode}
        activeHymnNumber={state.active_hymn_number}
        slideType={state.slide_type}
        siteUrl={siteUrl}
        preview={preview}
      />
    </div>
  );
}
