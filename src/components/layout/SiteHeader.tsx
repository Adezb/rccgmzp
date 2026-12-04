"use client";

import { Heart, Menu, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

const NAV_ITEMS = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About" },
  { href: "/departments", label: "Departments" },
  { href: "/sermons", label: "Sermons" },
  { href: "/events", label: "Events" },
  { href: "/testimonies", label: "Testimonies" },
  { href: "/prayer-request", label: "Prayer Request" },
  { href: "/contact", label: "Contact" },
] as const;

function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function SiteHeader() {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);

  const drawerRef = useRef<HTMLDialogElement | null>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = useRef<HTMLElement | null>(null);
  const isOpeningRef = useRef(false);
  const hasSettledOpenRef = useRef(false);
  const openSettleTimerRef = useRef<number | null>(null);
  const closeFallbackTimerRef = useRef<number | null>(null);

  const clearDrawerTimers = useCallback(() => {
    if (openSettleTimerRef.current !== null) {
      window.clearTimeout(openSettleTimerRef.current);
      openSettleTimerRef.current = null;
    }
    if (closeFallbackTimerRef.current !== null) {
      window.clearTimeout(closeFallbackTimerRef.current);
      closeFallbackTimerRef.current = null;
    }
  }, []);

  const closeDrawer = useCallback(() => {
    clearDrawerTimers();
    isOpeningRef.current = false;

    const dialog = drawerRef.current;
    const scroller = scrollerRef.current;
    if (!dialog?.open) return;

    if (
      prefersReducedMotion() ||
      !scroller ||
      !hasSettledOpenRef.current
    ) {
      dialog.close();
      return;
    }

    scroller.scrollTo({ left: scroller.offsetWidth, behavior: "smooth" });
    closeFallbackTimerRef.current = window.setTimeout(() => {
      closeFallbackTimerRef.current = null;
      if (dialog.open && !isOpeningRef.current) {
        dialog.close();
      }
    }, 350);
  }, [clearDrawerTimers]);

  const openDrawer = useCallback(async () => {
    const dialog = drawerRef.current;
    const scroller = scrollerRef.current;
    if (!dialog || !scroller) return;

    clearDrawerTimers();
    isOpeningRef.current = true;
    hasSettledOpenRef.current = false;

    if (!dialog.open) {
      dialog.showModal();
    }

    if (prefersReducedMotion()) {
      scroller.scrollTo({ left: 0, behavior: "instant" as ScrollBehavior });
      setIsOpen(true);
      openSettleTimerRef.current = window.setTimeout(() => {
        openSettleTimerRef.current = null;
        if (dialog.open) {
          isOpeningRef.current = false;
          hasSettledOpenRef.current = true;
        }
      }, 60);
      return;
    }

    if (!CSS.supports("scroll-initial-target", "nearest")) {
      scroller.scrollTo({
        left: scroller.offsetWidth,
        behavior: "instant" as ScrollBehavior,
      });
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      );
      if (!dialog.open) {
        isOpeningRef.current = false;
        return;
      }
    }

    scroller.scrollTo({ left: 0, behavior: "smooth" });
    setIsOpen(true);

    // Guarantee open state settles cleanly even if smooth scroll timing varies
    openSettleTimerRef.current = window.setTimeout(() => {
      openSettleTimerRef.current = null;
      if (dialog.open) {
        isOpeningRef.current = false;
        hasSettledOpenRef.current = true;
      }
    }, 450);
  }, [clearDrawerTimers]);

  useEffect(() => {
    const dialog = drawerRef.current;
    const scroller = scrollerRef.current;
    const sheet = sheetRef.current;
    if (!dialog || !scroller || !sheet) return;

    const visibleThreshold = 1 / Math.max(window.innerWidth, 320);

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1);
        if (!entry || !dialog.open) return;

        if (entry.intersectionRatio >= 0.95) {
          isOpeningRef.current = false;
          hasSettledOpenRef.current = true;
          setIsOpen(true);
        } else if (
          entry.intersectionRatio < visibleThreshold &&
          hasSettledOpenRef.current &&
          !isOpeningRef.current
        ) {
          dialog.close();
        }
      },
      { root: dialog, threshold: [visibleThreshold, 0.95, 1] }
    );
    observer.observe(sheet);

    const handleCancel = (event: Event) => {
      if (event.cancelable) {
        event.preventDefault();
        closeDrawer();
      }
    };

    const handleClose = () => {
      clearDrawerTimers();
      isOpeningRef.current = false;
      hasSettledOpenRef.current = false;
      setIsOpen(false);
    };

    dialog.addEventListener("cancel", handleCancel);
    dialog.addEventListener("close", handleClose);

    let handleScroll: (() => void) | null = null;
    if (!CSS.supports("animation-timeline: scroll()")) {
      handleScroll = () => {
        const width = sheet.offsetWidth || 1;
        const ratio = Math.max(0, Math.min(1, 1 - scroller.scrollLeft / width));
        dialog.style.setProperty("--drawer-backdrop", ratio.toFixed(3));
      };
      scroller.addEventListener("scroll", handleScroll, { passive: true });
    }

    return () => {
      clearDrawerTimers();
      observer.disconnect();
      dialog.removeEventListener("cancel", handleCancel);
      dialog.removeEventListener("close", handleClose);
      if (handleScroll) {
        scroller.removeEventListener("scroll", handleScroll);
      }
    };
  }, [clearDrawerTimers, closeDrawer]);

  useEffect(() => {
    clearDrawerTimers();
    isOpeningRef.current = false;
    hasSettledOpenRef.current = false;
    if (drawerRef.current?.open) {
      drawerRef.current.close();
    }
  }, [pathname, clearDrawerTimers]);

  const giveActive = isActivePath(pathname, "/give");

  return (
    <>
      <a href="#main-content" className="visually-hidden skip-link">
        Skip to main content
      </a>

      <header className="sticky top-0 z-30 border-b border-[#c59b27]/30 bg-[#0b1d3a]/95 text-white backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6 xl:gap-4">
          <Link
            href="/"
            className="flex min-h-11 shrink-0 items-center gap-2.5 rounded-lg pr-1 text-white transition hover:text-[#f3e4b2] xl:gap-3"
          >
            <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-white p-0.5 shadow-sm ring-2 ring-[#c59b27]/75 xl:size-11">
              <Image
                src="/images/rccg-site-icon.png"
                alt=""
                width={300}
                height={300}
                priority
                className="size-full rounded-full object-contain"
              />
            </span>
            <span className="flex flex-col leading-tight whitespace-nowrap">
              <span className="font-display text-base font-bold tracking-wide text-white xl:text-xl">
                RCCG Mount Zion Parish
              </span>
              <span className="text-[0.65rem] font-semibold tracking-[0.12em] text-[#f3e4b2] uppercase xl:text-[0.7rem]">
                Area 15 · Zone 3 · LP 44
              </span>
            </span>
          </Link>

          <nav
            aria-label="Primary"
            className="hidden items-center gap-2 lg:flex xl:gap-3"
          >
            <ul className="flex items-center gap-0.5 xl:gap-1">
              {NAV_ITEMS.map((item) => {
                const active = isActivePath(pathname, item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={`inline-flex min-h-10 items-center whitespace-nowrap rounded-md px-1.5 py-2 text-xs transition-colors xl:px-2.5 xl:text-sm ${
                        active
                          ? "mzp-nav-active border-b-2 border-[#c59b27] bg-white/10 font-bold text-[#f3e4b2]"
                          : "font-medium text-white/90 hover:bg-white/10 hover:text-white"
                      }`}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>

            <Link
              href="/give"
              aria-current={giveActive ? "page" : undefined}
              className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#c59b27] px-3 py-2 text-xs font-bold text-[#0b1d3a] shadow-sm transition hover:bg-[#d8b03c] xl:gap-2 xl:px-4 xl:text-sm ${
                giveActive
                  ? "ring-2 ring-[#f3e4b2] ring-offset-2 ring-offset-[#0b1d3a]"
                  : ""
              }`.trim()}
            >
              <Heart aria-hidden="true" className="size-3.5 shrink-0 xl:size-4" />
              <span>Give Online</span>
            </Link>
          </nav>

          <div className="flex items-center gap-2 lg:hidden">
            <button
              type="button"
              onClick={openDrawer}
              aria-label="Open menu"
              aria-expanded={isOpen}
              aria-controls="mobile-nav-drawer"
              className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg border border-[#c59b27]/45 bg-[#16325c] px-3 py-2 text-sm font-semibold text-white hover:bg-[#1e4278]"
            >
              <Menu aria-hidden="true" className="size-5 text-[#f3e4b2]" />
              <span>Menu</span>
            </button>
          </div>
        </div>
      </header>

      <dialog
        ref={drawerRef}
        id="mobile-nav-drawer"
        className="mzp-drawer"
        aria-label="Navigation menu"
        onClick={(event) => {
          if (!sheetRef.current?.contains(event.target as Node)) {
            closeDrawer();
          }
        }}
      >
        <div ref={scrollerRef} className="mzp-drawer-scroller">
          <nav
            ref={sheetRef}
            aria-label="Mobile menu"
            className="mzp-drawer-sheet p-5"
          >
            <div className="flex items-center justify-between gap-3 border-b border-white/15 pb-4">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-white p-0.5 shadow-sm ring-2 ring-[#c59b27]/75">
                  <Image
                    src="/images/rccg-site-icon.png"
                    alt=""
                    width={300}
                    height={300}
                    className="size-full rounded-full object-contain"
                  />
                </span>
                <div className="flex flex-col leading-tight">
                  <p className="font-display text-lg font-bold text-white">
                    RCCG Mount Zion Parish
                  </p>
                  <p className="text-[0.65rem] font-semibold tracking-[0.12em] text-[#f3e4b2] uppercase">
                    Area 15 · Zone 3 · LP 44
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeDrawer}
                aria-label="Close menu"
                autoFocus
                className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg border border-white/25 bg-[#16325c] text-white hover:bg-[#1e4278]"
              >
                <X aria-hidden="true" className="size-5" />
              </button>
            </div>

            <ul className="my-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const active = isActivePath(pathname, item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={`flex min-h-12 items-center justify-between rounded-lg px-3.5 py-2.5 text-base transition-colors ${
                        active
                          ? "mzp-nav-active border-s-4 border-[#c59b27] bg-white/12 font-bold text-[#f3e4b2]"
                          : "font-medium text-white/90 hover:bg-white/10"
                      }`}
                    >
                      <span>{item.label}</span>
                      {active ? (
                        <span className="text-xs font-semibold uppercase text-[#f3e4b2]">
                          Current
                        </span>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>

            <div className="border-t border-white/15 pt-4">
              <Link
                href="/give"
                aria-current={giveActive ? "page" : undefined}
                className={`inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#c59b27] px-4 py-2.5 text-sm font-bold text-[#0b1d3a] shadow-sm transition hover:bg-[#d8b03c] ${
                  giveActive ? "ring-2 ring-[#f3e4b2]" : ""
                }`.trim()}
              >
                <Heart aria-hidden="true" className="size-4" />
                <span>Give Online</span>
              </Link>
            </div>
          </nav>
        </div>
      </dialog>
    </>
  );
}
