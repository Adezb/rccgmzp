"use client";

import {
  Check,
  ExternalLink,
  Link2,
  MessageCircle,
  Share2,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { buttonClasses } from "@/components/ui/Button";

const DEFAULT_ORIGIN = "https://rccgmzp.com";
const SHARE_PATH = "/testimonies#share-testimony";
const SHARE_TITLE = "Share Your Testimony — RCCG Mount Zion Parish";
const SHARE_TEXT =
  "Rejoice with us! Share your testimony of God's faithfulness at RCCG Mount Zion Parish:";

function legacyCopyText(text: string): boolean {
  const field = document.createElement("textarea");
  field.value = text;
  field.setAttribute("readonly", "");
  field.style.cssText = "position:fixed;inset-block-start:0;opacity:0";
  document.body.append(field);
  field.select();
  try {
    return document.execCommand("copy");
  } finally {
    field.remove();
  }
}

export function ShareTestimonyButton() {
  const popoverId = useId();
  const manualCopyInputId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "failed">(
    "idle"
  );
  const [manualCopyUrl, setManualCopyUrl] = useState<string | null>(null);
  const [shareUrl, setShareUrl] = useState(`${DEFAULT_ORIGIN}${SHARE_PATH}`);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const manualCopyInputRef = useRef<HTMLInputElement | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyGenerationRef = useRef(0);

  const closePopover = useCallback(() => {
    copyGenerationRef.current += 1;
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
    setIsOpen(false);
    setCopyStatus("idle");
    setManualCopyUrl(null);
  }, []);

  useEffect(() => {
    setShareUrl(`${window.location.origin}${SHARE_PATH}`);
  }, []);

  useEffect(() => {
    return () => {
      copyGenerationRef.current += 1;
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    function handlePointerDown(event: PointerEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        closePopover();
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        closePopover();
        triggerRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, closePopover]);

  async function handleShareClick() {
    const currentUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}${SHARE_PATH}`
        : shareUrl;

    const isTouchMobile =
      typeof window !== "undefined" &&
      (window.matchMedia("(pointer: coarse)").matches ||
        (navigator.maxTouchPoints > 0 &&
          window.matchMedia("(max-width: 1023px)").matches));

    if (
      isTouchMobile &&
      typeof navigator !== "undefined" &&
      typeof navigator.share === "function"
    ) {
      try {
        await navigator.share({
          title: SHARE_TITLE,
          text: SHARE_TEXT,
          url: currentUrl,
        });
        return;
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          return;
        }
      }
    }

    if (isOpen) {
      closePopover();
    } else {
      setIsOpen(true);
    }
  }

  async function handleCopyLink() {
    const generation = ++copyGenerationRef.current;
    const currentUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}${SHARE_PATH}`
        : shareUrl;

    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }

    let ok = false;
    try {
      await navigator.clipboard.writeText(currentUrl);
      ok = true;
    } catch {
      if (copyGenerationRef.current !== generation) return;
      try {
        ok = legacyCopyText(currentUrl);
      } catch {
        ok = false;
      }
    }

    if (copyGenerationRef.current !== generation) return;

    if (!ok) {
      setCopyStatus("failed");
      setManualCopyUrl(currentUrl);
      requestAnimationFrame(() => {
        if (copyGenerationRef.current !== generation) return;
        manualCopyInputRef.current?.focus();
        manualCopyInputRef.current?.select();
      });
      return;
    }

    setManualCopyUrl(null);
    setCopyStatus("copied");
    copyTimerRef.current = setTimeout(() => {
      if (copyGenerationRef.current !== generation) return;
      setCopyStatus("idle");
      copyTimerRef.current = null;
    }, 2000);
  }

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(
    `${SHARE_TEXT} ${shareUrl}`
  )}`;
  const facebookUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
    shareUrl
  )}`;
  const xUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(
    SHARE_TEXT
  )}&url=${encodeURIComponent(shareUrl)}`;

  const itemClass =
    "flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-start text-sm font-semibold text-[#0b1d3a] transition-colors hover:bg-[#f2eee6]";

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        ref={triggerRef}
        type="button"
        onClick={handleShareClick}
        aria-expanded={isOpen}
        aria-controls={popoverId}
        className={buttonClasses("gold", "lg")}
      >
        <Share2 aria-hidden="true" className="size-4 shrink-0" />
        <span>Share Testimony Link</span>
      </button>

      {isOpen ? (
        <div
          id={popoverId}
          role="group"
          aria-label="Share testimony link"
          className="absolute start-0 top-full z-40 mt-2 w-64 max-w-[calc(100vw-2rem)] rounded-xl border border-[#c59b27]/45 bg-white p-2 text-[#0b1d3a] shadow-2xl ring-1 ring-[#0b1d3a]/10"
        >
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={closePopover}
            className={itemClass}
          >
            <MessageCircle
              aria-hidden="true"
              className="size-4 shrink-0 text-[#16325c]"
            />
            <span>WhatsApp</span>
          </a>

          <a
            href={facebookUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={closePopover}
            className={itemClass}
          >
            <ExternalLink
              aria-hidden="true"
              className="size-4 shrink-0 text-[#16325c]"
            />
            <span>Facebook</span>
          </a>

          <a
            href={xUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={closePopover}
            className={itemClass}
          >
            <ExternalLink
              aria-hidden="true"
              className="size-4 shrink-0 text-[#16325c]"
            />
            <span>X</span>
          </a>

          <div className="my-1 border-t border-[#0b1d3a]/10" />

          <button
            type="button"
            onClick={handleCopyLink}
            className={`${itemClass} cursor-pointer`}
          >
            {copyStatus === "copied" ? (
              <Check
                aria-hidden="true"
                className="size-4 shrink-0 text-[#9a7209]"
              />
            ) : copyStatus === "failed" ? (
              <XCircle
                aria-hidden="true"
                className="size-4 shrink-0 text-[#8b1e2d]"
              />
            ) : (
              <Link2
                aria-hidden="true"
                className="size-4 shrink-0 text-[#16325c]"
              />
            )}
            <span>
              {copyStatus === "copied"
                ? "Link copied!"
                : copyStatus === "failed"
                  ? "Copy failed"
                  : "Copy Link"}
            </span>
          </button>

          {copyStatus === "failed" && manualCopyUrl ? (
            <div className="mt-2 space-y-1.5 rounded-lg border border-[#8b1e2d]/30 bg-[#fff5f6] p-2.5 text-xs text-[#721623]">
              <label
                htmlFor={manualCopyInputId}
                className="block font-semibold"
              >
                Could not copy automatically. Select and copy the link below:
              </label>
              <input
                ref={manualCopyInputRef}
                id={manualCopyInputId}
                type="text"
                readOnly
                value={manualCopyUrl}
                onFocus={(e) => e.currentTarget.select()}
                onClick={(e) => e.currentTarget.select()}
                className="min-h-10 w-full rounded-md border border-[#8b1e2d]/35 bg-white px-2.5 py-1.5 font-mono text-base text-[#0b1d3a] select-all sm:text-xs"
              />
            </div>
          ) : null}

          <span role="status" aria-live="polite" className="visually-hidden">
            {copyStatus === "copied" ? "Link copied!" : ""}
          </span>
          <span role="alert" className="visually-hidden">
            {copyStatus === "failed"
              ? "Copy failed. Select and copy the link manually below."
              : ""}
          </span>
        </div>
      ) : null}
    </div>
  );
}
