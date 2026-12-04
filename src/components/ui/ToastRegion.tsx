"use client";

import { CheckCircle2, Info, TriangleAlert, X } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

type ToastTone = "success" | "info" | "error";

export interface ToastInput {
  title: string;
  description?: string;
  tone?: ToastTone;
}

interface ToastItem extends ToastInput {
  id: string;
  tone: ToastTone;
}

interface ToastContextValue {
  showToast: (input: ToastInput) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within a ToastProvider.");
  }
  return ctx;
}

const TONE_STYLES: Record<ToastTone, string> = {
  success: "border-[#0b1d3a]/20 bg-white text-[#0b1d3a]",
  info: "border-[#9a7209]/35 bg-white text-[#0b1d3a]",
  error: "border-[#8b1e2d]/40 bg-[#fff5f6] text-[#721623]",
};

function ToastIcon({ tone }: { tone: ToastTone }) {
  if (tone === "success") {
    return <CheckCircle2 aria-hidden="true" className="size-5 shrink-0 text-[#9a7209]" />;
  }
  if (tone === "error") {
    return <TriangleAlert aria-hidden="true" className="size-5 shrink-0 text-[#8b1e2d]" />;
  }
  return <Info aria-hidden="true" className="size-5 shrink-0 text-[#16325c]" />;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [supportsPopover, setSupportsPopover] = useState(false);
  const regionRef = useRef<HTMLElement | null>(null);
  const focusInsideRef = useRef(false);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const dismissToast = useCallback((id: string) => {
    const existing = timersRef.current.get(id);
    if (existing) {
      clearTimeout(existing);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const scheduleDismiss = useCallback(
    (id: string) => {
      const existing = timersRef.current.get(id);
      if (existing) clearTimeout(existing);
      const timer = setTimeout(() => {
        if (focusInsideRef.current) {
          scheduleDismiss(id);
          return;
        }
        dismissToast(id);
      }, 4500);
      timersRef.current.set(id, timer);
    },
    [dismissToast]
  );

  const showToast = useCallback(
    (input: ToastInput) => {
      const id =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const item: ToastItem = {
        id,
        title: input.title,
        description: input.description,
        tone: input.tone ?? "info",
      };
      setToasts((prev) => [...prev.slice(-2), item]);
      scheduleDismiss(id);
    },
    [scheduleDismiss]
  );

  useEffect(() => {
    const el = regionRef.current;
    if (!el) return;
    const supported =
      typeof HTMLElement !== "undefined" &&
      Object.hasOwn(HTMLElement.prototype, "popover");
    setSupportsPopover(supported);
    if (supported) {
      el.setAttribute("popover", "manual");
    }
  }, []);

  useEffect(() => {
    const el = regionRef.current as (HTMLElement & {
      showPopover?: () => void;
      hidePopover?: () => void;
    }) | null;
    if (!el || !supportsPopover) return;
    try {
      if (toasts.length > 0) {
        if (!el.matches(":popover-open")) el.showPopover?.();
      } else if (el.matches(":popover-open")) {
        el.hidePopover?.();
      }
    } catch {
      // Ignore top-layer transition edge cases on unmount.
    }
  }, [supportsPopover, toasts.length]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <section
        ref={regionRef}
        role="region"
        aria-label="Notifications"
        hidden={toasts.length === 0}
        onFocusCapture={() => {
          focusInsideRef.current = true;
        }}
        onBlurCapture={(event) => {
          if (!regionRef.current?.contains(event.relatedTarget as Node | null)) {
            focusInsideRef.current = false;
          }
        }}
        className={`fixed inset-x-4 bottom-4 z-50 m-0 flex-col gap-2.5 border-0 bg-transparent p-0 sm:inset-x-auto sm:end-6 sm:bottom-6 sm:w-full sm:max-w-sm ${
          toasts.length > 0 ? "flex" : "hidden"
        }`}
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            aria-live="polite"
            className={`pointer-events-auto flex items-start gap-3 rounded-xl border p-4 shadow-lg ${TONE_STYLES[toast.tone]}`}
          >
            <ToastIcon tone={toast.tone} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{toast.title}</p>
              {toast.description ? (
                <p className="mt-0.5 text-xs text-[#475569]">{toast.description}</p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="inline-flex min-h-8 min-w-8 shrink-0 items-center justify-center rounded-md text-[#475569] hover:bg-[#0b1d3a]/10 hover:text-[#0b1d3a]"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          </div>
        ))}
      </section>
    </ToastContext.Provider>
  );
}
