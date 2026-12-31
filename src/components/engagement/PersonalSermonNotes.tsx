"use client";

import {
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  Lock,
  NotebookPen,
  Save,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useToast } from "@/components/ui/ToastRegion";
import {
  deleteStudyNote,
  makeNoteKey,
  MAX_NOTE_LENGTH,
  saveStudyNote,
} from "@/lib/study/personal-library";
import { usePersonalLibrary } from "@/lib/study/use-personal-library";

interface PersonalSermonNotesProps {
  sermonId: string;
  slug: string;
  title: string;
  subtitle: string;
}

type SaveStatus = "idle" | "saving" | "saved" | "error";

interface NoteMeta {
  sermonId: string;
  slug: string;
  title: string;
  subtitle: string;
  href: string;
}

interface PersistOptions {
  isUnmounting?: boolean;
  suppressToast?: boolean;
}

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

export function PersonalSermonNotes({
  sermonId,
  slug,
  title,
  subtitle,
}: PersonalSermonNotesProps) {
  const { getNote, hydrated } = usePersonalLibrary();
  const { showToast } = useToast();
  const textareaId = useId();
  const panelId = useId();
  const noteKey = makeNoteKey(slug);
  const href = `/sermons/${slug}`;
  const storedNote = getNote(slug);

  const [isOpen, setIsOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [statusMessage, setStatusMessage] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const [copied, setCopied] = useState(false);

  const initializedRef = useRef(false);
  const dirtyRef = useRef(false);
  const latestDraftRef = useRef("");
  const lastPersistedRef = useRef("");
  const saveStatusRef = useRef<SaveStatus>("idle");
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const metaRef = useRef<NoteMeta>({ sermonId, slug, title, subtitle, href });

  useEffect(() => {
    saveStatusRef.current = saveStatus;
  }, [saveStatus]);

  const cancelDebounce = useCallback(() => {
    if (debounceTimerRef.current !== null) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
  }, []);

  const persistDraftNow = useCallback(
    (content: string, targetMeta: NoteMeta, options?: PersistOptions) => {
      cancelDebounce();
      const clamped = content.slice(0, MAX_NOTE_LENGTH);

      const result = saveStudyNote({
        sermonId: targetMeta.sermonId,
        slug: targetMeta.slug,
        title: targetMeta.title,
        subtitle: targetMeta.subtitle,
        href: targetMeta.href,
        content: clamped,
      });

      const isCurrentSermon = metaRef.current.slug === targetMeta.slug;

      if (!result.ok) {
        if (!options?.isUnmounting && isCurrentSermon) {
          saveStatusRef.current = "error";
          setSaveStatus("error");
          setStatusMessage(result.message);
          if (!options?.suppressToast) {
            showToast({
              title: "Could not save note",
              description: result.message,
              tone: "error",
            });
          }
        }
        return false;
      }

      if (isCurrentSermon) {
        dirtyRef.current = false;
        lastPersistedRef.current = result.data.note?.content ?? "";
        if (!options?.isUnmounting) {
          saveStatusRef.current = "saved";
          setSaveStatus("saved");
          setStatusMessage(
            result.data.deleted
              ? "Note cleared from this device"
              : "Saved privately on this device"
          );
        }
      }
      return true;
    },
    [cancelDebounce, showToast]
  );

  // Flush dirty edits under the previous sermon identity if slug ever transitions without remounting.
  useEffect(() => {
    const previousMeta = metaRef.current;
    if (previousMeta.slug !== slug) {
      cancelDebounce();
      if (
        dirtyRef.current &&
        latestDraftRef.current !== lastPersistedRef.current
      ) {
        persistDraftNow(latestDraftRef.current, previousMeta, {
          isUnmounting: false,
          suppressToast: true,
        });
      }
      metaRef.current = { sermonId, slug, title, subtitle, href };
      initializedRef.current = false;
      dirtyRef.current = false;
      latestDraftRef.current = "";
      lastPersistedRef.current = "";
      saveStatusRef.current = "idle";
      setSaveStatus("idle");
      setStatusMessage("");
      setConfirmClear(false);
    } else {
      metaRef.current = { sermonId, slug, title, subtitle, href };
    }
  }, [sermonId, slug, title, subtitle, href, cancelDebounce, persistDraftNow]);

  // Hydrate initial draft & auto-expand once when a note exists or #personal-notes is targeted.
  useEffect(() => {
    if (!hydrated || initializedRef.current) return;
    initializedRef.current = true;

    const initialContent = storedNote?.content ?? "";
    setDraft(initialContent);
    latestDraftRef.current = initialContent;
    lastPersistedRef.current = initialContent;
    dirtyRef.current = false;

    const wantsNotesHash =
      typeof window !== "undefined" &&
      window.location.hash === "#personal-notes";
    if (initialContent.trim().length > 0 || wantsNotesHash) {
      setIsOpen(true);
    }
    if (initialContent.trim().length > 0) {
      saveStatusRef.current = "saved";
      setSaveStatus("saved");
      setStatusMessage("Saved privately on this device");
    } else {
      saveStatusRef.current = "idle";
      setSaveStatus("idle");
      setStatusMessage("");
    }
  }, [hydrated, storedNote]);

  // Keep draft aligned with external cross-tab updates only when user is not actively dirty.
  useEffect(() => {
    if (!initializedRef.current || dirtyRef.current) return;
    const nextContent = storedNote?.content ?? "";
    if (nextContent !== lastPersistedRef.current) {
      setDraft(nextContent);
      latestDraftRef.current = nextContent;
      lastPersistedRef.current = nextContent;
      const nextStatus: SaveStatus =
        nextContent.trim().length > 0 ? "saved" : "idle";
      saveStatusRef.current = nextStatus;
      setSaveStatus(nextStatus);
      setStatusMessage(
        nextStatus === "saved" ? "Saved privately on this device" : ""
      );
    }
  }, [storedNote]);

  // Flush pending debounced edits on pagehide, visibilitychange(hidden), and unmount.
  // Reserve silent status skipping strictly for actual unmount cleanup.
  useEffect(() => {
    const flushIfDirty = (options: PersistOptions) => {
      cancelDebounce();
      if (
        dirtyRef.current &&
        latestDraftRef.current !== lastPersistedRef.current
      ) {
        persistDraftNow(latestDraftRef.current, metaRef.current, options);
      }
    };

    const handlePageHide = () => {
      flushIfDirty({ isUnmounting: false, suppressToast: true });
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        flushIfDirty({ isUnmounting: false, suppressToast: true });
      } else if (
        document.visibilityState === "visible" &&
        !dirtyRef.current &&
        saveStatusRef.current === "saving"
      ) {
        const reconciled: SaveStatus =
          lastPersistedRef.current.trim().length > 0 ? "saved" : "idle";
        saveStatusRef.current = reconciled;
        setSaveStatus(reconciled);
        setStatusMessage(
          reconciled === "saved" ? "Saved privately on this device" : ""
        );
      }
    };

    window.addEventListener("pagehide", handlePageHide);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.removeEventListener("pagehide", handlePageHide);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
      }
      flushIfDirty({ isUnmounting: true, suppressToast: true });
    };
  }, [cancelDebounce, persistDraftNow]);

  function handleDraftChange(nextValue: string) {
    const clamped = nextValue.slice(0, MAX_NOTE_LENGTH);
    setDraft(clamped);
    latestDraftRef.current = clamped;
    dirtyRef.current = clamped !== lastPersistedRef.current;
    setConfirmClear(false);

    if (!dirtyRef.current) {
      cancelDebounce();
      const restored: SaveStatus =
        lastPersistedRef.current.trim().length > 0 ? "saved" : "idle";
      saveStatusRef.current = restored;
      setSaveStatus(restored);
      setStatusMessage(
        restored === "saved" ? "Saved privately on this device" : ""
      );
      return;
    }

    const scheduledMeta = metaRef.current;
    saveStatusRef.current = "saving";
    setSaveStatus("saving");
    setStatusMessage("Saving...");
    cancelDebounce();
    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null;
      persistDraftNow(latestDraftRef.current, scheduledMeta);
    }, 400);
  }

  function handleSaveNow() {
    persistDraftNow(latestDraftRef.current, metaRef.current);
  }

  async function handleCopyNote() {
    if (!draft.trim()) return;
    let ok = false;
    try {
      await navigator.clipboard.writeText(draft);
      ok = true;
    } catch {
      try {
        ok = legacyCopyText(draft);
      } catch {
        ok = false;
      }
    }

    if (ok) {
      setCopied(true);
      showToast({
        title: "Note copied",
        description: "Your personal study note is ready to paste.",
        tone: "success",
      });
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
    } else {
      showToast({
        title: "Copy failed",
        description: "Please select and copy your note manually.",
        tone: "error",
      });
    }
  }

  function handleConfirmClear() {
    cancelDebounce();
    const res = deleteStudyNote(noteKey);
    if (!res.ok) {
      saveStatusRef.current = "error";
      setSaveStatus("error");
      setStatusMessage(res.message);
      showToast({
        title: "Could not clear note",
        description: res.message,
        tone: "error",
      });
      return;
    }

    setDraft("");
    latestDraftRef.current = "";
    lastPersistedRef.current = "";
    dirtyRef.current = false;
    setConfirmClear(false);
    saveStatusRef.current = "saved";
    setSaveStatus("saved");
    setStatusMessage("Note cleared from this device");
    showToast({
      title: "Note cleared",
      description: "Removed strictly from this device.",
      tone: "info",
    });
  }

  const hasText = draft.trim().length > 0;
  const showSavedBadge =
    saveStatus === "saved" &&
    Boolean(storedNote?.content?.trim()) &&
    draft === storedNote?.content;

  return (
    <div
      id="personal-notes"
      data-testid="personal-sermon-notes"
      className="mt-8 rounded-2xl border border-[#0b1d3a]/15 bg-[#faf9f6]"
    >
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 rounded-2xl px-5 py-4 text-start transition-colors hover:bg-[#f2eee6]/80"
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <NotebookPen
            aria-hidden="true"
            className="size-5 shrink-0 text-[#9a7209]"
          />
          <span className="font-display text-xl font-bold text-[#0b1d3a]">
            My Personal Notes
          </span>
          {showSavedBadge ? (
            <span className="rounded-full border border-[#9a7209]/35 bg-[#f3e4b2]/70 px-2.5 py-0.5 text-[11px] font-bold text-[#5c4302]">
              Saved
            </span>
          ) : null}
        </span>

        <ChevronDown
          aria-hidden="true"
          className={`size-5 shrink-0 text-[#475569] transition-transform motion-reduce:transition-none ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {isOpen ? (
        <div
          id={panelId}
          className="space-y-4 border-t border-[#0b1d3a]/12 px-5 pt-4 pb-5"
        >
          <p className="flex items-start gap-2 rounded-xl border border-[#9a7209]/25 bg-white px-3.5 py-2.5 text-xs leading-relaxed text-[#475569]">
            <Lock
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-[#9a7209]"
            />
            <span>
              Your notes stay strictly on this device — nobody else (not even
              church admins) can see them.
            </span>
          </p>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor={textareaId}
                className="text-sm font-semibold text-[#0b1d3a]"
              >
                Reflection, prayer points, or key takeaways
              </label>
              <span
                className="text-xs font-medium text-[#475569] tabular-nums"
                aria-live="off"
              >
                {draft.length.toLocaleString()} / {MAX_NOTE_LENGTH.toLocaleString()}
              </span>
            </div>

            <textarea
              id={textareaId}
              rows={5}
              maxLength={MAX_NOTE_LENGTH}
              value={draft}
              onChange={(event) => handleDraftChange(event.target.value)}
              placeholder="Write down what stood out to you, scriptures to meditate on, or a personal prayer..."
              className="w-full resize-y rounded-xl border border-[#475569] bg-white px-3.5 py-3 text-base leading-relaxed text-[#0b1d3a] placeholder:text-[#64748b]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSaveNow}
                className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg bg-[#0b1d3a] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#16325c]"
              >
                <Save aria-hidden="true" className="size-3.5" />
                <span>Save Now</span>
              </button>

              <button
                type="button"
                onClick={() => void handleCopyNote()}
                disabled={!hasText}
                className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-[#0b1d3a]/25 bg-white px-3.5 py-2 text-xs font-semibold text-[#0b1d3a] transition-colors hover:bg-[#f2eee6] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {copied ? (
                  <Check aria-hidden="true" className="size-3.5 text-[#9a7209]" />
                ) : (
                  <Copy aria-hidden="true" className="size-3.5" />
                )}
                <span>{copied ? "Copied" : "Copy Note"}</span>
              </button>

              {hasText && !confirmClear ? (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-[#8b1e2d]/30 bg-white px-3.5 py-2 text-xs font-semibold text-[#8b1e2d] transition-colors hover:bg-[#8b1e2d]/8"
                >
                  <Trash2 aria-hidden="true" className="size-3.5" />
                  <span>Clear Note</span>
                </button>
              ) : null}

              {confirmClear ? (
                <span className="inline-flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleConfirmClear}
                    className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg bg-[#8b1e2d] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#a32638]"
                  >
                    <span>Confirm Clear</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="inline-flex min-h-10 cursor-pointer items-center rounded-lg border border-[#0b1d3a]/20 bg-white px-3 py-2 text-xs font-semibold text-[#0b1d3a] hover:bg-[#f2eee6]"
                  >
                    Cancel
                  </button>
                </span>
              ) : null}
            </div>

            <span
              role="status"
              aria-live="polite"
              className={`text-xs font-medium ${
                saveStatus === "error"
                  ? "text-[#8b1e2d]"
                  : saveStatus === "saved"
                    ? "text-[#5c4302]"
                    : "text-[#475569]"
              }`}
            >
              {statusMessage}
            </span>
          </div>

          <div className="border-t border-[#0b1d3a]/10 pt-3">
            <Link
              href="/saved"
              className="inline-flex min-h-9 items-center gap-1.5 text-xs font-bold text-[#16325c] underline decoration-[#9a7209]/60 underline-offset-4 hover:text-[#0b1d3a]"
            >
              <span>View all saved &amp; notes</span>
              <ArrowRight aria-hidden="true" className="size-3.5" />
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
