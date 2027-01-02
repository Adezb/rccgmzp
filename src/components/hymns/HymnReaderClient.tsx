"use client";

import {
  ArrowLeft,
  BookOpen,
  Languages,
  Minus,
  Plus,
  Share2,
  WifiOff,
} from "lucide-react";
import { useEffect, useState } from "react";
import { BookmarkButton } from "@/components/engagement/BookmarkButton";
import { Badge } from "@/components/ui/Badge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import {
  buildWhatsAppShareUrl,
  normalizeYorubaDisplay,
} from "@/lib/hymns/text";
import { getOfflineHymnByNumber } from "@/lib/offline/hymns-db";
import { reconcileLegacyHymnBookmarks } from "@/lib/study/hymn-bookmark-bridge";
import type { HymnPublicRecord, ProjectionLanguage } from "@/types/database";

const FONT_STEP_REMS = [1, 1.1875, 1.375, 1.625] as const;
const FONT_STEP_LABELS = ["Standard", "Medium", "Large", "Extra Large"] as const;
const FONT_STEP_KEY = "mzp_hymn_font_step_v1";
const LANG_PREF_KEY = "mzp_hymn_lang_v1";

interface HymnReaderClientProps {
  hymnNumber: number;
  initialHymn: HymnPublicRecord | null;
  onBackToCatalog?: () => void;
  backLabel?: string;
}

export function HymnReaderClient({
  hymnNumber,
  initialHymn,
  onBackToCatalog,
  backLabel = "Back to Hymnal",
}: HymnReaderClientProps) {
  const [hymn, setHymn] = useState<HymnPublicRecord | null>(initialHymn);
  const [loadingOffline, setLoadingOffline] = useState(!initialHymn);
  const [language, setLanguage] = useState<ProjectionLanguage>("en");
  const [fontStep, setFontStep] = useState<number>(1);
  const [isOffline, setIsOffline] = useState(false);
  const [shareOrigin, setShareOrigin] = useState("https://rccgmzp.com");

  useEffect(() => {
    setHymn(initialHymn);
    setLoadingOffline(!initialHymn);
  }, [hymnNumber, initialHymn]);

  useEffect(() => {
    let active = true;

    if (typeof window !== "undefined") {
      setIsOffline(!window.navigator.onLine);
      setShareOrigin(window.location.origin);

      try {
        const savedStep = Number(window.localStorage.getItem(FONT_STEP_KEY));
        if (
          Number.isInteger(savedStep) &&
          savedStep >= 0 &&
          savedStep < FONT_STEP_REMS.length
        ) {
          setFontStep(savedStep);
        }
        const savedLang = window.localStorage.getItem(LANG_PREF_KEY);
        if (savedLang === "yo" || savedLang === "en") {
          setLanguage(savedLang);
        }
      } catch {
        // Ignore storage access errors.
      }
    }

    async function hydrateFromIndexedDb() {
      let offlineHymn: HymnPublicRecord | null = null;
      try {
        offlineHymn = await getOfflineHymnByNumber(hymnNumber);
        const lookupMap = new Map<number, HymnPublicRecord>();
        if (initialHymn) lookupMap.set(initialHymn.hymn_number, initialHymn);
        if (offlineHymn) lookupMap.set(offlineHymn.hymn_number, offlineHymn);
        try {
          await reconcileLegacyHymnBookmarks(lookupMap);
        } catch {
          // Non-fatal: bookmark migration must never block offline hymn display.
        }
      } finally {
        if (active) {
          if (!initialHymn && offlineHymn) {
            setHymn(offlineHymn);
          }
          setLoadingOffline(false);
        }
      }
    }

    void hydrateFromIndexedDb();

    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      active = false;
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [hymnNumber, initialHymn]);

  const hasYoruba = Boolean(
    hymn?.title_yo && hymn?.stanzas_yo && hymn.stanzas_yo.length > 0
  );
  const activeLanguage: ProjectionLanguage =
    language === "yo" && hasYoruba ? "yo" : "en";

  function handleLanguageChange(nextLang: ProjectionLanguage) {
    if (nextLang === "yo" && !hasYoruba) return;
    setLanguage(nextLang);
    try {
      window.localStorage.setItem(LANG_PREF_KEY, nextLang);
    } catch {
      // Ignore storage access errors.
    }
  }

  function handleFontStepChange(delta: -1 | 1) {
    setFontStep((prev) => {
      const next = Math.min(
        FONT_STEP_REMS.length - 1,
        Math.max(0, prev + delta)
      );
      try {
        window.localStorage.setItem(FONT_STEP_KEY, String(next));
      } catch {
        // Ignore storage access errors.
      }
      return next;
    });
  }

  const backControl = onBackToCatalog ? (
    <Button variant="secondary" size="md" onClick={onBackToCatalog}>
      <ArrowLeft aria-hidden="true" className="size-4" />
      <span>{backLabel}</span>
    </Button>
  ) : (
    <ButtonLink href="/hymns" variant="secondary" size="md">
      <ArrowLeft aria-hidden="true" className="size-4" />
      <span>{backLabel}</span>
    </ButtonLink>
  );

  if (!hymn) {
    return (
      <section className="mx-auto max-w-2xl px-4 py-12 sm:px-6 sm:py-16">
        <Card className="space-y-4 p-8 text-center">
          <h1 className="font-display text-3xl font-bold text-[#0b1d3a]">
            {loadingOffline
              ? `Loading Hymn #${hymnNumber}...`
              : `Hymn #${hymnNumber} Not Found`}
          </h1>
          <p className="text-sm text-[#475569]">
            {loadingOffline
              ? "Checking your offline hymnal library..."
              : "This hymn is not yet published or synced to your device."}
          </p>
          <div className="flex justify-center pt-2">{backControl}</div>
        </Card>
      </section>
    );
  }

  const rawTitle =
    activeLanguage === "yo" && hymn.title_yo ? hymn.title_yo : hymn.title_en;
  const displayTitle =
    activeLanguage === "yo" ? normalizeYorubaDisplay(rawTitle) : rawTitle;
  const displayStanzas =
    activeLanguage === "yo" && hymn.stanzas_yo
      ? hymn.stanzas_yo
      : hymn.stanzas_en;
  const displayChorus =
    activeLanguage === "yo" ? hymn.chorus_yo : hymn.chorus_en;

  const whatsappUrl = buildWhatsAppShareUrl({
    hymnNumber: hymn.hymn_number,
    titleEn: hymn.title_en,
    titleYo: hymn.title_yo,
    siteUrl: shareOrigin,
  });

  const bodyFontRem = FONT_STEP_REMS[fontStep];

  return (
    <article className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6 sm:py-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {backControl}

        {isOffline ? (
          <Badge tone="gold" icon={<WifiOff className="size-3.5" />}>
            Reading Offline
          </Badge>
        ) : null}
      </div>

      <Card className="space-y-6 border-[#0b1d3a]/15 p-5 sm:p-8">
        <header className="space-y-4 border-b border-[#0b1d3a]/12 pb-6">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="navy" icon={<BookOpen className="size-3.5" />}>
              RCCG Hymn #{hymn.hymn_number}
            </Badge>
            {hymn.category ? (
              <Badge tone="gold">{hymn.category}</Badge>
            ) : null}
            {hasYoruba ? (
              <Badge tone="neutral">Bilingual (EN / YO)</Badge>
            ) : (
              <Badge tone="neutral">English Only</Badge>
            )}
          </div>

          <h1 className="font-display text-3xl font-bold tracking-tight text-[#0b1d3a] sm:text-4xl">
            {displayTitle}
          </h1>

          {hymn.title_yo && activeLanguage === "en" ? (
            <p className="text-sm font-medium text-[#475569]">
              Yoruba:{" "}
              <span className="text-[#16325c]">
                {normalizeYorubaDisplay(hymn.title_yo)}
              </span>
            </p>
          ) : null}

          {hymn.author || hymn.tune ? (
            <p className="text-xs font-medium text-[#475569]">
              {hymn.author ? `Words: ${hymn.author}` : ""}
              {hymn.author && hymn.tune ? " · " : ""}
              {hymn.tune ? `Tune: ${hymn.tune}` : ""}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            {/* EN / YO Switcher */}
            <div
              role="group"
              aria-label="Hymn language"
              className="inline-flex rounded-xl border border-[#0b1d3a]/20 bg-[#faf9f6] p-1"
            >
              <button
                type="button"
                aria-pressed={activeLanguage === "en"}
                onClick={() => handleLanguageChange("en")}
                className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-semibold transition ${
                  activeLanguage === "en"
                    ? "bg-[#0b1d3a] text-[#f3e4b2] shadow-xs"
                    : "text-[#0b1d3a] hover:bg-white"
                }`}
              >
                <Languages aria-hidden="true" className="size-4" />
                <span>English</span>
              </button>

              <button
                type="button"
                disabled={!hasYoruba}
                aria-pressed={activeLanguage === "yo"}
                onClick={() => handleLanguageChange("yo")}
                title={
                  hasYoruba
                    ? "Switch to Yoruba lyrics"
                    : "Yoruba lyrics coming soon for this hymn"
                }
                className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-semibold transition ${
                  activeLanguage === "yo"
                    ? "bg-[#0b1d3a] text-[#f3e4b2] shadow-xs"
                    : hasYoruba
                      ? "text-[#0b1d3a] hover:bg-white"
                      : "cursor-not-allowed text-[#64748b] opacity-65"
                }`}
              >
                <span>Yorùbá</span>
                {!hasYoruba ? (
                  <span className="rounded-full bg-[#e2e8f0] px-2 py-0.5 text-[10px] font-semibold text-[#475569]">
                    Coming soon
                  </span>
                ) : null}
              </button>
            </div>

            {/* Reader Controls: Font Size + Bookmark + WhatsApp */}
            <div className="flex flex-wrap items-center gap-2">
              <div
                role="group"
                aria-label="Text size"
                className="inline-flex items-center rounded-xl border border-[#0b1d3a]/20 bg-[#faf9f6] p-1"
              >
                <button
                  type="button"
                  onClick={() => handleFontStepChange(-1)}
                  disabled={fontStep === 0}
                  aria-label="Decrease text size"
                  className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg text-sm font-bold text-[#0b1d3a] hover:bg-white disabled:opacity-40"
                >
                  <Minus aria-hidden="true" className="size-4" />
                  <span className="sr-only">A-</span>
                </button>
                <span className="px-2 text-xs font-semibold text-[#475569]">
                  {FONT_STEP_LABELS[fontStep]}
                </span>
                <button
                  type="button"
                  onClick={() => handleFontStepChange(1)}
                  disabled={fontStep === FONT_STEP_REMS.length - 1}
                  aria-label="Increase text size"
                  className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg text-sm font-bold text-[#0b1d3a] hover:bg-white disabled:opacity-40"
                >
                  <Plus aria-hidden="true" className="size-4" />
                  <span className="sr-only">A+</span>
                </button>
              </div>

              <BookmarkButton
                kind="hymn"
                slugOrNumber={String(hymn.hymn_number)}
                title={hymn.title_en}
                subtitle={`Hymn #${hymn.hymn_number}${
                  hymn.author
                    ? ` · ${hymn.author}`
                    : hymn.title_yo
                      ? ` · ${normalizeYorubaDisplay(hymn.title_yo)}`
                      : ""
                }`}
                href={`/hymns/${hymn.hymn_number}`}
                variant="toolbar"
              />

              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#15803d]/30 bg-[#15803d] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#166534]"
              >
                <Share2 aria-hidden="true" className="size-4" />
                <span>Share to WhatsApp</span>
              </a>
            </div>
          </div>
        </header>

        {/* Hymn Lyrics Body */}
        <div
          style={{ fontSize: `${bodyFontRem}rem` }}
          className="space-y-8 leading-[1.75] text-[#0b1d3a]"
        >
          {displayStanzas.map((stanza, index) => (
            <div key={stanza.number} className="space-y-6">
              <section
                aria-label={`Verse ${stanza.number}`}
                className="space-y-2"
              >
                <p className="text-xs font-bold tracking-[0.14em] text-[#9a7209] uppercase">
                  Verse {stanza.number}
                </p>
                <div className="space-y-1.5 font-medium">
                  {stanza.lines.map((line, lineIdx) => (
                    <p key={lineIdx}>
                      {activeLanguage === "yo"
                        ? normalizeYorubaDisplay(line)
                        : line}
                    </p>
                  ))}
                </div>
              </section>

              {displayChorus && displayChorus.length > 0 && index === 0 ? (
                <section
                  aria-label="Chorus"
                  className="rounded-xl border-s-4 border-[#c59b27] bg-[#faf9f6] p-4 sm:p-5"
                >
                  <p className="mb-2 text-xs font-bold tracking-[0.14em] text-[#9a7209] uppercase">
                    Chorus
                  </p>
                  <div className="space-y-1.5 font-semibold italic text-[#16325c]">
                    {displayChorus.map((line, lineIdx) => (
                      <p key={lineIdx}>
                        {activeLanguage === "yo"
                          ? normalizeYorubaDisplay(line)
                          : line}
                      </p>
                    ))}
                  </div>
                </section>
              ) : null}
            </div>
          ))}
        </div>
      </Card>
    </article>
  );
}
