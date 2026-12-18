"use client";

import { CheckCircle2, Send, ShieldCheck, WifiOff } from "lucide-react";
import { useActionState, useId } from "react";
import {
  submitTestimonyAction,
  type TestimonyActionState,
} from "@/app/(public)/testimonies/actions";
import { TapSubmitButton } from "@/components/motion/TapButton";
import { useToast } from "@/components/ui/ToastRegion";
import { useOnlineStatus } from "@/lib/offline/use-online-status";
import { TESTIMONY_CATEGORIES } from "@/lib/validators/testimony";

const INITIAL_STATE: TestimonyActionState = {
  status: "idle",
  submissionCount: 0,
};

const INPUT_CLASS =
  "mt-1.5 block min-h-11 w-full rounded-lg border border-[#0b1d3a]/25 bg-white px-3.5 py-2.5 text-sm text-[#0b1d3a] placeholder:text-[#475569]/75 focus:border-[#0b1d3a]";

const CHECKBOX_CLASS =
  "mt-0.5 size-5 shrink-0 rounded border-[#0b1d3a]/35 text-[#0b1d3a] accent-[#0b1d3a]";

function getFirstError(
  fieldErrors: TestimonyActionState["fieldErrors"],
  field: string
): string | undefined {
  return fieldErrors?.[field]?.[0];
}

export function TestimonyForm() {
  const idPrefix = useId();
  const { showToast } = useToast();
  const isOnline = useOnlineStatus();

  const [state, formAction, isPending] = useActionState(
    async (prev: TestimonyActionState, formData: FormData) => {
      const result = await submitTestimonyAction(prev, formData);

      if (result.status === "success") {
        showToast({
          tone: "success",
          title: "Testimony received",
          description: result.message,
        });
      } else if (result.status === "error" && result.message) {
        showToast({
          tone: "error",
          title: "Submission could not be completed",
          description: result.message,
        });
      }

      return result;
    },
    INITIAL_STATE
  );

  const errors = state.fieldErrors;
  const draft = state.values;
  const authorNameError = getFirstError(errors, "author_name");
  const authorEmailError = getFirstError(errors, "author_email");
  const authorPhoneError = getFirstError(errors, "author_phone");
  const categoryError = getFirstError(errors, "category");
  const titleError = getFirstError(errors, "title");
  const bodyError = getFirstError(errors, "body");
  const consentError = getFirstError(errors, "consent_read_in_service");

  return (
    <form action={formAction} noValidate className="relative space-y-5">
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

      {state.status === "error" && state.message ? (
        <div
          role="alert"
          className="rounded-lg border border-[#8b1e2d]/35 bg-[#8b1e2d]/10 px-4 py-3 text-sm font-medium text-[#721623]"
        >
          {state.message}
        </div>
      ) : null}

      <div key={state.submissionCount ?? 0} className="space-y-5">
        <div>
          <label
            htmlFor={`${idPrefix}-author-name`}
            className="block text-sm font-semibold text-[#0b1d3a]"
          >
            Your Full Name <span className="text-[#8b1e2d]">*</span>
          </label>
          <input
            id={`${idPrefix}-author-name`}
            name="author_name"
            type="text"
            required
            minLength={2}
            maxLength={120}
            autoComplete="name"
            defaultValue={draft?.author_name ?? ""}
            placeholder="e.g., Sister Grace Adeyemi"
            aria-invalid={Boolean(authorNameError)}
            aria-describedby={
              authorNameError ? `${idPrefix}-author-name-error` : undefined
            }
            className={INPUT_CLASS}
          />
          {authorNameError ? (
            <p
              id={`${idPrefix}-author-name-error`}
              className="mt-1.5 text-xs font-medium text-[#8b1e2d]"
            >
              {authorNameError}
            </p>
          ) : null}
        </div>

        <div className="rounded-xl border border-[#0b1d3a]/15 bg-[#faf9f6] p-3.5">
          <div className="flex items-start gap-3">
            <input
              id={`${idPrefix}-is-anonymous`}
              name="is_anonymous"
              type="checkbox"
              defaultChecked={draft?.is_anonymous ?? false}
              aria-describedby={`${idPrefix}-anonymous-help`}
              className={CHECKBOX_CLASS}
            />
            <label
              htmlFor={`${idPrefix}-is-anonymous`}
              className="cursor-pointer text-sm font-semibold text-[#0b1d3a]"
            >
              Publish anonymously as &ldquo;Anonymous Member&rdquo;
            </label>
          </div>
          <p
            id={`${idPrefix}-anonymous-help`}
            className="mt-1.5 pl-8 text-xs leading-relaxed text-[#475569]"
          >
            Your name is shared strictly with the Pastorate for
            verification and never shown publicly when checked.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor={`${idPrefix}-author-email`}
              className="block text-sm font-semibold text-[#0b1d3a]"
            >
              Email Address{" "}
              <span className="font-normal text-[#475569]">(optional)</span>
            </label>
            <input
              id={`${idPrefix}-author-email`}
              name="author_email"
              type="email"
              maxLength={160}
              autoComplete="email"
              defaultValue={draft?.author_email ?? ""}
              placeholder="you@example.com"
              aria-invalid={Boolean(authorEmailError)}
              aria-describedby={
                authorEmailError ? `${idPrefix}-author-email-error` : undefined
              }
              className={INPUT_CLASS}
            />
            {authorEmailError ? (
              <p
                id={`${idPrefix}-author-email-error`}
                className="mt-1.5 text-xs font-medium text-[#8b1e2d]"
              >
                {authorEmailError}
              </p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-author-phone`}
              className="block text-sm font-semibold text-[#0b1d3a]"
            >
              Phone Number{" "}
              <span className="font-normal text-[#475569]">(optional)</span>
            </label>
            <input
              id={`${idPrefix}-author-phone`}
              name="author_phone"
              type="tel"
              maxLength={40}
              autoComplete="tel"
              defaultValue={draft?.author_phone ?? ""}
              placeholder="+234 800 000 0000"
              aria-invalid={Boolean(authorPhoneError)}
              aria-describedby={
                authorPhoneError ? `${idPrefix}-author-phone-error` : undefined
              }
              className={INPUT_CLASS}
            />
            {authorPhoneError ? (
              <p
                id={`${idPrefix}-author-phone-error`}
                className="mt-1.5 text-xs font-medium text-[#8b1e2d]"
              >
                {authorPhoneError}
              </p>
            ) : null}
          </div>
        </div>

        <div>
          <label
            htmlFor={`${idPrefix}-category`}
            className="block text-sm font-semibold text-[#0b1d3a]"
          >
            Testimony Category <span className="text-[#8b1e2d]">*</span>
          </label>
          <select
            id={`${idPrefix}-category`}
            name="category"
            required
            defaultValue={draft?.category ?? ""}
            aria-invalid={Boolean(categoryError)}
            aria-describedby={
              categoryError ? `${idPrefix}-category-error` : undefined
            }
            className={INPUT_CLASS}
          >
            <option value="" disabled>
              Select a category
            </option>
            {TESTIMONY_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
          {categoryError ? (
            <p
              id={`${idPrefix}-category-error`}
              className="mt-1.5 text-xs font-medium text-[#8b1e2d]"
            >
              {categoryError}
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor={`${idPrefix}-title`}
            className="block text-sm font-semibold text-[#0b1d3a]"
          >
            Testimony Headline <span className="text-[#8b1e2d]">*</span>
          </label>
          <input
            id={`${idPrefix}-title`}
            name="title"
            type="text"
            required
            minLength={4}
            maxLength={140}
            defaultValue={draft?.title ?? ""}
            placeholder="e.g., Divine Healing & Career Breakthrough"
            aria-invalid={Boolean(titleError)}
            aria-describedby={
              titleError ? `${idPrefix}-title-error` : undefined
            }
            className={INPUT_CLASS}
          />
          {titleError ? (
            <p
              id={`${idPrefix}-title-error`}
              className="mt-1.5 text-xs font-medium text-[#8b1e2d]"
            >
              {titleError}
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor={`${idPrefix}-body`}
            className="block text-sm font-semibold text-[#0b1d3a]"
          >
            Your Testimony <span className="text-[#8b1e2d]">*</span>
          </label>
          <textarea
            id={`${idPrefix}-body`}
            name="body"
            rows={5}
            required
            minLength={20}
            maxLength={4000}
            defaultValue={draft?.body ?? ""}
            placeholder="Share what the Lord has done for you and your family..."
            aria-invalid={Boolean(bodyError)}
            aria-describedby={
              bodyError ? `${idPrefix}-body-error` : `${idPrefix}-body-help`
            }
            className={INPUT_CLASS}
          />
          <p id={`${idPrefix}-body-help`} className="mt-1 text-xs text-[#475569]">
            Minimum 20 characters. Please avoid sharing sensitive bank or
            identity numbers.
          </p>
          {bodyError ? (
            <p
              id={`${idPrefix}-body-error`}
              className="mt-1 text-xs font-medium text-[#8b1e2d]"
            >
              {bodyError}
            </p>
          ) : null}
        </div>

        <fieldset className="space-y-3 rounded-xl border border-[#0b1d3a]/15 bg-[#faf9f6] p-4">
          <legend className="px-1 text-sm font-bold text-[#0b1d3a]">
            Sharing Permissions (select at least one)
          </legend>

          <div className="flex items-start gap-3">
            <input
              id={`${idPrefix}-consent-service`}
              name="consent_read_in_service"
              type="checkbox"
              defaultChecked={draft ? draft.consent_read_in_service : true}
              aria-invalid={Boolean(consentError)}
              aria-describedby={
                consentError ? `${idPrefix}-consent-error` : undefined
              }
              className={CHECKBOX_CLASS}
            />
            <label
              htmlFor={`${idPrefix}-consent-service`}
              className="cursor-pointer text-sm leading-snug text-[#0b1d3a]"
            >
              <span className="font-semibold">
                Allow sharing during Sunday Thanksgiving Service
              </span>
              <span className="mt-0.5 block text-xs text-[#475569]">
                Includes your testimony in the Sunday pulpit reading packet.
              </span>
            </label>
          </div>

          <div className="flex items-start gap-3">
            <input
              id={`${idPrefix}-consent-online`}
              name="consent_publish_online"
              type="checkbox"
              defaultChecked={draft ? draft.consent_publish_online : true}
              className={CHECKBOX_CLASS}
            />
            <label
              htmlFor={`${idPrefix}-consent-online`}
              className="cursor-pointer text-sm leading-snug text-[#0b1d3a]"
            >
              <span className="font-semibold">
                Allow publishing on the parish website
              </span>
              <span className="mt-0.5 block text-xs text-[#475569]">
                Appears on this page only after pastoral approval.
              </span>
            </label>
          </div>

          {consentError ? (
            <p
              id={`${idPrefix}-consent-error`}
              className="text-xs font-medium text-[#8b1e2d]"
            >
              {consentError}
            </p>
          ) : null}
        </fieldset>
      </div>

      <div className="flex items-center gap-2 text-xs text-[#475569]">
        <ShieldCheck
          className="size-4 shrink-0 text-[#9a7209]"
          aria-hidden="true"
        />
        <span>
          Contact details remain private to the Pastorate and are never
          published.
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
            You are offline. Your testimony stays safe here — reconnect to the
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
              ? "Submitting Testimony..."
              : "Submit Testimony"}
        </span>
      </TapSubmitButton>

      <div aria-live="polite" role="status" className="min-h-1">
        {state.status === "success" && state.message ? (
          <div className="flex items-start gap-2.5 rounded-lg border border-emerald-800/30 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-950">
            <CheckCircle2
              className="mt-0.5 size-4 shrink-0 text-emerald-800"
              aria-hidden="true"
            />
            <span>{state.message}</span>
          </div>
        ) : null}
      </div>
    </form>
  );
}
