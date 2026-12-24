"use client";

import {
  BookOpen,
  CalendarClock,
  CheckCircle2,
  HeartHandshake,
  Lock,
  Music,
  RefreshCw,
  Send,
  WifiOff,
} from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import {
  submitFirstTimerAction,
  type FirstTimerActionState,
  type FirstTimerFormDraftValues,
} from "@/app/(public)/welcome/actions";
import { TapSubmitButton } from "@/components/motion/TapButton";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/ToastRegion";
import { useOnlineStatus } from "@/lib/offline/use-online-status";
import {
  BIRTH_MONTHS,
  FIRST_TIMER_AGE_GROUPS,
  FIRST_TIMER_AGE_GROUP_LABELS,
  FIRST_TIMER_MARITAL_STATUSES,
  FIRST_TIMER_MARITAL_STATUS_LABELS,
  FIRST_TIMER_TITLES,
  getMaxDaysForMonth,
} from "@/lib/validators/first-timer";

const INITIAL_STATE: FirstTimerActionState = {
  status: "idle",
  submissionCount: 0,
};

const INPUT_CLASS =
  "mt-1.5 block min-h-11 w-full rounded-lg border border-[#0b1d3a]/25 bg-white px-3.5 py-2.5 text-base text-[#0b1d3a] placeholder:text-[#475569]/75 focus:border-[#0b1d3a] sm:text-sm";

const VISIT_TYPE_OPTIONS = [
  {
    value: "first_timer",
    label: "First-Time Worshipper",
    hint: "Visiting Mount Zion Parish for the first time",
  },
  {
    value: "new_convert",
    label: "New Convert",
    hint: "Gave my life to Jesus Christ today",
  },
  {
    value: "both",
    label: "Both",
    hint: "First time here & gave my life to Christ",
  },
] as const;

const BORN_AGAIN_OPTIONS = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
  { value: "prefer_not_to_say", label: "Prefer not to say" },
] as const;

function getFirstError(
  fieldErrors: FirstTimerActionState["fieldErrors"],
  field: string
): string | undefined {
  return fieldErrors?.[field]?.[0];
}

function extractDraftValuesFromFormData(
  formData: FormData
): FirstTimerFormDraftValues {
  return {
    visit_type: String(formData.get("visit_type") ?? ""),
    title: String(formData.get("title") ?? ""),
    full_name: String(formData.get("full_name") ?? ""),
    phone: String(formData.get("phone") ?? ""),
    email: String(formData.get("email") ?? ""),
    birth_month: String(formData.get("birth_month") ?? ""),
    birth_day: String(formData.get("birth_day") ?? ""),
    age_group: String(formData.get("age_group") ?? ""),
    marital_status: String(formData.get("marital_status") ?? ""),
    occupation: String(formData.get("occupation") ?? ""),
    home_address: String(formData.get("home_address") ?? ""),
    nearest_bus_stop: String(formData.get("nearest_bus_stop") ?? ""),
    time_available_at_home: String(
      formData.get("time_available_at_home") ?? ""
    ),
    needs_counseling: formData.get("needs_counseling") === "on",
    is_born_again: String(formData.get("is_born_again") ?? ""),
    born_again_when: String(formData.get("born_again_when") ?? ""),
    born_again_where: String(formData.get("born_again_where") ?? ""),
  };
}

interface FormBodyProps {
  idPrefix: string;
  draft: FirstTimerFormDraftValues | undefined;
  errors: FirstTimerActionState["fieldErrors"];
  formErrorBanner: string | undefined;
  focusOnMount: "none" | "error" | "new-card";
  isPending: boolean;
  isOnline: boolean;
  formAction: (payload: FormData) => void;
}

function FirstTimerFormFields({
  idPrefix,
  draft,
  errors,
  formErrorBanner,
  focusOnMount,
  isPending,
  isOnline,
  formAction,
}: FormBodyProps) {
  const [birthMonth, setBirthMonth] = useState<string>(draft?.birth_month ?? "");
  const [birthDay, setBirthDay] = useState<string>(draft?.birth_day ?? "");
  const [isBornAgain, setIsBornAgain] = useState<string>(
    draft?.is_born_again ?? ""
  );
  const formRef = useRef<HTMLFormElement>(null);
  const errorBannerRef = useRef<HTMLDivElement>(null);
  const didInitialFocusRef = useRef(false);

  useEffect(() => {
    if (didInitialFocusRef.current) return;
    didInitialFocusRef.current = true;

    if (focusOnMount === "new-card") {
      const target =
        document.getElementById(`${idPrefix}-visit-first_timer`) ??
        formRef.current;
      target?.focus();
      return;
    }

    if (focusOnMount === "error") {
      const orderedFieldTargets: Array<[string, string]> = [
        ["visit_type", `${idPrefix}-visit-first_timer`],
        ["full_name", `${idPrefix}-full-name`],
        ["phone", `${idPrefix}-phone`],
        ["email", `${idPrefix}-email`],
        ["birth_month", `${idPrefix}-birth-month`],
        ["birth_day", `${idPrefix}-birth-day`],
        ["home_address", `${idPrefix}-home-address`],
      ];
      for (const [fieldKey, elementId] of orderedFieldTargets) {
        if (getFirstError(errors, fieldKey)) {
          const el = document.getElementById(elementId);
          if (el instanceof HTMLElement) {
            el.focus();
            return;
          }
        }
      }

      const firstAriaInvalid = formRef.current?.querySelector<HTMLElement>(
        '[aria-invalid="true"]'
      );
      if (firstAriaInvalid) {
        firstAriaInvalid.focus();
        return;
      }

      errorBannerRef.current?.focus();
    }
  }, [focusOnMount, errors, idPrefix]);

  const selectedMonthNum = birthMonth ? Number.parseInt(birthMonth, 10) : null;
  const maxDays = getMaxDaysForMonth(
    Number.isFinite(selectedMonthNum) ? selectedMonthNum : null
  );

  function handleBirthMonthChange(nextMonth: string) {
    setBirthMonth(nextMonth);
    const parsedNextMonth = nextMonth ? Number.parseInt(nextMonth, 10) : null;
    const nextMaxDays = getMaxDaysForMonth(
      Number.isFinite(parsedNextMonth) ? parsedNextMonth : null
    );
    if (birthDay) {
      const parsedDay = Number.parseInt(birthDay, 10);
      if (!Number.isFinite(parsedDay) || parsedDay > nextMaxDays) {
        setBirthDay("");
      }
    }
  }

  const visitTypeError = getFirstError(errors, "visit_type");
  const fullNameError = getFirstError(errors, "full_name");
  const phoneError = getFirstError(errors, "phone");
  const emailError = getFirstError(errors, "email");
  const birthMonthError = getFirstError(errors, "birth_month");
  const birthDayError = getFirstError(errors, "birth_day");
  const homeAddressError = getFirstError(errors, "home_address");
  const showBornAgainDetails = isBornAgain === "yes";

  return (
    <form
      ref={formRef}
      tabIndex={-1}
      action={formAction}
      noValidate
      className="relative space-y-6 focus:outline-none"
    >
      {/* AT-hidden spam trap */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-[9999px] top-auto h-px w-px overflow-hidden opacity-0"
      >
        <label htmlFor={`${idPrefix}-website-hp`}>
          Leave this website field empty
        </label>
        <input
          id={`${idPrefix}-website-hp`}
          name="website_hp"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          defaultValue=""
        />
      </div>

      {formErrorBanner ? (
        <div
          ref={errorBannerRef}
          tabIndex={-1}
          role="alert"
          className="rounded-lg border border-[#8b1e2d]/35 bg-[#8b1e2d]/10 px-4 py-3 text-sm font-medium text-[#721623] focus:outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#9a7209]"
        >
          {formErrorBanner}
        </div>
      ) : null}

      {/* Section 1: Quick Check-In (3 Required Fields) */}
      <fieldset
        disabled={isPending}
        className="space-y-4 rounded-xl border border-[#c59b27]/45 bg-white p-4 transition-opacity disabled:opacity-75 sm:p-5"
      >
        <legend className="px-1.5 font-display text-xl font-bold text-[#0b1d3a]">
          Quick Check-In{" "}
          <span className="font-sans text-xs font-semibold tracking-wider text-[#705103] uppercase">
            &middot; 3 Required Fields
          </span>
        </legend>

        <fieldset
          aria-describedby={
            visitTypeError ? `${idPrefix}-visit-type-error` : undefined
          }
        >
          <legend className="block text-sm font-semibold text-[#0b1d3a]">
            I am a <span className="text-[#8b1e2d]">*</span>
          </legend>
          <div className="mt-2 grid gap-2.5 sm:grid-cols-3">
            {VISIT_TYPE_OPTIONS.map((option) => {
              const optionId = `${idPrefix}-visit-${option.value}`;
              return (
                <div key={option.value}>
                  <input
                    id={optionId}
                    name="visit_type"
                    type="radio"
                    value={option.value}
                    defaultChecked={
                      (draft?.visit_type || "first_timer") === option.value
                    }
                    className="peer sr-only"
                  />
                  <label
                    htmlFor={optionId}
                    className="flex min-h-12 cursor-pointer flex-col justify-center rounded-xl border border-[#0b1d3a]/25 bg-[#faf9f6] px-3.5 py-2.5 text-sm font-semibold text-[#0b1d3a] transition-colors hover:bg-[#f2eee6] peer-checked:border-[#0b1d3a] peer-checked:bg-[#0b1d3a] peer-checked:text-white peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#9a7209]"
                  >
                    <span>{option.label}</span>
                    <span className="mt-0.5 text-[11px] font-normal opacity-80">
                      {option.hint}
                    </span>
                  </label>
                </div>
              );
            })}
          </div>
          {visitTypeError ? (
            <p
              id={`${idPrefix}-visit-type-error`}
              className="mt-1.5 text-xs font-medium text-[#8b1e2d]"
            >
              {visitTypeError}
            </p>
          ) : null}
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor={`${idPrefix}-full-name`}
              className="block text-sm font-semibold text-[#0b1d3a]"
            >
              Full Name <span className="text-[#8b1e2d]">*</span>
            </label>
            <input
              id={`${idPrefix}-full-name`}
              name="full_name"
              type="text"
              required
              maxLength={120}
              autoComplete="name"
              defaultValue={draft?.full_name ?? ""}
              placeholder="e.g., Adewale Chinedu"
              aria-invalid={fullNameError ? "true" : "false"}
              aria-describedby={
                fullNameError ? `${idPrefix}-full-name-error` : undefined
              }
              className={INPUT_CLASS}
            />
            {fullNameError ? (
              <p
                id={`${idPrefix}-full-name-error`}
                className="mt-1 text-xs font-medium text-[#8b1e2d]"
              >
                {fullNameError}
              </p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-phone`}
              className="block text-sm font-semibold text-[#0b1d3a]"
            >
              Phone / WhatsApp Number <span className="text-[#8b1e2d]">*</span>
            </label>
            <input
              id={`${idPrefix}-phone`}
              name="phone"
              type="tel"
              inputMode="tel"
              required
              maxLength={30}
              autoComplete="tel"
              defaultValue={draft?.phone ?? ""}
              placeholder="0803 000 0000"
              aria-invalid={phoneError ? "true" : "false"}
              aria-describedby={
                phoneError ? `${idPrefix}-phone-error` : undefined
              }
              className={INPUT_CLASS}
            />
            {phoneError ? (
              <p
                id={`${idPrefix}-phone-error`}
                className="mt-1 text-xs font-medium text-[#8b1e2d]"
              >
                {phoneError}
              </p>
            ) : null}
          </div>
        </div>
      </fieldset>

      {/* Section 2: About You (Optional) */}
      <fieldset
        disabled={isPending}
        className="space-y-4 rounded-xl border border-[#0b1d3a]/15 bg-white p-4 transition-opacity disabled:opacity-75 sm:p-5"
      >
        <legend className="px-1.5 font-display text-xl font-bold text-[#0b1d3a]">
          About You{" "}
          <span className="font-sans text-xs font-medium text-[#475569]">
            (Optional)
          </span>
        </legend>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label
              htmlFor={`${idPrefix}-title`}
              className="block text-sm font-semibold text-[#0b1d3a]"
            >
              Title
            </label>
            <select
              id={`${idPrefix}-title`}
              name="title"
              autoComplete="honorific-prefix"
              defaultValue={draft?.title ?? ""}
              className={INPUT_CLASS}
            >
              <option value="">Select title</option>
              {FIRST_TIMER_TITLES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor={`${idPrefix}-email`}
              className="block text-sm font-semibold text-[#0b1d3a]"
            >
              Email Address
            </label>
            <p id={`${idPrefix}-email-help`} className="mt-0.5 text-xs text-[#475569]">
              Add your email to receive our Mount Zion welcome note &amp;
              service times.
            </p>
            <input
              id={`${idPrefix}-email`}
              name="email"
              type="email"
              maxLength={160}
              autoComplete="email"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              defaultValue={draft?.email ?? ""}
              placeholder="you@example.com"
              aria-invalid={emailError ? "true" : "false"}
              aria-describedby={
                emailError
                  ? `${idPrefix}-email-help ${idPrefix}-email-error`
                  : `${idPrefix}-email-help`
              }
              className={INPUT_CLASS}
            />
            {emailError ? (
              <p
                id={`${idPrefix}-email-error`}
                className="mt-1 text-xs font-medium text-[#8b1e2d]"
              >
                {emailError}
              </p>
            ) : null}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <span className="block text-sm font-semibold text-[#0b1d3a]">
              Birthday (Day &amp; Month)
            </span>
            <div className="mt-1.5 grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor={`${idPrefix}-birth-month`}
                  className="visually-hidden"
                >
                  Birth Month
                </label>
                <select
                  id={`${idPrefix}-birth-month`}
                  name="birth_month"
                  value={birthMonth}
                  onChange={(event) =>
                    handleBirthMonthChange(event.target.value)
                  }
                  aria-invalid={birthMonthError ? "true" : "false"}
                  aria-describedby={
                    birthMonthError ? `${idPrefix}-birth-month-error` : undefined
                  }
                  className={`${INPUT_CLASS} mt-0`}
                >
                  <option value="">Month</option>
                  {BIRTH_MONTHS.map((month) => (
                    <option key={month.value} value={String(month.value)}>
                      {month.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor={`${idPrefix}-birth-day`}
                  className="visually-hidden"
                >
                  Birth Day
                </label>
                <select
                  id={`${idPrefix}-birth-day`}
                  name="birth_day"
                  value={birthDay}
                  onChange={(event) => setBirthDay(event.target.value)}
                  aria-invalid={birthDayError ? "true" : "false"}
                  aria-describedby={
                    birthDayError ? `${idPrefix}-birth-day-error` : undefined
                  }
                  className={`${INPUT_CLASS} mt-0`}
                >
                  <option value="">Day</option>
                  {Array.from({ length: maxDays }, (_, idx) => idx + 1).map(
                    (dayNum) => (
                      <option key={dayNum} value={String(dayNum)}>
                        {dayNum}
                      </option>
                    )
                  )}
                </select>
              </div>
            </div>
            {birthMonthError ? (
              <p
                id={`${idPrefix}-birth-month-error`}
                className="mt-1 text-xs font-medium text-[#8b1e2d]"
              >
                {birthMonthError}
              </p>
            ) : null}
            {birthDayError ? (
              <p
                id={`${idPrefix}-birth-day-error`}
                className="mt-1 text-xs font-medium text-[#8b1e2d]"
              >
                {birthDayError}
              </p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-marital-status`}
              className="block text-sm font-semibold text-[#0b1d3a]"
            >
              Marital Status
            </label>
            <select
              id={`${idPrefix}-marital-status`}
              name="marital_status"
              defaultValue={draft?.marital_status ?? ""}
              className={INPUT_CLASS}
            >
              <option value="">Select marital status</option>
              {FIRST_TIMER_MARITAL_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {FIRST_TIMER_MARITAL_STATUS_LABELS[status]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <fieldset>
          <legend className="block text-sm font-semibold text-[#0b1d3a]">
            Age Group
          </legend>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {FIRST_TIMER_AGE_GROUPS.map((group) => {
              const groupId = `${idPrefix}-age-${group}`;
              return (
                <div key={group}>
                  <input
                    id={groupId}
                    name="age_group"
                    type="radio"
                    value={group}
                    defaultChecked={draft?.age_group === group}
                    className="peer sr-only"
                  />
                  <label
                    htmlFor={groupId}
                    className="flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-[#0b1d3a]/20 bg-[#faf9f6] px-3 py-2 text-center text-sm font-medium text-[#0b1d3a] transition-colors hover:bg-[#f2eee6] peer-checked:border-[#16325c] peer-checked:bg-[#16325c] peer-checked:font-semibold peer-checked:text-white peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#9a7209]"
                  >
                    {FIRST_TIMER_AGE_GROUP_LABELS[group]}
                  </label>
                </div>
              );
            })}
            <div key="unspecified">
              <input
                id={`${idPrefix}-age-unspecified`}
                name="age_group"
                type="radio"
                value=""
                defaultChecked={!draft?.age_group}
                className="peer sr-only"
              />
              <label
                htmlFor={`${idPrefix}-age-unspecified`}
                className="flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-[#0b1d3a]/20 bg-[#faf9f6] px-3 py-2 text-center text-sm font-medium text-[#0b1d3a] transition-colors hover:bg-[#f2eee6] peer-checked:border-[#16325c] peer-checked:bg-[#16325c] peer-checked:font-semibold peer-checked:text-white peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#9a7209]"
              >
                Prefer not to say
              </label>
            </div>
          </div>
        </fieldset>

        <div>
          <label
            htmlFor={`${idPrefix}-occupation`}
            className="block text-sm font-semibold text-[#0b1d3a]"
          >
            Occupation / Profession
          </label>
          <input
            id={`${idPrefix}-occupation`}
            name="occupation"
            type="text"
            maxLength={120}
            autoComplete="organization-title"
            defaultValue={draft?.occupation ?? ""}
            placeholder="e.g., Software Engineer, Student, Entrepreneur"
            className={INPUT_CLASS}
          />
        </div>
      </fieldset>

      {/* Section 3: Visitation & Spiritual Care (Optional) */}
      <fieldset
        disabled={isPending}
        className="space-y-4 rounded-xl border border-[#0b1d3a]/15 bg-white p-4 transition-opacity disabled:opacity-75 sm:p-5"
      >
        <legend className="px-1.5 font-display text-xl font-bold text-[#0b1d3a]">
          Visitation &amp; Spiritual Care{" "}
          <span className="font-sans text-xs font-medium text-[#475569]">
            (Optional)
          </span>
        </legend>

        <div>
          <label
            htmlFor={`${idPrefix}-home-address`}
            className="block text-sm font-semibold text-[#0b1d3a]"
          >
            Home Address
          </label>
          <textarea
            id={`${idPrefix}-home-address`}
            name="home_address"
            rows={2}
            maxLength={300}
            autoComplete="street-address"
            defaultValue={draft?.home_address ?? ""}
            placeholder="Street address & area (for visitation only)"
            aria-invalid={homeAddressError ? "true" : "false"}
            aria-describedby={
              homeAddressError ? `${idPrefix}-home-address-error` : undefined
            }
            className={INPUT_CLASS}
          />
          {homeAddressError ? (
            <p
              id={`${idPrefix}-home-address-error`}
              className="mt-1 text-xs font-medium text-[#8b1e2d]"
            >
              {homeAddressError}
            </p>
          ) : null}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor={`${idPrefix}-nearest-bus-stop`}
              className="block text-sm font-semibold text-[#0b1d3a]"
            >
              Nearest Bus Stop
            </label>
            <input
              id={`${idPrefix}-nearest-bus-stop`}
              name="nearest_bus_stop"
              type="text"
              maxLength={150}
              defaultValue={draft?.nearest_bus_stop ?? ""}
              placeholder="e.g., Ifako, Gbagada, Charley Boy"
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-time-at-home`}
              className="block text-sm font-semibold text-[#0b1d3a]"
            >
              Best Time Available at Home
            </label>
            <input
              id={`${idPrefix}-time-at-home`}
              name="time_available_at_home"
              type="text"
              maxLength={120}
              defaultValue={draft?.time_available_at_home ?? ""}
              placeholder="e.g., Weekdays 6 PM, Saturdays 10 AM–2 PM"
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div className="rounded-xl border border-[#0b1d3a]/15 bg-[#faf9f6] p-3.5">
          <div className="flex items-start gap-3">
            <input
              id={`${idPrefix}-needs-counseling`}
              name="needs_counseling"
              type="checkbox"
              defaultChecked={draft?.needs_counseling ?? false}
              className="mt-0.5 size-5 shrink-0 rounded border-[#0b1d3a]/35 text-[#0b1d3a] accent-[#0b1d3a]"
            />
            <label
              htmlFor={`${idPrefix}-needs-counseling`}
              className="cursor-pointer text-sm font-semibold text-[#0b1d3a]"
            >
              Would you like to speak with a Pastor or Counselor?
            </label>
          </div>
        </div>

        <fieldset>
          <legend className="block text-sm font-semibold text-[#0b1d3a]">
            Are you born again?
          </legend>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
            {BORN_AGAIN_OPTIONS.map((option) => {
              const radioId = `${idPrefix}-born-again-${option.value}`;
              return (
                <div key={option.value}>
                  <input
                    id={radioId}
                    name="is_born_again"
                    type="radio"
                    value={option.value}
                    checked={isBornAgain === option.value}
                    onChange={() => setIsBornAgain(option.value)}
                    className="peer sr-only"
                  />
                  <label
                    htmlFor={radioId}
                    className="flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-[#0b1d3a]/20 bg-[#faf9f6] px-3 py-2 text-sm font-medium text-[#0b1d3a] transition-colors hover:bg-[#f2eee6] peer-checked:border-[#16325c] peer-checked:bg-[#16325c] peer-checked:font-semibold peer-checked:text-white peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#9a7209]"
                  >
                    {option.label}
                  </label>
                </div>
              );
            })}
          </div>
        </fieldset>

        {/* Progressive disclosure: When & Where appear smoothly only when "Yes" is selected */}
        <div
          aria-hidden={!showBornAgainDetails}
          inert={!showBornAgainDetails || undefined}
          className={`grid transition-[grid-template-rows,opacity] duration-200 motion-reduce:transition-none ${
            showBornAgainDetails
              ? "visible grid-rows-[1fr] opacity-100"
              : "invisible grid-rows-[0fr] opacity-0"
          }`}
        >
          <div className="overflow-hidden">
            <div className="grid gap-4 border-t border-[#0b1d3a]/10 pt-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor={`${idPrefix}-born-again-when`}
                  className="block text-sm font-semibold text-[#0b1d3a]"
                >
                  When did you give your life to Christ?
                </label>
                <input
                  id={`${idPrefix}-born-again-when`}
                  name="born_again_when"
                  type="text"
                  maxLength={120}
                  defaultValue={draft?.born_again_when ?? ""}
                  placeholder="e.g., Today, March 2024"
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label
                  htmlFor={`${idPrefix}-born-again-where`}
                  className="block text-sm font-semibold text-[#0b1d3a]"
                >
                  Where?
                </label>
                <input
                  id={`${idPrefix}-born-again-where`}
                  name="born_again_where"
                  type="text"
                  maxLength={160}
                  defaultValue={draft?.born_again_where ?? ""}
                  placeholder="e.g., RCCG Mount Zion Parish"
                  className={INPUT_CLASS}
                />
              </div>
            </div>
          </div>
        </div>
      </fieldset>

      <div className="flex items-start gap-2.5 rounded-xl border border-[#0b1d3a]/15 bg-[#f2eee6] p-3.5 text-xs leading-relaxed text-[#16325c]">
        <Lock className="mt-0.5 size-4 shrink-0 text-[#9a7209]" aria-hidden="true" />
        <span>
          Pastoral Privacy Notice (NDPR): Your details are kept strictly
          confidential by RCCG Mount Zion Parish pastors and evangelism follow-up
          workers and are never published online.
        </span>
      </div>

      {!isOnline ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 rounded-lg border border-[#c59b27]/50 bg-[#f3e4b2]/45 px-3.5 py-2.5 text-xs font-semibold text-[#5c4302]"
        >
          <WifiOff aria-hidden="true" className="size-4 shrink-0" />
          <span>
            You are offline. Your welcome card stays safe here — reconnect to the
            internet to submit.
          </span>
        </div>
      ) : null}

      <TapSubmitButton
        type="submit"
        variant="primary"
        size="lg"
        disabled={isPending || !isOnline}
        className="w-full"
      >
        <Send className="size-4" aria-hidden="true" />
        <span>
          {!isOnline
            ? "Reconnect to internet to submit"
            : isPending
              ? "Submitting Welcome Card..."
              : "Submit Welcome Card"}
        </span>
      </TapSubmitButton>
    </form>
  );
}

export function FirstTimerForm() {
  const idPrefix = useId();
  const { showToast } = useToast();
  const isOnline = useOnlineStatus();
  const [dismissedSuccessCount, setDismissedSuccessCount] = useState(0);
  const [resetEpoch, setResetEpoch] = useState(0);
  const [transportError, setTransportError] = useState<string | null>(null);
  const confirmationRef = useRef<HTMLDivElement>(null);
  const transportErrorRef = useRef<HTMLDivElement>(null);

  const [state, formAction, isPending] = useActionState(
    async (prev: FirstTimerActionState, formData: FormData) => {
      setTransportError(null);
      try {
        const result = await submitFirstTimerAction(prev, formData);

        if (result.status === "success") {
          showToast({
            tone: "success",
            title: "You are welcome in Jesus Name",
            description: result.message,
          });
        } else if (result.status === "error" && result.message) {
          showToast({
            tone: "error",
            title: "Could not submit welcome card",
            description: result.message,
          });
        }

        return result;
      } catch {
        const fallbackMessage =
          "We lost connection before confirming whether your welcome card was saved. Your details below are preserved so you can retry manually or check with an usher.";
        setTransportError(fallbackMessage);
        showToast({
          tone: "error",
          title: "Submission connection interrupted",
          description: fallbackMessage,
        });
        return {
          status: "error" as const,
          submissionCount: (prev.submissionCount ?? 0) + 1,
          message: fallbackMessage,
          values: extractDraftValuesFromFormData(formData),
        };
      }
    },
    INITIAL_STATE
  );

  const showConfirmation =
    state.status === "success" &&
    (state.submissionCount ?? 0) > dismissedSuccessCount;

  useEffect(() => {
    if (showConfirmation) {
      confirmationRef.current?.focus();
    }
  }, [showConfirmation, state.submissionCount]);

  useEffect(() => {
    if (transportError) {
      transportErrorRef.current?.focus();
    }
  }, [transportError, state.submissionCount]);

  const hasCurrentSubmissionError =
    !transportError &&
    (state.submissionCount ?? 0) > dismissedSuccessCount &&
    state.status === "error";

  const focusOnMount: "none" | "error" | "new-card" = hasCurrentSubmissionError
    ? "error"
    : resetEpoch > 0 && (state.submissionCount ?? 0) === dismissedSuccessCount
      ? "new-card"
      : "none";

  if (showConfirmation) {
    return (
      <div
        ref={confirmationRef}
        tabIndex={-1}
        role="status"
        aria-live="polite"
        data-testid="welcome-confirmation-card"
        className="space-y-5 rounded-2xl border border-emerald-800/30 bg-emerald-50/85 p-6 text-[#0b1d3a] focus:outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#9a7209]"
      >
        <div className="flex items-start gap-3">
          <CheckCircle2
            className="mt-1 size-6 shrink-0 text-emerald-800"
            aria-hidden="true"
          />
          <div className="space-y-1.5">
            <p className="text-xs font-bold tracking-[0.14em] text-[#705103] uppercase">
              Welcome Card Received
            </p>
            <h3 className="font-display text-2xl font-bold text-[#0b1d3a] sm:text-3xl">
              You are welcome in Jesus Name &mdash; Jesus is Lord
            </h3>
            <p className="text-sm leading-relaxed text-[#16325c]">
              {state.submittedName
                ? `Thank you, ${state.submittedName}! `
                : ""}
              {state.message}
              {state.emailSent
                ? " We have also sent a welcome email with our parish service schedule and directions."
                : ""}
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-[#0b1d3a]/15 bg-white p-4 text-sm text-[#16325c]">
          <div className="flex items-center gap-2 font-bold text-[#0b1d3a]">
            <CalendarClock
              className="size-4 text-[#9a7209]"
              aria-hidden="true"
            />
            <span>Worship With Us Again</span>
          </div>
          <ul className="mt-2 space-y-1 text-xs sm:text-sm">
            <li>
              <strong>Sundays:</strong> 7:30 AM &amp; 9:45 AM (Sunday School
              9:00 AM)
            </li>
            <li>
              <strong>Tuesdays &amp; Thursdays:</strong> 6:30 PM (Wisdom Class
              &amp; PPP)
            </li>
            <li>
              <strong>Sanctuary:</strong> 45 Yetunde Brown Street, Ifako,
              Gbagada, Lagos
            </li>
          </ul>
        </div>

        <div className="flex flex-wrap gap-3">
          <Link
            href="/hymns"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#0b1d3a] px-4 py-2 text-sm font-semibold text-white hover:bg-[#16325c]"
          >
            <Music className="size-4" aria-hidden="true" />
            <span>Open Digital Hymnal</span>
          </Link>
          <Link
            href="/sermons?segment=daily-devotionals"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#0b1d3a]/25 bg-white px-4 py-2 text-sm font-semibold text-[#0b1d3a] hover:bg-[#f2eee6]"
          >
            <BookOpen className="size-4 text-[#9a7209]" aria-hidden="true" />
            <span>Read Daily Devotionals</span>
          </Link>
        </div>

        <div className="border-t border-emerald-900/15 pt-4">
          <Button
            type="button"
            variant="ghost"
            size="md"
            onClick={() => {
              setTransportError(null);
              setDismissedSuccessCount(state.submissionCount ?? 0);
              setResetEpoch((n) => n + 1);
            }}
            className="text-xs font-semibold text-[#16325c]"
          >
            <RefreshCw className="size-3.5" aria-hidden="true" />
            <span>Submit another card (for a family member)</span>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-xs font-semibold text-[#705103]">
        <HeartHandshake className="size-4 text-[#9a7209]" aria-hidden="true" />
        <span>
          Mirrors our physical green Welcome Card &mdash; takes under 30 seconds
        </span>
      </div>

      {transportError ? (
        <div
          ref={transportErrorRef}
          tabIndex={-1}
          role="alert"
          data-testid="welcome-transport-error"
          className="rounded-lg border border-[#8b1e2d]/40 bg-[#8b1e2d]/10 px-4 py-3 text-sm font-medium text-[#721623] focus:outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#9a7209]"
        >
          {transportError}
        </div>
      ) : null}

      <FirstTimerFormFields
        key={`${resetEpoch}-${state.submissionCount ?? 0}`}
        idPrefix={idPrefix}
        draft={
          (state.submissionCount ?? 0) > dismissedSuccessCount &&
          state.status === "error"
            ? state.values
            : undefined
        }
        errors={
          (state.submissionCount ?? 0) > dismissedSuccessCount
            ? state.fieldErrors
            : undefined
        }
        formErrorBanner={
          hasCurrentSubmissionError ? state.message : undefined
        }
        focusOnMount={focusOnMount}
        isPending={isPending}
        isOnline={isOnline}
        formAction={formAction}
      />
    </div>
  );
}
