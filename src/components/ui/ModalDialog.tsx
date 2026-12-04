"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";

interface ModalDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: ReactNode;
  closeOnBackdropClick?: boolean;
  maxWidthClass?: string;
}

export function ModalDialog({
  open,
  onOpenChange,
  title,
  children,
  closeOnBackdropClick = true,
  maxWidthClass = "max-w-2xl",
}: ModalDialogProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !closeOnBackdropClick) return;
    if ("closedBy" in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };

    const handlePointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const handlePointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener("pointerdown", handlePointerDown);
    dialog.addEventListener("pointerup", handlePointerUp);
    return () => {
      dialog.removeEventListener("pointerdown", handlePointerDown);
      dialog.removeEventListener("pointerup", handlePointerUp);
    };
  }, [closeOnBackdropClick]);

  const closedByProps = closeOnBackdropClick
    ? ({ closedby: "any" } as Record<string, string>)
    : ({ closedby: "closerequest" } as Record<string, string>);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={() => {
        if (dialogRef.current) {
          dialogRef.current.returnValue = "";
        }
        onOpenChange(false);
      }}
      className={`mzp-modal-panel m-auto w-[min(92dvw,100%-2rem)] ${maxWidthClass} rounded-2xl border border-[#0b1d3a]/20 bg-white p-0 text-[#0b1d3a] shadow-2xl backdrop:bg-black/60`}
      {...closedByProps}
    >
      <div className="flex items-start justify-between gap-4 border-b border-[#0b1d3a]/10 px-6 py-4">
        <h2 id={titleId} className="text-xl font-bold text-[#0b1d3a]">
          {title}
        </h2>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label="Close dialog"
          className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-lg border border-[#0b1d3a]/15 text-[#0b1d3a] hover:bg-[#f2eee6]"
        >
          <X aria-hidden="true" className="size-5" />
        </button>
      </div>
      <div className="p-6">{children}</div>
    </dialog>
  );
}
