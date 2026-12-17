"use client";

import Image from "next/image";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { QrOverlayCard } from "@/components/projection/QrOverlayCard";
import { normalizeYorubaDisplay } from "@/lib/hymns/text";
import {
  computeBaseSlideRem,
  resolveHymnLanguageContent,
} from "@/lib/projection/channel";
import type {
  HymnPublicRecord,
  LiveProjectionSnapshot,
} from "@/types/database";

interface ProjectionStageProps {
  state: LiveProjectionSnapshot;
  activeHymn: HymnPublicRecord | null;
  preview?: boolean;
  siteUrl?: string;
}

export function ProjectionStage({
  state,
  activeHymn,
  preview = false,
  siteUrl,
}: ProjectionStageProps) {
  const lyricsViewportRef = useRef<HTMLDivElement | null>(null);
  const lyricsContentRef = useRef<HTMLDivElement | null>(null);
  const [fitScale, setFitScale] = useState(1);

  const slideContent = useMemo(() => {
    if (state.slide_type === "notice" && state.custom_notice) {
      const noticeLines = state.custom_notice.body
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
      return {
        badge: "NOTICE",
        headerLabel: "SANCTUARY ANNOUNCEMENT",
        title: state.custom_notice.heading,
        subtitle: state.custom_notice.reference ?? null,
        lines: noticeLines.length > 0 ? noticeLines : [state.custom_notice.body],
        isTitleSlide: false,
        languageLabel: "EN" as const,
      };
    }

    if (!activeHymn) {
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
        badge: "CHORUS",
        headerLabel: `HYMN #${activeHymn.hymn_number}`,
        title: formatText(resolved.title),
        subtitle: null,
        lines: resolved.chorus.map(formatText),
        isTitleSlide: false,
        languageLabel: resolved.effectiveLanguage === "yo" ? ("YO" as const) : ("EN" as const),
      };
    }

    if (state.slide_type === "stanza" && resolved.stanzas[safeIndex]) {
      const stanza = resolved.stanzas[safeIndex];
      return {
        badge: `VERSE ${stanza.number}`,
        headerLabel: `HYMN #${activeHymn.hymn_number}`,
        title: formatText(resolved.title),
        subtitle: null,
        lines: stanza.lines.map(formatText),
        isTitleSlide: false,
        languageLabel: resolved.effectiveLanguage === "yo" ? ("YO" as const) : ("EN" as const),
      };
    }

    return {
      badge: "HYMN",
      headerLabel: `HYMN #${activeHymn.hymn_number}`,
      title: formatText(resolved.title),
      subtitle: activeHymn.tune ? `Tune: ${activeHymn.tune}` : activeHymn.author ?? null,
      lines: [formatText(resolved.title)],
      isTitleSlide: true,
      languageLabel: resolved.effectiveLanguage === "yo" ? ("YO" as const) : ("EN" as const),
    };
  }, [activeHymn, state.custom_notice, state.language, state.slide_type, state.stanza_index]);

  const baseRem = useMemo(() => {
    const lines = slideContent?.lines ?? ["RCCG Mount Zion Parish"];
    return computeBaseSlideRem(lines, state.font_scale, state.mode);
  }, [slideContent, state.font_scale, state.mode]);

  useLayoutEffect(() => {
    setFitScale(1);
  }, [
    state.mode,
    state.slide_type,
    state.stanza_index,
    state.language,
    state.font_scale,
    state.active_hymn_number,
    state.custom_notice?.body,
    state.custom_notice?.heading,
  ]);

  useEffect(() => {
    const viewport = lyricsViewportRef.current;
    const content = lyricsContentRef.current;
    if (!viewport || !content) return;

    const adjustScale = () => {
      const available = viewport.clientHeight;
      const needed = content.scrollHeight;
      if (available > 0 && needed > available + 2) {
        setFitScale((prev) => (prev > 0.52 ? Number((prev * 0.92).toFixed(3)) : prev));
      }
    };

    adjustScale();
    const observer = new ResizeObserver(adjustScale);
    observer.observe(viewport);
    observer.observe(content);
    return () => observer.disconnect();
  }, [fitScale, slideContent, state.mode]);

  const stageSizeClass = preview
    ? "relative w-full aspect-video overflow-hidden select-none [container-type:size]"
    : "relative h-dvh w-dvw overflow-hidden select-none [container-type:size]";

  // 1. Blackout Mode
  if (state.mode === "blank") {
    return (
      <div
        data-testid="projection-stage"
        data-projection-mode="blank"
        className={`${stageSizeClass} bg-black`}
      />
    );
  }

  // 2. Logo Standby Mode
  if (state.mode === "logo" || (!slideContent && state.mode === "fullscreen")) {
    return (
      <div
        data-testid="projection-stage"
        data-projection-mode="logo"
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
          siteUrl={siteUrl}
          preview={preview}
        />
      </div>
    );
  }

  // 3. Transparent Lower-Third Mode
  if (state.mode === "lower_third") {
    const isTransparentLive = !preview;
    return (
      <div
        data-testid="projection-stage"
        data-projection-mode="lower_third"
        data-projection-transparent={isTransparentLive ? "true" : undefined}
        className={`${stageSizeClass} bg-transparent text-white`}
      >
        {slideContent ? (
          <div className="absolute inset-x-[4cqw] bottom-[4cqh] flex max-h-[24cqh] flex-col justify-center rounded-[1cqw] border-t-[0.38cqw] border-[#c59b27] bg-[#081428]/92 px-[2.8cqw] py-[1.6cqh] shadow-[0_12px_40px_rgba(0,0,0,0.65)] backdrop-blur-sm">
            <div className="mb-[0.8cqh] flex items-center justify-between gap-4 text-[1.25cqw] font-bold tracking-[0.14em] uppercase">
              <div className="flex items-center gap-[1cqw] text-[#f3e4b2]">
                <span>{slideContent.headerLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="text-white/90">{slideContent.title}</span>
              </div>
              <span className="rounded-full bg-[#c59b27] px-[1.1cqw] py-[0.25cqh] text-[1.05cqw] font-extrabold text-[#0b1d3a]">
                {slideContent.badge}
              </span>
            </div>

            <div
              ref={lyricsViewportRef}
              className="flex min-h-0 flex-1 items-center justify-center overflow-hidden"
            >
              <div
                ref={lyricsContentRef}
                style={{
                  fontSize: `calc(${baseRem} * 0.85cqw * ${fitScale})`,
                }}
                className="w-full space-y-[0.35em] text-center leading-[1.24] font-extrabold text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.65)]"
              >
                {slideContent.lines.map((line, idx) => (
                  <p key={idx} className="text-balance">
                    {line}
                  </p>
                ))}
              </div>
            </div>
          </div>
        ) : null}

        <QrOverlayCard
          qrOverlay={state.qr_overlay}
          mode={state.mode}
          activeHymnNumber={state.active_hymn_number}
          siteUrl={siteUrl}
          preview={preview}
        />
      </div>
    );
  }

  // 4. Full-Screen Branded Worship Mode
  return (
    <div
      data-testid="projection-stage"
      data-projection-mode="fullscreen"
      className={`${stageSizeClass} flex flex-col justify-between bg-[radial-gradient(ellipse_at_top,#122b54_0%,#0b1d3a_45%,#081428_100%)] px-[5cqw] py-[5cqh] text-white`}
    >
      {/* Top Sanctuary Header Strip */}
      <header className="flex h-[10cqh] shrink-0 items-center justify-between gap-[2cqw] border-b border-[#c59b27]/35 pb-[1.5cqh]">
        <div className="flex min-w-0 items-center gap-[1.4cqw]">
          <div className="inline-flex size-[6.2cqh] shrink-0 items-center justify-center rounded-full bg-white p-[0.45cqh] shadow-md">
            <Image
              src="/images/rccg-site-icon.png"
              alt="RCCG Logo"
              width={300}
              height={300}
              priority={!preview}
              className="size-full rounded-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-[0.9cqw]">
              <span className="rounded-full bg-[#c59b27] px-[1cqw] py-[0.25cqh] text-[1.15cqw] font-extrabold tracking-wider text-[#0b1d3a] uppercase">
                {slideContent?.headerLabel ?? "RCCG MZP"}
              </span>
              <span className="text-[1.1cqw] font-bold tracking-widest text-[#f3e4b2]/85 uppercase">
                {slideContent?.languageLabel}
              </span>
            </div>
            <p className="truncate font-display text-[2.3cqw] font-bold text-[#f3e4b2]">
              {slideContent?.title}
            </p>
          </div>
        </div>

        <div className="shrink-0">
          <span className="inline-flex items-center rounded-[0.8cqw] border border-[#c59b27]/70 bg-[#16325c] px-[1.6cqw] py-[0.7cqh] text-[1.4cqw] font-extrabold tracking-[0.14em] text-[#f3e4b2] uppercase">
            {slideContent?.badge}
          </span>
        </div>
      </header>

      {/* Main Auto-Fitted Sanctuary Lyrics Stage */}
      <div
        ref={lyricsViewportRef}
        className="flex min-h-0 flex-1 items-center justify-center py-[3cqh]"
      >
        <div
          ref={lyricsContentRef}
          style={{
            fontSize: `calc(${baseRem} * 0.85cqw * ${fitScale})`,
          }}
          className="w-full max-w-[88cqw] space-y-[0.38em] text-center leading-[1.28] font-extrabold text-white drop-shadow-[0_3px_14px_rgba(0,0,0,0.6)]"
        >
          {slideContent?.isTitleSlide ? (
            <div className="space-y-[2.2cqh]">
              <p className="text-[1.6cqw] font-bold tracking-[0.24em] text-[#f3e4b2] uppercase">
                {slideContent.headerLabel}
              </p>
              <h1 className="font-display text-[5.2cqw] leading-[1.14] font-bold text-white text-balance">
                {slideContent.title}
              </h1>
              {slideContent.subtitle ? (
                <p className="text-[1.9cqw] font-medium text-white/80">
                  {slideContent.subtitle}
                </p>
              ) : null}
            </div>
          ) : (
            <>
              {slideContent?.lines.map((line, idx) => (
                <p key={idx} className="text-balance">
                  {line}
                </p>
              ))}
              {slideContent?.subtitle ? (
                <p className="pt-[1.2cqh] text-[1.8cqw] font-bold tracking-wider text-[#f3e4b2]">
                  — {slideContent.subtitle}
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
        siteUrl={siteUrl}
        preview={preview}
      />
    </div>
  );
}
