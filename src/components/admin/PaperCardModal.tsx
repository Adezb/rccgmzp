"use client";

import { PlusCircle, RefreshCw } from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
} from "react";
import {
  createPaperCardFirstTimerAction,
  type PaperCardCreateInput,
} from "@/app/admin/(dashboard)/first-timers/actions";
import { Button } from "@/components/ui/Button";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { useToast } from "@/components/ui/ToastRegion";
import { useOnlineStatus } from "@/lib/offline/use-online-status";
import {
  BIRTH_MONTHS,
  FIRST_TIMER_AGE_GROUPS,
  FIRST_TIMER_AGE_GROUP_LABELS,
  FIRST_TIMER_MARITAL_STATUSES,
  FIRST_TIMER_MARITAL_STATUS_LABELS,
  FIRST_TIMER_TITLES,
  FIRST_TIMER_VISIT_TYPES,
  FIRST_TIMER_VISIT_TYPE_LABELS,
  getCurrentLagosDateInfo,
  getMaxDaysForMonth,
} from "@/lib/validators/first-timer";
import type { FirstTimerWithHandler } from "@/types/database";

interface PaperCardModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  todayLagosIso: string;
  existingRows: FirstTimerWithHandler[];
  isFilteredView?: boolean;
  onRefreshRegistry: () => void;
  onCreated: () => void;
}

export function findMatchingPaperCard(
  rows: ReadonlyArray<FirstTimerWithHandler>,
  draft: Pick<PaperCardCreateInput, "full_name" | "phone" | "visit_date">
): FirstTimerWithHandler | undefined {
  const targetName = draft.full_name.trim().toLowerCase();
  const targetPhoneDigits = draft.phone.replace(/\D/g, "");
  const targetDate = draft.visit_date.trim();
  if (!targetName || !targetPhoneDigits || !targetDate) {
    return undefined;
  }

  return rows.find(
    (row) =>
      row.entry_source === "paper_card" &&
      row.full_name.trim().toLowerCase() === targetName &&
      row.phone.replace(/\D/g, "") === targetPhoneDigits &&
      row.visit_date.trim() === targetDate
  );
}

const INPUT_CLASS =
  "mt-1 block min-h-10 w-full rounded-lg border border-[#0b1d3a]/25 bg-white px-3 py-2 text-sm text-[#0b1d3a] placeholder:text-[#64748b] focus:border-[#0b1d3a]";

function createEmptyDraft(todayLagosIso: string): PaperCardCreateInput {
  return {
    visit_type: "first_timer",
    visit_date: todayLagosIso,
    title: "",
    full_name: "",
    phone: "",
    email: "",
    birth_month: "",
    birth_day: "",
    age_group: "",
    marital_status: "",
    occupation: "",
    home_address: "",
    nearest_bus_stop: "",
    time_available_at_home: "",
    needs_counseling: false,
    is_born_again: "",
    born_again_when: "",
    born_again_where: "",
    follow_up_notes: "",
    send_welcome_email: false,
  };
}

export function PaperCardModal({
  open,
  onOpenChange,
  todayLagosIso,
  existingRows,
  isFilteredView = false,
  onRefreshRegistry,
  onCreated,
}: PaperCardModalProps) {
  const idPrefix = useId();
  const { showToast } = useToast();
  const isOnline = useOnlineStatus();
  const [isPending, startTransition] = useTransition();
  const [form, setForm] = useState<PaperCardCreateInput>(() =>
    createEmptyDraft(todayLagosIso)
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<string, string[]>>
  >({});
  const [uncertainSave, setUncertainSave] = useState(false);
  const [refreshVerified, setRefreshVerified] = useState(false);
  const [isRefreshingRegistry, setIsRefreshingRegistry] = useState(false);
  const prevOpenRef = useRef(open);
  const prevOnlineRef = useRef(isOnline);
  const awaitingRefreshRowsRef = useRef<FirstTimerWithHandler[] | null>(null);
  const refreshTimeoutRef = useRef<number | null>(null);
  const submittedSnapshotRef = useRef<Pick<
    PaperCardCreateInput,
    "full_name" | "phone" | "visit_date"
  > | null>(null);

  const clearUncertainRecoveryState = useCallback(() => {
    if (refreshTimeoutRef.current !== null) {
      window.clearTimeout(refreshTimeoutRef.current);
      refreshTimeoutRef.current = null;
    }
    awaitingRefreshRowsRef.current = null;
    submittedSnapshotRef.current = null;
    setIsRefreshingRegistry(false);
    setUncertainSave(false);
    setRefreshVerified(false);
  }, []);

  const triggerRegistryRefreshAndVerify = useCallback(() => {
    if (!isOnline || isRefreshingRegistry) return;
    awaitingRefreshRowsRef.current = existingRows;
    setIsRefreshingRegistry(true);
    if (refreshTimeoutRef.current !== null) {
      window.clearTimeout(refreshTimeoutRef.current);
    }
    refreshTimeoutRef.current = window.setTimeout(() => {
      refreshTimeoutRef.current = null;
      awaitingRefreshRowsRef.current = null;
      setIsRefreshingRegistry(false);
      setErrorMessage(
        "Could not load a fresh copy of the registry yet. Check your connection and refresh again before retrying."
      );
    }, 8000);
    onRefreshRegistry();
  }, [existingRows, isOnline, isRefreshingRegistry, onRefreshRegistry]);

  useEffect(() => {
    const wasOpen = prevOpenRef.current;
    prevOpenRef.current = open;
    if (open && !wasOpen) {
      const latestLagosDate = getCurrentLagosDateInfo().isoDate;
      setForm((prev) => ({
        ...prev,
        visit_date: latestLagosDate,
      }));
    }
  }, [open]);

  useEffect(() => {
    const wasOnline = prevOnlineRef.current;
    prevOnlineRef.current = isOnline;
    if (open && uncertainSave && !refreshVerified && isOnline && !wasOnline) {
      triggerRegistryRefreshAndVerify();
    }
  }, [
    isOnline,
    open,
    refreshVerified,
    triggerRegistryRefreshAndVerify,
    uncertainSave,
  ]);

  useEffect(() => {
    if (
      !isRefreshingRegistry ||
      awaitingRefreshRowsRef.current === null ||
      existingRows === awaitingRefreshRowsRef.current
    ) {
      return;
    }

    if (refreshTimeoutRef.current !== null) {
      window.clearTimeout(refreshTimeoutRef.current);
      refreshTimeoutRef.current = null;
    }
    awaitingRefreshRowsRef.current = null;
    setIsRefreshingRegistry(false);

    const snapshot = submittedSnapshotRef.current;
    if (snapshot && findMatchingPaperCard(existingRows, snapshot)) {
      submittedSnapshotRef.current = null;
      setUncertainSave(false);
      setRefreshVerified(false);
      setErrorMessage(null);
      setFieldErrors({});
      setForm(createEmptyDraft(getCurrentLagosDateInfo().isoDate));
      showToast({
        tone: "success",
        title: "Paper welcome card already saved",
        description:
          "Verified in the refreshed follow-up registry — no retry needed.",
      });
      onOpenChange(false);
      return;
    }

    setRefreshVerified(true);
    setErrorMessage(
      isFilteredView || existingRows.length === 0
        ? "Registry refreshed, but the current view is filtered, paginated, or empty — absence here does not prove the card failed to save. Clear filters or search the unfiltered registry for this guest before retrying to avoid a duplicate."
        : "Registry refreshed: no matching paper card appeared on page 1. Please verify this guest is not listed elsewhere in the registry before retrying to avoid a duplicate."
    );
  }, [existingRows, isFilteredView, isRefreshingRegistry, onOpenChange, showToast]);

  useEffect(() => {
    return () => {
      if (refreshTimeoutRef.current !== null) {
        window.clearTimeout(refreshTimeoutRef.current);
      }
    };
  }, []);

  const parsedMonth = form.birth_month
    ? Number.parseInt(form.birth_month, 10)
    : null;
  const maxDays = getMaxDaysForMonth(
    Number.isFinite(parsedMonth) ? parsedMonth : null
  );
  const hasEmail = form.email.trim().length > 0;

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      clearUncertainRecoveryState();
      setForm(createEmptyDraft(getCurrentLagosDateInfo().isoDate));
      setErrorMessage(null);
      setFieldErrors({});
    }
    onOpenChange(nextOpen);
  }

  function handleMonthChange(nextMonth: string) {
    const mNum = nextMonth ? Number.parseInt(nextMonth, 10) : null;
    const nextMax = getMaxDaysForMonth(Number.isFinite(mNum) ? mNum : null);
    setForm((prev) => {
      const parsedDay = prev.birth_day
        ? Number.parseInt(prev.birth_day, 10)
        : null;
      const keepDay =
        parsedDay != null && Number.isFinite(parsedDay) && parsedDay <= nextMax;
      return {
        ...prev,
        birth_month: nextMonth,
        birth_day: keepDay ? prev.birth_day : "",
      };
    });
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (uncertainSave && !refreshVerified) {
      return;
    }
    setErrorMessage(null);
    setFieldErrors({});
    const requestedWelcomeEmail =
      form.send_welcome_email && form.email.trim().length > 0;

    startTransition(async () => {
      let result: Awaited<ReturnType<typeof createPaperCardFirstTimerAction>>;
      try {
        result = await createPaperCardFirstTimerAction(form);
      } catch {
        submittedSnapshotRef.current = {
          full_name: form.full_name,
          phone: form.phone,
          visit_date: form.visit_date,
        };
        setUncertainSave(true);
        setRefreshVerified(false);
        const lostMsg =
          "Connection interrupted before confirming whether the paper card was saved. Refresh the follow-up registry after reconnecting to verify before retrying.";
        setErrorMessage(lostMsg);
        showToast({
          tone: "error",
          title: "Could not confirm paper card save",
          description: lostMsg,
        });
        return;
      }

      if (!result.ok) {
        clearUncertainRecoveryState();
        setErrorMessage(result.error ?? "Could not save paper card.");
        setFieldErrors(result.fieldErrors ?? {});
        return;
      }

      if (result.emailSent) {
        showToast({
          tone: "success",
          title: "Paper welcome card recorded",
          description: "Saved and sent automated welcome email.",
        });
      } else if (requestedWelcomeEmail) {
        showToast({
          tone: "error",
          title: "Paper card saved — welcome email not sent",
          description:
            "The card was saved to the follow-up list, but the requested welcome email could not be sent. Please follow up manually.",
        });
      } else {
        showToast({
          tone: "success",
          title: "Paper welcome card recorded",
          description: "Saved to the Evangelism Follow-Up list.",
        });
      }
      clearUncertainRecoveryState();
      setForm(createEmptyDraft(getCurrentLagosDateInfo().isoDate));
      onOpenChange(false);
      onCreated();
    });
  }

  return (
    <ModalDialog
      open={open}
      onOpenChange={handleOpenChange}
      title="Record Physical Welcome Card"
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <p className="text-xs leading-relaxed text-[#475569]">
          Transcribe physical green First-Timer / New Convert cards collected
          during service so digital and paper evangelism records stay unified.
        </p>

        {errorMessage ? (
          <div
            role="alert"
            className="space-y-2 rounded-lg border border-[#8b1e2d]/35 bg-[#8b1e2d]/10 px-3.5 py-2.5 text-xs font-semibold text-[#721623]"
          >
            <p>{errorMessage}</p>
            {uncertainSave && !refreshVerified ? (
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  disabled={!isOnline || isRefreshingRegistry || isPending}
                  onClick={triggerRegistryRefreshAndVerify}
                >
                  <RefreshCw
                    className={`size-3.5 ${isRefreshingRegistry ? "animate-spin" : ""}`}
                    aria-hidden="true"
                  />
                  <span>
                    {isRefreshingRegistry
                      ? "Refreshing Registry..."
                      : !isOnline
                        ? "Reconnect to Verify Registry"
                        : "Refresh Registry & Verify"}
                  </span>
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}

        <fieldset
          disabled={isPending}
          className="m-0 space-y-4 border-0 p-0 transition-opacity disabled:opacity-75"
        >
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor={`${idPrefix}-visit-type`}
              className="block text-xs font-bold text-[#0b1d3a]"
            >
              Visit Type <span className="text-[#8b1e2d]">*</span>
            </label>
            <select
              id={`${idPrefix}-visit-type`}
              value={form.visit_type}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, visit_type: e.target.value }))
              }
              className={INPUT_CLASS}
            >
              {FIRST_TIMER_VISIT_TYPES.map((vt) => (
                <option key={vt} value={vt}>
                  {FIRST_TIMER_VISIT_TYPE_LABELS[vt]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-visit-date`}
              className="block text-xs font-bold text-[#0b1d3a]"
            >
              Service Date <span className="text-[#8b1d3a]">*</span>
            </label>
            <input
              id={`${idPrefix}-visit-date`}
              type="date"
              required
              value={form.visit_date}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, visit_date: e.target.value }))
              }
              aria-invalid={Boolean(fieldErrors.visit_date?.[0])}
              aria-describedby={
                fieldErrors.visit_date?.[0]
                  ? `${idPrefix}-visit-date-error`
                  : undefined
              }
              className={INPUT_CLASS}
            />
            {fieldErrors.visit_date?.[0] ? (
              <p
                id={`${idPrefix}-visit-date-error`}
                className="mt-1 text-xs text-[#8b1e2d]"
              >
                {fieldErrors.visit_date[0]}
              </p>
            ) : null}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-4">
          <div>
            <label
              htmlFor={`${idPrefix}-title`}
              className="block text-xs font-bold text-[#0b1d3a]"
            >
              Title
            </label>
            <select
              id={`${idPrefix}-title`}
              value={form.title}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, title: e.target.value }))
              }
              className={INPUT_CLASS}
            >
              <option value="">None</option>
              {FIRST_TIMER_TITLES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-3">
            <label
              htmlFor={`${idPrefix}-full-name`}
              className="block text-xs font-bold text-[#0b1d3a]"
            >
              Full Name <span className="text-[#8b1e2d]">*</span>
            </label>
            <input
              id={`${idPrefix}-full-name`}
              type="text"
              required
              maxLength={120}
              value={form.full_name}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, full_name: e.target.value }))
              }
              aria-invalid={Boolean(fieldErrors.full_name?.[0])}
              aria-describedby={
                fieldErrors.full_name?.[0]
                  ? `${idPrefix}-full-name-error`
                  : undefined
              }
              placeholder="Full name as written on card"
              className={INPUT_CLASS}
            />
            {fieldErrors.full_name?.[0] ? (
              <p
                id={`${idPrefix}-full-name-error`}
                className="mt-1 text-xs text-[#8b1e2d]"
              >
                {fieldErrors.full_name[0]}
              </p>
            ) : null}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor={`${idPrefix}-phone`}
              className="block text-xs font-bold text-[#0b1d3a]"
            >
              Phone Number <span className="text-[#8b1e2d]">*</span>
            </label>
            <input
              id={`${idPrefix}-phone`}
              type="tel"
              required
              maxLength={30}
              value={form.phone}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, phone: e.target.value }))
              }
              aria-invalid={Boolean(fieldErrors.phone?.[0])}
              aria-describedby={
                fieldErrors.phone?.[0] ? `${idPrefix}-phone-error` : undefined
              }
              placeholder="0803 000 0000"
              className={INPUT_CLASS}
            />
            {fieldErrors.phone?.[0] ? (
              <p
                id={`${idPrefix}-phone-error`}
                className="mt-1 text-xs text-[#8b1e2d]"
              >
                {fieldErrors.phone[0]}
              </p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-email`}
              className="block text-xs font-bold text-[#0b1d3a]"
            >
              Email Address
            </label>
            <input
              id={`${idPrefix}-email`}
              type="email"
              maxLength={160}
              value={form.email}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  email: e.target.value,
                  send_welcome_email:
                    e.target.value.trim().length > 0
                      ? prev.send_welcome_email
                      : false,
                }))
              }
              aria-invalid={Boolean(fieldErrors.email?.[0])}
              aria-describedby={
                fieldErrors.email?.[0] ? `${idPrefix}-email-error` : undefined
              }
              placeholder="Optional"
              className={INPUT_CLASS}
            />
            {fieldErrors.email?.[0] ? (
              <p
                id={`${idPrefix}-email-error`}
                className="mt-1 text-xs text-[#8b1e2d]"
              >
                {fieldErrors.email[0]}
              </p>
            ) : null}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <span className="block text-xs font-bold text-[#0b1d3a]">
              Birthday
            </span>
            <div className="mt-1 grid grid-cols-2 gap-1.5">
              <select
                aria-label="Birth Month"
                value={form.birth_month}
                onChange={(e) => handleMonthChange(e.target.value)}
                aria-invalid={Boolean(fieldErrors.birth_month?.[0])}
                aria-describedby={
                  fieldErrors.birth_month?.[0]
                    ? `${idPrefix}-birth-month-error`
                    : undefined
                }
                className={`${INPUT_CLASS} mt-0`}
              >
                <option value="">Month</option>
                {BIRTH_MONTHS.map((m) => (
                  <option key={m.value} value={String(m.value)}>
                    {m.label}
                  </option>
                ))}
              </select>
              <select
                aria-label="Birth Day"
                value={form.birth_day}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, birth_day: e.target.value }))
                }
                aria-invalid={Boolean(fieldErrors.birth_day?.[0])}
                aria-describedby={
                  fieldErrors.birth_day?.[0]
                    ? `${idPrefix}-birth-day-error`
                    : undefined
                }
                className={`${INPUT_CLASS} mt-0`}
              >
                <option value="">Day</option>
                {Array.from({ length: maxDays }, (_, idx) => idx + 1).map(
                  (d) => (
                    <option key={d} value={String(d)}>
                      {d}
                    </option>
                  )
                )}
              </select>
            </div>
            {fieldErrors.birth_month?.[0] ? (
              <p
                id={`${idPrefix}-birth-month-error`}
                className="mt-1 text-xs text-[#8b1e2d]"
              >
                {fieldErrors.birth_month[0]}
              </p>
            ) : null}
            {fieldErrors.birth_day?.[0] ? (
              <p
                id={`${idPrefix}-birth-day-error`}
                className="mt-1 text-xs text-[#8b1e2d]"
              >
                {fieldErrors.birth_day[0]}
              </p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-age-group`}
              className="block text-xs font-bold text-[#0b1d3a]"
            >
              Age Group
            </label>
            <select
              id={`${idPrefix}-age-group`}
              value={form.age_group}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, age_group: e.target.value }))
              }
              className={INPUT_CLASS}
            >
              <option value="">Unspecified</option>
              {FIRST_TIMER_AGE_GROUPS.map((g) => (
                <option key={g} value={g}>
                  {FIRST_TIMER_AGE_GROUP_LABELS[g]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-marital-status`}
              className="block text-xs font-bold text-[#0b1d3a]"
            >
              Marital Status
            </label>
            <select
              id={`${idPrefix}-marital-status`}
              value={form.marital_status}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  marital_status: e.target.value,
                }))
              }
              className={INPUT_CLASS}
            >
              <option value="">Unspecified</option>
              {FIRST_TIMER_MARITAL_STATUSES.map((m) => (
                <option key={m} value={m}>
                  {FIRST_TIMER_MARITAL_STATUS_LABELS[m]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label
              htmlFor={`${idPrefix}-occupation`}
              className="block text-xs font-bold text-[#0b1d3a]"
            >
              Occupation
            </label>
            <input
              id={`${idPrefix}-occupation`}
              type="text"
              maxLength={120}
              value={form.occupation}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, occupation: e.target.value }))
              }
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-nearest-bus-stop`}
              className="block text-xs font-bold text-[#0b1d3a]"
            >
              Nearest Bus Stop
            </label>
            <input
              id={`${idPrefix}-nearest-bus-stop`}
              type="text"
              maxLength={150}
              value={form.nearest_bus_stop}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  nearest_bus_stop: e.target.value,
                }))
              }
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-time-at-home`}
              className="block text-xs font-bold text-[#0b1d3a]"
            >
              Time Available at Home
            </label>
            <input
              id={`${idPrefix}-time-at-home`}
              type="text"
              maxLength={120}
              value={form.time_available_at_home}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  time_available_at_home: e.target.value,
                }))
              }
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div>
          <label
            htmlFor={`${idPrefix}-home-address`}
            className="block text-xs font-bold text-[#0b1d3a]"
          >
            Home Address
          </label>
          <textarea
            id={`${idPrefix}-home-address`}
            rows={2}
            maxLength={300}
            value={form.home_address}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, home_address: e.target.value }))
            }
            className={INPUT_CLASS}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor={`${idPrefix}-born-again`}
              className="block text-xs font-bold text-[#0b1d3a]"
            >
              Are you born again?
            </label>
            <select
              id={`${idPrefix}-born-again`}
              value={form.is_born_again}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  is_born_again: e.target.value,
                }))
              }
              className={INPUT_CLASS}
            >
              <option value="">Unspecified</option>
              <option value="yes">Yes</option>
              <option value="no">No</option>
              <option value="prefer_not_to_say">Prefer not to say</option>
            </select>
          </div>

          <div className="flex items-end pb-1">
            <label className="inline-flex cursor-pointer items-center gap-2.5 text-xs font-bold text-[#0b1d3a]">
              <input
                type="checkbox"
                checked={form.needs_counseling}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    needs_counseling: e.target.checked,
                  }))
                }
                className="size-4 accent-[#8b1e2d]"
              />
              <span>Needs Pastoral Counseling</span>
            </label>
          </div>
        </div>

        {form.is_born_again === "yes" ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor={`${idPrefix}-born-when`}
                className="block text-xs font-bold text-[#0b1d3a]"
              >
                Born Again When?
              </label>
              <input
                id={`${idPrefix}-born-when`}
                type="text"
                maxLength={120}
                value={form.born_again_when}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    born_again_when: e.target.value,
                  }))
                }
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label
                htmlFor={`${idPrefix}-born-where`}
                className="block text-xs font-bold text-[#0b1d3a]"
              >
                Born Again Where?
              </label>
              <input
                id={`${idPrefix}-born-where`}
                type="text"
                maxLength={160}
                value={form.born_again_where}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    born_again_where: e.target.value,
                  }))
                }
                className={INPUT_CLASS}
              />
            </div>
          </div>
        ) : null}

        <div>
          <label
            htmlFor={`${idPrefix}-notes`}
            className="block text-xs font-bold text-[#0b1d3a]"
          >
            Initial Follow-Up Notes
          </label>
          <textarea
            id={`${idPrefix}-notes`}
            rows={2}
            maxLength={2000}
            value={form.follow_up_notes}
            onChange={(e) =>
              setForm((prev) => ({
                ...prev,
                follow_up_notes: e.target.value,
              }))
            }
            placeholder="Optional remarks from card or usher"
            className={INPUT_CLASS}
          />
        </div>

        {hasEmail ? (
          <div className="rounded-lg border border-[#c59b27]/45 bg-[#faf9f6] p-3">
            <label className="inline-flex cursor-pointer items-center gap-2.5 text-xs font-semibold text-[#0b1d3a]">
              <input
                type="checkbox"
                checked={form.send_welcome_email}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    send_welcome_email: e.target.checked,
                  }))
                }
                className="size-4 accent-[#0b1d3a]"
              />
              <span>
                Send automated RCCG Mount Zion welcome email to{" "}
                <strong>{form.email.trim()}</strong>
              </span>
            </label>
          </div>
        ) : null}
        </fieldset>

        <div className="flex flex-wrap justify-end gap-2 border-t border-[#0b1d3a]/10 pt-4">
          <Button
            type="button"
            variant="secondary"
            size="md"
            disabled={isPending}
            onClick={() => handleOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="md"
            disabled={isPending || (uncertainSave && !refreshVerified)}
          >
            <PlusCircle className="size-4" aria-hidden="true" />
            <span>
              {isPending
                ? "Saving Card..."
                : uncertainSave && !refreshVerified
                  ? "Verify Registry Before Retrying"
                  : uncertainSave && refreshVerified
                    ? "Retry Save Paper Card"
                    : "Save Paper Card"}
            </span>
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}
