"use client";

import { AlertCircle, Check, Music, RefreshCw, Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { normalizeSearchText, normalizeYorubaDisplay } from "@/lib/hymns/text";
import type { HymnPickerOption } from "@/types/database";

const MAX_VISIBLE_OPTIONS = 12;

interface HymnPickerFieldProps {
  hymns: HymnPickerOption[];
  value: number | null;
  onChange: (hymnNumber: number | null) => void;
  error?: string;
  loadError?: string | null;
}

export function HymnPickerField({
  hymns,
  value,
  onChange,
  error,
  loadError = null,
}: HymnPickerFieldProps) {
  const router = useRouter();
  const [isRefreshing, startRefresh] = useTransition();
  const inputId = useId();
  const hintId = useId();
  const listboxId = useId();
  const errorId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const shouldScrollActiveRef = useRef(false);

  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [keyboardNavSeq, setKeyboardNavSeq] = useState(0);

  const selectedHymn = useMemo(() => {
    if (value === null) return null;
    return hymns.find((item) => item.hymn_number === value) ?? null;
  }, [hymns, value]);

  const { visibleMatches, totalMatches } = useMemo(() => {
    const normalized = normalizeSearchText(query);
    if (!normalized) {
      return {
        visibleMatches: hymns.slice(0, MAX_VISIBLE_OPTIONS),
        totalMatches: hymns.length,
      };
    }

    const strippedNum = normalized.replace(/^(hymn|#)\s*/i, "");
    const isNumericQuery = /^\d+$/.test(strippedNum);
    const tokens = normalized.split(" ").filter(Boolean);

    const exactNumberMatches: HymnPickerOption[] = [];
    const prefixNumberMatches: HymnPickerOption[] = [];
    const textMatches: HymnPickerOption[] = [];

    for (const hymn of hymns) {
      const numStr = String(hymn.hymn_number);
      const titleEnNorm = normalizeSearchText(hymn.title_en);
      const titleYoNorm = hymn.title_yo ? normalizeSearchText(hymn.title_yo) : "";
      const haystack = `${numStr} ${titleEnNorm} ${titleYoNorm}`;

      if (isNumericQuery && numStr === strippedNum) {
        exactNumberMatches.push(hymn);
      } else if (isNumericQuery && numStr.startsWith(strippedNum)) {
        prefixNumberMatches.push(hymn);
      } else if (tokens.every((token) => haystack.includes(token))) {
        textMatches.push(hymn);
      }
    }

    const ranked = [
      ...exactNumberMatches,
      ...prefixNumberMatches,
      ...textMatches,
    ];
    return {
      visibleMatches: ranked.slice(0, MAX_VISIBLE_OPTIONS),
      totalMatches: ranked.length,
    };
  }, [hymns, query]);

  const clampedActiveIndex =
    visibleMatches.length > 0
      ? Math.min(activeIndex, visibleMatches.length - 1)
      : -1;

  const activeDescendantId =
    isOpen && clampedActiveIndex >= 0
      ? `${listboxId}-opt-${visibleMatches[clampedActiveIndex]?.hymn_number}`
      : undefined;

  useEffect(() => {
    if (!shouldScrollActiveRef.current) return;
    shouldScrollActiveRef.current = false;
    if (!isOpen || !activeDescendantId) return;
    const activeEl = document.getElementById(activeDescendantId);
    activeEl?.scrollIntoView?.({ block: "nearest" });
  }, [isOpen, activeDescendantId, keyboardNavSeq]);

  function selectHymn(hymnNumber: number) {
    onChange(hymnNumber);
    setQuery("");
    setIsOpen(false);
    setActiveIndex(0);
  }

  function clearSelection() {
    onChange(null);
    setQuery("");
    setActiveIndex(0);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      shouldScrollActiveRef.current = true;
      setKeyboardNavSeq((n) => n + 1);
      if (!isOpen) {
        setIsOpen(true);
        setActiveIndex(0);
        return;
      }
      if (visibleMatches.length > 0) {
        setActiveIndex((prev) => (prev + 1) % visibleMatches.length);
      }
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      shouldScrollActiveRef.current = true;
      setKeyboardNavSeq((n) => n + 1);
      if (!isOpen) {
        setIsOpen(true);
        setActiveIndex(Math.max(0, visibleMatches.length - 1));
        return;
      }
      if (visibleMatches.length > 0) {
        setActiveIndex(
          (prev) => (prev - 1 + visibleMatches.length) % visibleMatches.length
        );
      }
      return;
    }

    if (event.key === "Enter" && isOpen) {
      event.preventDefault();
      if (clampedActiveIndex >= 0 && visibleMatches[clampedActiveIndex]) {
        selectHymn(visibleMatches[clampedActiveIndex].hymn_number);
      }
      return;
    }

    if (event.key === "Escape" && isOpen) {
      event.preventDefault();
      setIsOpen(false);
    }
  }

  const describedBy = error ? `${hintId} ${errorId}` : hintId;

  return (
    <div ref={containerRef} className="flex flex-col gap-2 md:col-span-2">
      <input
        type="hidden"
        name="linked_hymn_number"
        value={value !== null ? String(value) : ""}
      />

      <label htmlFor={inputId} className="text-sm font-semibold text-[#0b1d3a]">
        Attached Hymn (Optional)
      </label>

      <p id={hintId} className="text-xs text-[#64748b]">
        Type a hymn number or title (e.g. 409 or When We Walk) to attach a Sing
        Along card beneath this message.
      </p>

      {loadError ? (
        <div
          role="status"
          data-testid="hymn-picker-load-error"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#c59b27]/55 bg-[#f3e4b2]/25 px-3.5 py-2.5 text-xs text-[#0b1d3a]"
        >
          <div className="flex min-w-0 items-start gap-2">
            <AlertCircle
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-[#9a7209]"
            />
            <p className="leading-relaxed">
              The full hymnal list could not be loaded right now.{" "}
              {value !== null
                ? `Your attached hymn (Hymn ${value}) is preserved — `
                : ""}
              you can still save other edits or retry loading hymns.
            </p>
          </div>
          <button
            type="button"
            disabled={isRefreshing}
            onClick={() => startRefresh(() => router.refresh())}
            className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[#0b1d3a]/25 bg-white px-3 py-1.5 text-xs font-semibold text-[#0b1d3a] transition-colors hover:bg-[#f2eee6] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw
              aria-hidden="true"
              className={`size-3.5 ${isRefreshing ? "animate-spin" : ""}`}
            />
            <span>{isRefreshing ? "Retrying..." : "Retry"}</span>
          </button>
        </div>
      ) : null}

      {value !== null ? (
        <div
          data-testid="selected-hymn-pill"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#c59b27]/55 bg-[#faf9f6] px-3.5 py-2"
        >
          <div className="flex min-w-0 items-center gap-2 text-sm text-[#0b1d3a]">
            <Music
              aria-hidden="true"
              className="size-4 shrink-0 text-[#9a7209]"
            />
            <span className="truncate font-semibold">
              Hymn {value}
              {selectedHymn ? ` — ${selectedHymn.title_en}` : ""}
            </span>
            {selectedHymn?.title_yo ? (
              <span className="hidden truncate text-xs text-[#475569] sm:inline">
                ({normalizeYorubaDisplay(selectedHymn.title_yo)})
              </span>
            ) : null}
            {selectedHymn?.is_published === false ? (
              <span className="shrink-0 rounded-full border border-[#8b1e2d]/30 bg-[#8b1e2d]/10 px-2 py-0.5 text-[11px] font-semibold text-[#8b1e2d]">
                Unpublished
              </span>
            ) : null}
          </div>

          <button
            type="button"
            onClick={clearSelection}
            aria-label="Clear attached hymn"
            className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[#0b1d3a]/20 bg-white px-3 py-1.5 text-xs font-semibold text-[#0b1d3a] transition-colors hover:border-[#8b1e2d]/40 hover:bg-[#8b1e2d]/8 hover:text-[#8b1e2d]"
          >
            <X aria-hidden="true" className="size-3.5" />
            <span>Clear</span>
          </button>
        </div>
      ) : null}

      <div
        className="relative"
        onBlur={(event) => {
          if (
            event.relatedTarget &&
            containerRef.current?.contains(event.relatedTarget as Node)
          ) {
            return;
          }
          setIsOpen(false);
        }}
      >
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[#475569]"
        />
        <input
          id={inputId}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-activedescendant={activeDescendantId}
          aria-describedby={describedBy}
          aria-invalid={error ? true : undefined}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="search"
          value={query}
          placeholder={
            hymns.length > 0
              ? value !== null
                ? "Search to change attached hymn..."
                : "Search hymns by number or title (e.g. 409 or When We Walk)..."
              : loadError
                ? "Hymnal list unavailable — use Retry above"
                : "No published hymns available yet"
          }
          onFocus={() => {
            if (hymns.length > 0) setIsOpen(true);
          }}
          onChange={(event) => {
            setQuery(event.target.value);
            setIsOpen(true);
            setActiveIndex(0);
          }}
          onKeyDown={handleKeyDown}
          className="min-h-12 w-full rounded-lg border border-[#475569] bg-white py-2.5 pr-4 pl-10 text-base text-[#0b1d3a] placeholder:text-[#64748b]"
        />

        {isOpen && hymns.length > 0 ? (
          <div className="absolute right-0 left-0 z-30 mt-1.5 overflow-hidden rounded-xl border border-[#0b1d3a]/20 bg-white shadow-lg">
            {visibleMatches.length === 0 ? (
              <p className="px-4 py-3 text-sm text-[#475569]">
                No matching hymns found for &ldquo;{query.trim()}&rdquo;.
              </p>
            ) : (
              <ul
                id={listboxId}
                role="listbox"
                aria-label="Matching hymns"
                className="max-h-72 divide-y divide-[#0b1d3a]/8 overflow-y-auto overscroll-contain"
              >
                {visibleMatches.map((hymn, index) => {
                  const isActive = index === clampedActiveIndex;
                  const isSelected = value === hymn.hymn_number;
                  return (
                    <li
                      key={hymn.hymn_number}
                      id={`${listboxId}-opt-${hymn.hymn_number}`}
                      role="option"
                      aria-selected={isSelected}
                      onMouseDown={(event) => event.preventDefault()}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => selectHymn(hymn.hymn_number)}
                      className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 px-4 py-2.5 text-sm transition-colors ${
                        isActive
                          ? "bg-[#f3e4b2]/45 text-[#0b1d3a]"
                          : "bg-white text-[#0b1d3a] hover:bg-[#faf9f6]"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <p
                          className={`truncate ${
                            isSelected || isActive
                              ? "font-bold"
                              : "font-medium"
                          }`}
                        >
                          <span className="tabular-nums text-[#9a7209]">
                            Hymn {hymn.hymn_number}
                          </span>{" "}
                          — {hymn.title_en}
                        </p>
                        {hymn.title_yo ? (
                          <p className="truncate text-xs text-[#475569]">
                            {normalizeYorubaDisplay(hymn.title_yo)}
                          </p>
                        ) : null}
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {hymn.is_published === false ? (
                          <span className="rounded-full bg-[#8b1e2d]/10 px-2 py-0.5 text-[10px] font-semibold text-[#8b1e2d]">
                            Unpublished
                          </span>
                        ) : null}
                        {isSelected ? (
                          <Check
                            aria-hidden="true"
                            className="size-4 text-[#0b1d3a]"
                          />
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {totalMatches > MAX_VISIBLE_OPTIONS ? (
              <p className="border-t border-[#0b1d3a]/10 bg-[#faf9f6] px-4 py-2 text-xs text-[#475569]">
                Showing first {MAX_VISIBLE_OPTIONS} of {totalMatches} hymns —
                type a number or more words to narrow results.
              </p>
            ) : null}
          </div>
        ) : null}
      </div>

      {error ? (
        <p id={errorId} role="alert" className="text-xs font-medium text-[#8b1e2d]">
          {error}
        </p>
      ) : null}
    </div>
  );
}
