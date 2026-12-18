"use client";

import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { AnimatePresence, useIsPresent, type Variants } from "motion/react";
import * as m from "motion/react-m";
import Image from "next/image";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
  type TouchEvent,
} from "react";
import { TiltCard3D } from "@/components/motion/TiltCard3D";
import { usePrefersReducedMotion } from "@/components/motion/usePrefersReducedMotion";
import { OfflineEmblemCard } from "@/components/pwa/OfflineEmblemCard";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { useOnlineStatus } from "@/lib/offline/use-online-status";

const SLIDES = [
  { id: "welcome", markerName: "Welcome to Mount Zion" },
  { id: "basilica", markerName: "The Zion Basilica Project" },
] as const;

const AUTO_ADVANCE_MS = 5500;

const SLIDE_VARIANTS: Variants = {
  enter: (custom: { dir: number; reduced: boolean }) =>
    custom.reduced
      ? { opacity: 0 }
      : {
          opacity: 0,
          x: custom.dir * 28,
          rotateY: custom.dir * -4,
          scale: 0.985,
          transformPerspective: 1200,
        },
  center: (custom: { dir: number; reduced: boolean }) =>
    custom.reduced
      ? { opacity: 1 }
      : {
          opacity: 1,
          x: 0,
          rotateY: 0,
          scale: 1,
          transformPerspective: 1200,
        },
  exit: (custom: { dir: number; reduced: boolean }) =>
    custom.reduced
      ? { opacity: 0, pointerEvents: "none" }
      : {
          opacity: 0,
          x: custom.dir * -24,
          rotateY: custom.dir * 4,
          scale: 0.985,
          transformPerspective: 1200,
          pointerEvents: "none",
        },
};

interface CarouselSlideProps {
  ariaLabel: string;
  custom: { dir: number; reduced: boolean };
  transition: {
    duration: number;
    ease?: readonly [number, number, number, number];
  };
  fallbackFocusRef: RefObject<HTMLButtonElement | null>;
  children: ReactNode;
}

function CarouselSlide({
  ariaLabel,
  custom,
  transition,
  fallbackFocusRef,
  children,
}: CarouselSlideProps) {
  const isPresent = useIsPresent();
  const articleRef = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    const article = articleRef.current;
    if (!article) return;

    if (!isPresent) {
      if (article.contains(document.activeElement)) {
        fallbackFocusRef.current?.focus();
      }
      article.inert = true;
    } else {
      article.inert = false;
    }
  }, [fallbackFocusRef, isPresent]);

  return (
    <m.article
      ref={articleRef}
      role="group"
      aria-roledescription="slide"
      aria-label={ariaLabel}
      aria-hidden={!isPresent || undefined}
      custom={custom}
      variants={SLIDE_VARIANTS}
      initial="enter"
      animate="center"
      exit="exit"
      transition={transition}
      className="col-start-1 row-start-1 flex items-center"
    >
      {children}
    </m.article>
  );
}

export function HeroCarousel() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [statusMessage, setStatusMessage] = useState("");
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [isTabHidden, setIsTabHidden] = useState(false);
  const [isTouching, setIsTouching] = useState(false);
  const [isUserPaused, setIsUserPaused] = useState(false);
  const [isExplicitPlay, setIsExplicitPlay] = useState(false);
  const [ignoreHoverFocus, setIgnoreHoverFocus] = useState(false);

  const prefersReducedMotion = usePrefersReducedMotion();
  const isOnline = useOnlineStatus();
  const isAutoplayPaused =
    isUserPaused || (prefersReducedMotion && !isExplicitPlay);
  const sectionRef = useRef<HTMLElement | null>(null);
  const pauseBtnRef = useRef<HTMLButtonElement | null>(null);
  const touchStartRef = useRef<{ id: number; x: number; y: number } | null>(
    null
  );

  const goToSlide = useCallback(
    (targetIndex: number, explicitDir?: 1 | -1, announce = true) => {
      const normalized =
        ((targetIndex % SLIDES.length) + SLIDES.length) % SLIDES.length;
      if (normalized === activeIndex) return;

      const nextDir: 1 | -1 =
        explicitDir ?? (normalized > activeIndex ? 1 : -1);
      setDirection(nextDir);
      setActiveIndex(normalized);

      if (announce) {
        const slideMeta = SLIDES[normalized];
        setStatusMessage(
          `Slide ${normalized + 1} of ${SLIDES.length}${
            slideMeta ? `: ${slideMeta.markerName}` : ""
          }`
        );
      } else {
        setStatusMessage("");
      }
    },
    [activeIndex]
  );

  useEffect(() => {
    if (typeof document === "undefined") return;

    const handleVisibility = () => {
      setIsTabHidden(document.hidden);
    };
    handleVisibility();
    document.addEventListener("visibilitychange", handleVisibility);
    return () =>
      document.removeEventListener("visibilitychange", handleVisibility);
  }, []);

  useEffect(() => {
    if (
      (!isExplicitPlay && prefersReducedMotion) ||
      (!ignoreHoverFocus && (isHovered || isFocused)) ||
      isTabHidden ||
      isTouching ||
      isUserPaused
    ) {
      return;
    }

    const timer = setTimeout(() => {
      goToSlide(activeIndex + 1, 1, false);
    }, AUTO_ADVANCE_MS);

    return () => clearTimeout(timer);
  }, [
    activeIndex,
    goToSlide,
    ignoreHoverFocus,
    isExplicitPlay,
    isFocused,
    isHovered,
    isTabHidden,
    isTouching,
    isUserPaused,
    prefersReducedMotion,
  ]);

  const handleToggleAutoplay = () => {
    if (isAutoplayPaused) {
      setIsUserPaused(false);
      setIsExplicitPlay(true);
      setIgnoreHoverFocus(true);
    } else {
      setIsUserPaused(true);
      setIsExplicitPlay(false);
      setIgnoreHoverFocus(false);
    }
  };

  const handlePointerEnter = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType === "touch") return;
    setIsHovered(true);
  };

  const handlePointerLeave = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType === "touch") return;
    setIsHovered(false);
    if (!isFocused) {
      setIgnoreHoverFocus(false);
    }
  };

  const handleFocusCapture = (event: FocusEvent<HTMLElement>) => {
    setIsFocused(true);
    if (event.target !== pauseBtnRef.current) {
      setIgnoreHoverFocus(false);
    }
  };

  const handleBlurCapture = (event: FocusEvent<HTMLElement>) => {
    if (!sectionRef.current?.contains(event.relatedTarget as Node | null)) {
      setIsFocused(false);
      if (!isHovered) {
        setIgnoreHoverFocus(false);
      }
    }
  };

  const handleTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    setIsTouching(true);
    if (event.touches.length !== 1) {
      touchStartRef.current = null;
      return;
    }
    const touch = event.touches[0];
    if (!touch) return;
    touchStartRef.current = {
      id: touch.identifier,
      x: touch.clientX,
      y: touch.clientY,
    };
  };

  const handleTouchMove = (event: TouchEvent<HTMLDivElement>) => {
    if (event.touches.length !== 1 && touchStartRef.current !== null) {
      touchStartRef.current = null;
    }
  };

  const handleTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    if (event.touches.length === 0) {
      setIsTouching(false);
    }
    if (!start) return;

    const matchingTouch = Array.from(event.changedTouches).find(
      (t) => t.identifier === start.id
    );
    if (!matchingTouch) return;

    touchStartRef.current = null;
    const dx = matchingTouch.clientX - start.x;
    const dy = matchingTouch.clientY - start.y;
    if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      goToSlide(dx < 0 ? activeIndex + 1 : activeIndex - 1, dx < 0 ? 1 : -1);
    }
  };

  const handleTouchCancel = () => {
    touchStartRef.current = null;
    setIsTouching(false);
  };

  const currentSlide = SLIDES[activeIndex] ?? SLIDES[0];
  const transitionConfig = prefersReducedMotion
    ? { duration: 0.18 }
    : { duration: 0.36, ease: [0.22, 1, 0.36, 1] as const };

  return (
    <section
      ref={sectionRef}
      role="region"
      aria-roledescription="carousel"
      aria-label="Parish Highlights"
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      onFocusCapture={handleFocusCapture}
      onBlurCapture={handleBlurCapture}
      className="relative overflow-x-clip bg-[#0b1d3a] text-white"
    >
      {/* Subtle non-intrusive radial gold/navy ambient backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden bg-[radial-gradient(ellipse_at_top_right,rgba(197,155,39,0.16),transparent_55%),radial-gradient(ellipse_at_bottom_left,rgba(22,50,92,0.85),rgba(7,19,39,0.95))]"
      />

      {/* Desktop/tablet side arrows only (md+); never overlap 375px mobile content */}
      <div className="pointer-events-none absolute inset-x-0 top-1/2 z-20 mx-auto hidden max-w-7xl -translate-y-1/2 items-center justify-between px-3 md:flex lg:px-4">
        <button
          type="button"
          onClick={() => goToSlide(activeIndex - 1, -1)}
          aria-label="Previous slide"
          className="pointer-events-auto inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-full border border-white/25 bg-[#0b1d3a]/85 text-white shadow-md backdrop-blur transition hover:bg-[#16325c]"
        >
          <ChevronLeft aria-hidden="true" className="size-5" />
        </button>

        <button
          type="button"
          onClick={() => goToSlide(activeIndex + 1, 1)}
          aria-label="Next slide"
          className="pointer-events-auto inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-full border border-white/25 bg-[#0b1d3a]/85 text-white shadow-md backdrop-blur transition hover:bg-[#16325c]"
        >
          <ChevronRight aria-hidden="true" className="size-5" />
        </button>
      </div>

      {/* Stable-height grid container prevents layout jumps between Slide 1 and Slide 2; touch-only horizontal swipe preserves desktop text selection and pinch-zoom */}
      <div
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchCancel}
        className="relative z-10 grid min-h-[700px] grid-cols-1 [touch-action:pan-y_pinch-zoom] sm:min-h-[720px] md:min-h-[730px] lg:min-h-[500px]"
      >
        <AnimatePresence
          mode="sync"
          initial={false}
          custom={{ dir: direction, reduced: prefersReducedMotion }}
        >
          {currentSlide.id === "welcome" ? (
            <CarouselSlide
              key="welcome"
              ariaLabel="1 of 2"
              custom={{ dir: direction, reduced: prefersReducedMotion }}
              transition={transitionConfig}
              fallbackFocusRef={pauseBtnRef}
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
                      “But upon mount Zion shall be deliverance, and there shall
                      be holiness; and the house of Jacob shall possess their
                      possessions.”
                      <footer className="mt-1.5 text-xs font-bold tracking-[0.14em] text-white/90 uppercase">
                        — Obadiah 1:17
                      </footer>
                    </blockquote>

                    <p className="max-w-[54ch] text-base leading-relaxed text-white/90">
                      A Christ-centered family in Area 15, Zone 3, LP 44 —
                      worshipping together in holiness, prayer, and the Word at
                      45 Yetunde Brown Street, Ifako, Gbagada.
                    </p>

                    <div className="flex flex-wrap gap-3 pt-1">
                      <ButtonLink
                        href="#worship-schedule"
                        variant="gold"
                        size="lg"
                      >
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
                    <TiltCard3D maxTilt={4} liftY={-4} tapFeedback={false}>
                      <figure className="overflow-hidden rounded-2xl border border-[#c59b27]/45 bg-[#11284d]/95 p-2.5 shadow-2xl ring-1 ring-white/10">
                        <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-[#071327]">
                          {isOnline ? (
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
                          ) : (
                            <OfflineEmblemCard
                              testId="hero-slide-offline-card"
                              label="Mount Zion Parish Sanctuary"
                              className="h-full w-full"
                            />
                          )}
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
                    </TiltCard3D>
                  </div>
                </div>
              </div>
            </CarouselSlide>
          ) : (
            <CarouselSlide
              key="basilica"
              ariaLabel="2 of 2"
              custom={{ dir: direction, reduced: prefersReducedMotion }}
              transition={transitionConfig}
              fallbackFocusRef={pauseBtnRef}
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
                    <TiltCard3D maxTilt={4} liftY={-4} tapFeedback={false}>
                      <figure className="overflow-hidden rounded-2xl border border-[#c59b27]/45 bg-[#11284d]/95 p-2.5 shadow-2xl ring-1 ring-white/10">
                        <div className="relative aspect-[2048/1118] w-full overflow-hidden rounded-xl bg-[#071327]">
                          {isOnline ? (
                            <Image
                              src="/images/hero-basilica.jpg"
                              alt="Architectural 3D render of Proposed Zion Basilica at 45 Yetunde Brown Street, Ifako-Gbagada, Lagos"
                              width={2048}
                              height={1118}
                              sizes="(min-width: 1280px) 640px, (min-width: 1024px) 48vw, 95vw"
                              quality={90}
                              className="h-full w-full object-contain"
                            />
                          ) : (
                            <OfflineEmblemCard
                              testId="hero-slide-offline-card"
                              label="Proposed Zion Basilica Project"
                              className="h-full w-full"
                            />
                          )}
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
                    </TiltCard3D>
                  </div>
                </div>
              </div>
            </CarouselSlide>
          )}
        </AnimatePresence>
      </div>

      {/* Bottom Control Bar: mobile Prev/Next flanking slide dots, Pause/Play control + polite status live region */}
      <div className="relative z-20 border-t border-white/10 bg-[#071327]/90 py-2.5">
        <div className="mx-auto flex max-w-7xl items-center justify-center gap-2.5 px-4 sm:gap-3">
          <button
            type="button"
            onClick={() => goToSlide(activeIndex - 1, -1)}
            aria-label="Previous slide"
            className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-full border border-white/25 bg-[#0b1d3a] text-white transition hover:bg-[#16325c] md:hidden"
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
                  onClick={() => goToSlide(index)}
                  aria-label={`Go to slide ${index + 1}: ${slide.markerName}`}
                  aria-current={isCurrent ? "true" : undefined}
                  className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-full p-2 transition hover:bg-white/10"
                >
                  <span
                    aria-hidden="true"
                    className={`block h-2.5 rounded-full transition-all duration-300 ${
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
            type="button"
            onClick={() => goToSlide(activeIndex + 1, 1)}
            aria-label="Next slide"
            className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-full border border-white/25 bg-[#0b1d3a] text-white transition hover:bg-[#16325c] md:hidden"
          >
            <ChevronRight aria-hidden="true" className="size-5" />
          </button>

          <button
            ref={pauseBtnRef}
            type="button"
            onClick={handleToggleAutoplay}
            aria-pressed={isAutoplayPaused}
            aria-label={
              isAutoplayPaused
                ? "Play automatic slide rotation"
                : "Pause automatic slide rotation"
            }
            className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-white/25 bg-[#0b1d3a] px-3 text-xs font-semibold text-white transition hover:bg-[#16325c]"
          >
            {isAutoplayPaused ? (
              <>
                <Play aria-hidden="true" className="size-3.5 fill-current" />
                <span>Play</span>
              </>
            ) : (
              <>
                <Pause aria-hidden="true" className="size-3.5" />
                <span>Pause</span>
              </>
            )}
          </button>
        </div>

        <p role="status" aria-live="polite" className="visually-hidden">
          {statusMessage}
        </p>
      </div>
    </section>
  );
}
