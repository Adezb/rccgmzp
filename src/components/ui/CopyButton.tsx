"use client";

import { Check, Copy, XCircle } from "lucide-react";
import * as m from "motion/react-m";
import { useEffect, useRef, useState } from "react";
import { useToast } from "@/components/ui/ToastRegion";

let lastAnnouncement = "";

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

interface CopyButtonProps {
  value: string;
  label: string;
  accessibleName?: string;
  toastMessage?: string;
  className?: string;
}

export function CopyButton({
  value,
  label,
  accessibleName,
  toastMessage,
  className = "",
}: CopyButtonProps) {
  const { showToast } = useToast();
  const [statusState, setStatusState] = useState<"idle" | "copied" | "failed">("idle");
  const [announcement, setAnnouncement] = useState("");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  async function handleCopy() {
    if (timerRef.current) clearTimeout(timerRef.current);
    setStatusState("idle");
    setAnnouncement("");

    let ok = false;
    try {
      await navigator.clipboard.writeText(value);
      ok = true;
    } catch {
      try {
        ok = legacyCopyText(value);
      } catch {
        ok = false;
      }
    }

    let message = ok ? "Copied" : "Copy failed";
    if (message === lastAnnouncement) {
      message += "\u00A0";
    }
    lastAnnouncement = message;

    setStatusState(ok ? "copied" : "failed");
    requestAnimationFrame(() => setAnnouncement(message));

    if (ok) {
      showToast({
        title: toastMessage ?? "Copied to clipboard",
        description: value,
        tone: "success",
      });
    } else {
      showToast({
        title: "Copy failed",
        description: "Please copy the value manually.",
        tone: "error",
      });
    }

    timerRef.current = setTimeout(() => {
      setStatusState("idle");
      setAnnouncement("");
    }, 2200);
  }

  return (
    <span className="relative inline-flex items-center gap-2">
      <m.button
        type="button"
        onClick={handleCopy}
        aria-label={accessibleName}
        data-copied={statusState === "copied" ? "" : undefined}
        data-failed={statusState === "failed" ? "" : undefined}
        whileTap={{ scale: 0.96 }}
        transition={{ type: "spring", stiffness: 500, damping: 28 }}
        className={`inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#0b1d3a]/25 bg-white px-4 py-2 text-sm font-semibold text-[#0b1d3a] transition-colors hover:bg-[#f2eee6] ${className}`.trim()}
      >
        {statusState === "copied" ? (
          <Check aria-hidden="true" className="size-4 text-[#9a7209]" />
        ) : statusState === "failed" ? (
          <XCircle aria-hidden="true" className="size-4 text-[#8b1e2d]" />
        ) : (
          <Copy aria-hidden="true" className="size-4 text-[#16325c]" />
        )}
        <span>{label}</span>
      </m.button>

      <span
        role="status"
        className={`pointer-events-none text-xs font-semibold transition-opacity ${
          announcement ? "opacity-100" : "opacity-0"
        } ${statusState === "failed" ? "text-[#8b1e2d]" : "text-[#9a7209]"}`}
      >
        {announcement}
      </span>
    </span>
  );
}
