"use client";

import { Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { ModalDialog } from "@/components/ui/ModalDialog";

interface ConfirmDeleteButtonProps {
  itemTitle: string;
  action?: (formData: FormData) => Promise<void> | void;
  hiddenFields?: Record<string, string>;
  onConfirm?: () => Promise<void> | void;
  buttonLabel?: string;
}

export function ConfirmDeleteButton({
  itemTitle,
  action,
  hiddenFields,
  onConfirm,
  buttonLabel = "Delete",
}: ConfirmDeleteButtonProps) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleConfirmClick() {
    if (!onConfirm) return;
    startTransition(async () => {
      await onConfirm();
      setOpen(false);
    });
  }

  return (
    <>
      <Button
        variant="danger"
        size="md"
        onClick={() => setOpen(true)}
        aria-label={`${buttonLabel} ${itemTitle}`}
        className="min-h-9 px-3 py-1.5 text-xs"
      >
        <Trash2 aria-hidden="true" className="size-3.5" />
        <span>{buttonLabel}</span>
      </Button>

      <ModalDialog
        open={open}
        onOpenChange={setOpen}
        title="Confirm Deletion"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-5">
          <p className="text-sm leading-relaxed text-[#475569]">
            Are you sure you want to permanently delete{" "}
            <strong className="text-[#0b1d3a]">{itemTitle}</strong>? This action
            cannot be undone.
          </p>

          <div className="flex flex-wrap items-center justify-end gap-3">
            <Button
              variant="secondary"
              autoFocus
              disabled={isPending}
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>

            {action ? (
              <form
                action={(formData) => {
                  startTransition(async () => {
                    await action(formData);
                    setOpen(false);
                  });
                }}
              >
                {hiddenFields
                  ? Object.entries(hiddenFields).map(([key, value]) => (
                      <input key={key} type="hidden" name={key} value={value} />
                    ))
                  : null}
                <Button type="submit" variant="danger" disabled={isPending}>
                  {isPending ? "Deleting..." : "Confirm Delete"}
                </Button>
              </form>
            ) : (
              <Button
                variant="danger"
                disabled={isPending}
                onClick={handleConfirmClick}
              >
                {isPending ? "Deleting..." : "Confirm Delete"}
              </Button>
            )}
          </div>
        </div>
      </ModalDialog>
    </>
  );
}
