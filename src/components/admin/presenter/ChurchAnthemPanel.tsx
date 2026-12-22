"use client";

import { Music2, Play, X } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import {
  CHURCH_ANTHEM_SLIDE_COUNT,
  CHURCH_ANTHEM_SLIDES,
} from "@/lib/projection/church-anthem";

interface ChurchAnthemPanelProps {
  isAnthemLive: boolean;
  activeAnthemIndex: number;
  onProjectSlide: (index: number) => void;
  onPrevSlide: () => void;
  onNextSlide: () => void;
  onClose: () => void;
}

export function ChurchAnthemPanel({
  isAnthemLive,
  activeAnthemIndex,
  onProjectSlide,
  onPrevSlide,
  onNextSlide,
  onClose,
}: ChurchAnthemPanelProps) {
  return (
    <section
      aria-labelledby="church-anthem-panel-heading"
      data-testid="church-anthem-panel"
      className="space-y-4 rounded-2xl border-2 border-[#c59b27]/70 bg-[#faf9f6] p-4 shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#0b1d3a]/10 pb-3">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3
              id="church-anthem-panel-heading"
              className="flex items-center gap-2 font-display text-xl font-bold text-[#0b1d3a]"
            >
              <Music2 aria-hidden="true" className="size-5 text-[#9a7209]" />
              <span>RCCG Family Song (Church Anthem)</span>
            </h3>
            <Badge tone="neutral">{CHURCH_ANTHEM_SLIDE_COUNT} Slides · Built-in</Badge>
            {isAnthemLive ? (
              <Badge tone="gold">
                ON AIR · Slide {activeAnthemIndex + 1}/{CHURCH_ANTHEM_SLIDE_COUNT}
              </Badge>
            ) : null}
          </div>
          <p className="text-xs text-[#475569]">
            Permanent worship deck — never uses your 25-slide deck quota and
            survives End Service cleanup. Use ← / → keys when live.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="gold"
            size="md"
            onClick={() => onProjectSlide(0)}
            className="min-h-9 px-3 py-1.5 text-xs"
          >
            <Play aria-hidden="true" className="size-3.5 fill-current" />
            <span>Go Live (Slide 1)</span>
          </Button>

          {isAnthemLive ? (
            <>
              <Button
                variant="secondary"
                size="md"
                disabled={activeAnthemIndex <= 0}
                onClick={onPrevSlide}
                className="min-h-9 px-2.5 py-1.5 text-xs"
              >
                ← Prev
              </Button>
              <Button
                variant="secondary"
                size="md"
                disabled={activeAnthemIndex >= CHURCH_ANTHEM_SLIDE_COUNT - 1}
                onClick={onNextSlide}
                className="min-h-9 px-2.5 py-1.5 text-xs"
              >
                Next →
              </Button>
            </>
          ) : null}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Church Anthem deck"
            className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg border border-[#0b1d3a]/15 bg-white text-[#0b1d3a] hover:bg-[#f2eee6]"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2">
        {CHURCH_ANTHEM_SLIDES.map((slide) => {
          const isSlideLive = isAnthemLive && activeAnthemIndex === slide.index;
          return (
            <button
              key={slide.slideNumber}
              type="button"
              data-testid={`church-anthem-slide-${slide.slideNumber}`}
              aria-pressed={isSlideLive}
              onClick={() => onProjectSlide(slide.index)}
              className={`flex flex-col gap-2 rounded-xl border p-3.5 text-start transition cursor-pointer ${
                isSlideLive
                  ? "border-[#c59b27] bg-[#0b1d3a] text-white ring-2 ring-[#c59b27]"
                  : "border-[#0b1d3a]/15 bg-white text-[#0b1d3a] hover:border-[#c59b27]/70 hover:bg-[#f2eee6]/45"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold tracking-wider uppercase">
                  Slide {slide.slideNumber} · {slide.badge}
                </span>
                {isSlideLive ? <Badge tone="gold">ON AIR</Badge> : null}
              </div>

              <div className="space-y-1.5 text-xs leading-snug">
                {slide.segments.map((segment, segIdx) => {
                  const isChant = segment.role === "chant";
                  return (
                    <div key={segIdx} className="space-y-0.5">
                      {segment.label ? (
                        <p
                          className={`text-[10px] font-extrabold tracking-wider uppercase ${
                            isChant
                              ? isSlideLive
                                ? "text-[#f3e4b2]"
                                : "text-[#9a7209]"
                              : isSlideLive
                                ? "text-white/80"
                                : "text-[#475569]"
                          }`}
                        >
                          {segment.label}:
                        </p>
                      ) : null}
                      {segment.lines.map((line, lineIdx) => (
                        <p
                          key={lineIdx}
                          className={
                            isChant
                              ? isSlideLive
                                ? "font-bold text-[#f3e4b2]"
                                : "font-bold text-[#5c4302]"
                              : isSlideLive
                                ? "font-medium text-white"
                                : "font-medium text-[#0b1d3a]"
                          }
                        >
                          {line}
                        </p>
                      ))}
                    </div>
                  );
                })}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
