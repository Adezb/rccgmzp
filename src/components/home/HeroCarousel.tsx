"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";

const SLIDES = [
  { id: "welcome", markerName: "Welcome to Mount Zion" },
  { id: "basilica", markerName: "The Zion Basilica Project" },
] as const;

function focusVisibleButton(el: HTMLButtonElement | null) {
  if (el && el.offsetParent !== null) {
    el.focus();
  }
}

export function HeroCarousel() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [statusMessage, setStatusMessage] = useState("");

  const trackRef = useRef<HTMLDivElement | null>(null);
  const desktopPrevBtnRef = useRef<HTMLButtonElement | null>(null);
  const desktopNextBtnRef = useRef<HTMLButtonElement | null>(null);
  const mobilePrevBtnRef = useRef<HTMLButtonElement | null>(null);
  const mobileNextBtnRef = useRef<HTMLButtonElement | null>(null);
  const pendingTargetRef = useRef<number | null>(null);
  const lastSettledRef = useRef<number>(0);
  const hasInteractedRef = useRef(false);

  const getNearestSlideIndex = useCallback((): number => {
    const track = trackRef.current;
    if (!track) return 0;
    const width = track.clientWidth || 1;
    const raw = Math.round(track.scrollLeft / width);
    return Math.max(0, Math.min(SLIDES.length - 1, raw));
  }, []);

  const scrollToSlide = useCallback(
    (targetIndex: number, fromControl?: "prev" | "next") => {
      const track = trackRef.current;
      if (!track) return;

      const clamped = Math.max(0, Math.min(SLIDES.length - 1, targetIndex));
      hasInteractedRef.current = true;
      pendingTargetRef.current = clamped;
      setActiveIndex(clamped);

      if (fromControl === "prev" && clamped === 0) {
        focusVisibleButton(mobileNextBtnRef.current);
        focusVisibleButton(desktopNextBtnRef.current);
      } else if (fromControl === "next" && clamped === SLIDES.length - 1) {
        focusVisibleButton(mobilePrevBtnRef.current);
        focusVisibleButton(desktopPrevBtnRef.current);
      }

      const targetLeft = clamped * track.clientWidth;
      track.scrollTo({ left: targetLeft, behavior: "auto" });
    },
    []
  );

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    let rafId: number | null = null;
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

    const handleSettled = () => {
      const settled = getNearestSlideIndex();
      pendingTargetRef.current = null;
      setActiveIndex(settled);

      if (hasInteractedRef.current && settled !== lastSettledRef.current) {
        lastSettledRef.current = settled;
        const slideMeta = SLIDES[settled];
        setStatusMessage(
          `Slide ${settled + 1} of ${SLIDES.length}${
            slideMeta ? `: ${slideMeta.markerName}` : ""
          }`
        );
      }
    };

    const handleScroll = () => {
      hasInteractedRef.current = true;
      if (pendingTargetRef.current === null && rafId === null) {
        rafId = requestAnimationFrame(() => {
          rafId = null;
          const nearest = getNearestSlideIndex();
          setActiveIndex((prev) => (prev === nearest ? prev : nearest));
        });
      }

      if (!("onscrollend" in window)) {
        if (fallbackTimer) clearTimeout(fallbackTimer);
        fallbackTimer = setTimeout(handleSettled, 150);
      }
    };

    track.addEventListener("scroll", handleScroll, { passive: true });
    if ("onscrollend" in window) {
      track.addEventListener("scrollend", handleSettled);
    }

    return () => {
      track.removeEventListener("scroll", handleScroll);
      if ("onscrollend" in window) {
        track.removeEventListener("scrollend", handleSettled);
      }
      if (rafId !== null) cancelAnimationFrame(rafId);
      if (fallbackTimer) clearTimeout(fallbackTimer);
    };
  }, [getNearestSlideIndex]);

  return (
    <section
      role="region"
      aria-roledescription="carousel"
      aria-label="Parish Highlights"
      className="relative overflow-hidden bg-[#0b1d3a] text-white"
    >
      {/* Subtle non-intrusive radial gold/navy ambient backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(197,155,39,0.16),transparent_55%),radial-gradient(ellipse_at_bottom_left,rgba(22,50,92,0.85),rgba(7,19,39,0.95))]"
      />

      {/* Desktop/tablet side arrows only (md+); never overlap 375px mobile content */}
      <div className="pointer-events-none absolute inset-x-0 top-1/2 z-20 mx-auto hidden max-w-7xl -translate-y-1/2 items-center justify-between px-3 md:flex lg:px-4">
        <button
          ref={desktopPrevBtnRef}
          type="button"
          onClick={() => scrollToSlide(activeIndex - 1, "prev")}
          disabled={activeIndex === 0}
          aria-label="Previous slide"
          className="pointer-events-auto inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-white/25 bg-[#0b1d3a]/85 text-white shadow-md backdrop-blur transition hover:bg-[#16325c] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronLeft aria-hidden="true" className="size-5" />
        </button>

        <button
          ref={desktopNextBtnRef}
          type="button"
          onClick={() => scrollToSlide(activeIndex + 1, "next")}
          disabled={activeIndex === SLIDES.length - 1}
          aria-label="Next slide"
          className="pointer-events-auto inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-white/25 bg-[#0b1d3a]/85 text-white shadow-md backdrop-blur transition hover:bg-[#16325c] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronRight aria-hidden="true" className="size-5" />
        </button>
      </div>

      <div ref={trackRef} className="mzp-carousel-track relative z-10">
        {/* Slide 1 — Parish Welcome & Sanctuary Showcase */}
        <article
          role="group"
          aria-roledescription="slide"
          aria-label="1 of 2"
          className="mzp-carousel-slide flex items-center"
        >
          <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 sm:py-14 md:px-16 lg:px-20 lg:py-16">
            <div className="grid items-center gap-8 lg:grid-cols-12 lg:gap-10">
              <div className="space-y-5 lg:col-span-6">
                <Badge
                  tone="gold"
                  className="border-[#f3e4b2]/50 bg-[#11284d] text-[#f3e4b2]"
                >
                  RCCG Mount Zion Parish · Gbagada, Lagos
                </Badge>

                <h1
                  style={{ fontSize: "var(--text-display)" }}
                  className="font-display font-bold tracking-tight text-white"
                >
                  Welcome to Mount Zion Parish
                </h1>

                <blockquote className="border-s-4 border-[#c59b27] ps-4 text-base leading-relaxed text-[#f3e4b2] sm:text-lg">
                  “But upon mount Zion shall be deliverance, and there shall be
                  holiness; and the house of Jacob shall possess their
                  possessions.”
                  <footer className="mt-1.5 text-xs font-bold tracking-[0.14em] text-white/90 uppercase">
                    — Obadiah 1:17
                  </footer>
                </blockquote>

                <p className="max-w-[54ch] text-base leading-relaxed text-white/90">
                  A Christ-centered family in Area 15, Zone 3, LP 44 —
                  worshipping together in holiness, prayer, and the Word at 45
                  Yetunde Brown Street, Ifako, Gbagada.
                </p>

                <div className="flex flex-wrap gap-3 pt-1">
                  <ButtonLink href="#worship-schedule" variant="gold" size="lg">
                    Plan Your Visit
                  </ButtonLink>
                  <ButtonLink
                    href="/sermons"
                    variant="secondary"
                    size="lg"
                    className="border-white/40 bg-white/10 text-white hover:bg-white/20"
                  >
                    Latest Sermons
                  </ButtonLink>
                </div>
              </div>

              <div className="lg:col-span-6">
                <figure className="overflow-hidden rounded-2xl border border-[#c59b27]/45 bg-[#11284d]/95 p-2.5 shadow-2xl ring-1 ring-white/10">
                  <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-[#071327]">
                    <Image
                      src="/images/hero-sanctuary.jpeg"
                      alt="Congregation and fellowship inside RCCG Mount Zion Parish sanctuary"
                      width={2745}
                      height={1551}
                      sizes="(min-width: 1280px) 640px, (min-width: 1024px) 48vw, 95vw"
                      quality={90}
                      priority
                      fetchPriority="high"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <figcaption className="flex items-center justify-between gap-2 px-2 pt-2.5 pb-1 text-xs">
                    <span className="font-semibold text-[#f3e4b2]">
                      Mount Zion Parish Sanctuary
                    </span>
                    <span className="text-white/80">
                      45 Yetunde Brown St, Gbagada
                    </span>
                  </figcaption>
                </figure>
              </div>
            </div>
          </div>
        </article>

        {/* Slide 2 — The Zion Basilica Project (Unobstructed Split Showcase) */}
        <article
          role="group"
          aria-roledescription="slide"
          aria-label="2 of 2"
          className="mzp-carousel-slide flex items-center"
        >
          <div className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6 sm:py-14 md:px-16 lg:px-20 lg:py-16">
            <div className="grid items-center gap-8 lg:grid-cols-12 lg:gap-10">
              <div className="space-y-5 lg:col-span-6">
                <Badge
                  tone="gold"
                  className="border-[#f3e4b2]/50 bg-[#11284d] text-[#f3e4b2]"
                >
                  Building for Generations
                </Badge>

                <h2
                  style={{ fontSize: "var(--text-display)" }}
                  className="font-display font-bold tracking-tight text-white"
                >
                  The Zion Basilica Project
                </h2>

                <p className="max-w-[56ch] text-base leading-relaxed text-white/90 sm:text-lg">
                  Partner with RCCG Mount Zion Parish to raise a lasting
                  sanctuary of worship, discipleship, and community
                  transformation in Ifako, Gbagada.
                </p>

                <div className="flex flex-wrap gap-3 pt-1">
                  <ButtonLink href="/give" variant="gold" size="lg">
                    Support Zion Basilica
                  </ButtonLink>
                  <ButtonLink
                    href="/about"
                    variant="secondary"
                    size="lg"
                    className="border-white/40 bg-white/10 text-white hover:bg-white/20"
                  >
                    About Our Parish
                  </ButtonLink>
                </div>
              </div>

              <div className="lg:col-span-6">
                <figure className="overflow-hidden rounded-2xl border border-[#c59b27]/45 bg-[#11284d]/95 p-2.5 shadow-2xl ring-1 ring-white/10">
                  <div className="relative aspect-[2048/1118] w-full overflow-hidden rounded-xl bg-[#9d9d9d]">
                    <Image
                      src="/images/hero-basilica.jpg"
                      alt="Architectural 3D render of Proposed Zion Basilica at 45 Yetunde Brown Street, Ifako-Gbagada, Lagos"
                      width={2048}
                      height={1118}
                      sizes="(min-width: 1280px) 640px, (min-width: 1024px) 48vw, 95vw"
                      quality={90}
                      loading="lazy"
                      fetchPriority="low"
                      className="h-full w-full object-contain"
                    />
                  </div>
                  <figcaption className="flex items-center justify-between gap-2 px-2 pt-2.5 pb-1 text-xs">
                    <span className="font-semibold text-[#f3e4b2]">
                      Proposed Zion Basilica 3D Render
                    </span>
                    <span className="text-white/80">
                      Area 15 · LP 44 Sanctuary Project
                    </span>
                  </figcaption>
                </figure>
              </div>
            </div>
          </div>
        </article>
      </div>

      {/* Bottom Control Bar: mobile Prev/Next flanking slide dots + polite status live region */}
      <div className="relative z-20 border-t border-white/10 bg-[#071327]/90 py-2.5">
        <div className="mx-auto flex max-w-7xl items-center justify-center gap-3 px-4">
          <button
            ref={mobilePrevBtnRef}
            type="button"
            onClick={() => scrollToSlide(activeIndex - 1, "prev")}
            disabled={activeIndex === 0}
            aria-label="Previous slide"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-white/25 bg-[#0b1d3a] text-white transition hover:bg-[#16325c] disabled:cursor-not-allowed disabled:opacity-40 md:hidden"
          >
            <ChevronLeft aria-hidden="true" className="size-5" />
          </button>

          <div className="flex items-center gap-2">
            {SLIDES.map((slide, index) => {
              const isCurrent = activeIndex === index;
              return (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => scrollToSlide(index)}
                  aria-label={`Go to slide ${index + 1}: ${slide.markerName}`}
                  aria-current={isCurrent ? "true" : undefined}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full p-2 transition hover:bg-white/10"
                >
                  <span
                    aria-hidden="true"
                    className={`block h-2.5 rounded-full transition-all ${
                      isCurrent
                        ? "w-9 bg-[#c59b27] ring-2 ring-[#f3e4b2]"
                        : "w-2.5 bg-white/50"
                    }`}
                  />
                </button>
              );
            })}
          </div>

          <button
            ref={mobileNextBtnRef}
            type="button"
            onClick={() => scrollToSlide(activeIndex + 1, "next")}
            disabled={activeIndex === SLIDES.length - 1}
            aria-label="Next slide"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-white/25 bg-[#0b1d3a] text-white transition hover:bg-[#16325c] disabled:cursor-not-allowed disabled:opacity-40 md:hidden"
          >
            <ChevronRight aria-hidden="true" className="size-5" />
          </button>
        </div>

        <p role="status" aria-live="polite" className="visually-hidden">
          {statusMessage}
        </p>
      </div>
    </section>
  );
}
