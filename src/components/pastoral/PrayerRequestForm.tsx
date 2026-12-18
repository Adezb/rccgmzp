"use client";

import { CheckCircle2, Lock, Send, WifiOff } from "lucide-react";
import { useActionState, useId } from "react";
import {
  submitPrayerRequestAction,
  type PrayerActionState,
} from "@/app/(public)/prayer-request/actions";
import { TapSubmitButton } from "@/components/motion/TapButton";
import { useToast } from "@/components/ui/ToastRegion";
import { useOnlineStatus } from "@/lib/offline/use-online-status";

const INITIAL_STATE: PrayerActionState = {
  status: "idle",
  submissionCount: 0,
};

const INPUT_CLASS =
  "mt-1.5 block min-h-11 w-full rounded-lg border border-[#0b1d3a]/25 bg-white px-3.5 py-2.5 text-sm text-[#0b1d3a] placeholder:text-[#475569]/75 focus:border-[#0b1d3a]";

function getFirstError(
  fieldErrors: PrayerActionState["fieldErrors"],
  field: string
): string | undefined {
  return fieldErrors?.[field]?.[0];
}

export function PrayerRequestForm() {
  const idPrefix = useId();
  const { showToast } = useToast();
  const isOnline = useOnlineStatus();

  const [state, formAction, isPending] = useActionState(
    async (prev: PrayerActionState, formData: FormData) => {
      const result = await submitPrayerRequestAction(prev, formData);

      if (result.status === "success") {
        showToast({
          tone: "success",
          title: "Prayer request received",
          description: result.message,
        });
      } else if (result.status === "error" && result.message) {
        showToast({
          tone: "error",
          title: "Could not submit prayer request",
          description: result.message,
        });
      }

      return result;
    },
    INITIAL_STATE
  );

  const errors = state.fieldErrors;
  const draft = state.values;
  const nameError = getFirstError(errors, "requester_name");
  const emailError = getFirstError(errors, "requester_email");
  const phoneError = getFirstError(errors, "requester_phone");
  const bodyError = getFirstError(errors, "request_body");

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
        <div className="rounded-xl border border-[#0b1d3a]/15 bg-[#faf9f6] p-3.5">
          <div className="flex items-start gap-3">
            <input
              id={`${idPrefix}-is-anonymous`}
              name="is_anonymous"
              type="checkbox"
              defaultChecked={draft?.is_anonymous ?? false}
              aria-describedby={`${idPrefix}-anonymous-help`}
              className="mt-0.5 size-5 shrink-0 rounded border-[#0b1d3a]/35 text-[#0b1d3a] accent-[#0b1d3a]"
            />
            <label
              htmlFor={`${idPrefix}-is-anonymous`}
              className="cursor-pointer text-sm font-semibold text-[#0b1d3a]"
            >
              Submit completely anonymously
            </label>
          </div>
          <p
            id={`${idPrefix}-anonymous-help`}
            className="mt-1.5 pl-8 text-xs leading-relaxed text-[#475569]"
          >
            When checked, your name, email, and phone details are discarded
            before storage so only your prayer point reaches the Pastorate.
          </p>
        </div>

        <div>
          <label
            htmlFor={`${idPrefix}-requester-name`}
            className="block text-sm font-semibold text-[#0b1d3a]"
          >
            Your Name{" "}
            <span className="font-normal text-[#475569]">(optional)</span>
          </label>
          <input
            id={`${idPrefix}-requester-name`}
            name="requester_name"
            type="text"
            maxLength={120}
            autoComplete="name"
            defaultValue={draft?.requester_name ?? ""}
            placeholder="Leave blank if submitting anonymously"
            aria-invalid={Boolean(nameError)}
            aria-describedby={nameError ? `${idPrefix}-name-error` : undefined}
            className={INPUT_CLASS}
          />
          {nameError ? (
            <p
              id={`${idPrefix}-name-error`}
              className="mt-1.5 text-xs font-medium text-[#8b1e2d]"
            >
              {nameError}
            </p>
          ) : null}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor={`${idPrefix}-requester-email`}
              className="block text-sm font-semibold text-[#0b1d3a]"
            >
              Email Address{" "}
              <span className="font-normal text-[#475569]">(optional)</span>
            </label>
            <input
              id={`${idPrefix}-requester-email`}
              name="requester_email"
              type="email"
              maxLength={160}
              autoComplete="email"
              defaultValue={draft?.requester_email ?? ""}
              placeholder="For pastoral follow-up"
              aria-invalid={Boolean(emailError)}
              aria-describedby={
                emailError ? `${idPrefix}-email-error` : undefined
              }
              className={INPUT_CLASS}
            />
            {emailError ? (
              <p
                id={`${idPrefix}-email-error`}
                className="mt-1.5 text-xs font-medium text-[#8b1e2d]"
              >
                {emailError}
              </p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-requester-phone`}
              className="block text-sm font-semibold text-[#0b1d3a]"
            >
              Phone Number{" "}
              <span className="font-normal text-[#475569]">(optional)</span>
            </label>
            <input
              id={`${idPrefix}-requester-phone`}
              name="requester_phone"
              type="tel"
              maxLength={40}
              autoComplete="tel"
              defaultValue={draft?.requester_phone ?? ""}
              placeholder="+234 800 000 0000"
              aria-invalid={Boolean(phoneError)}
              aria-describedby={
                phoneError ? `${idPrefix}-phone-error` : undefined
              }
              className={INPUT_CLASS}
            />
            {phoneError ? (
              <p
                id={`${idPrefix}-phone-error`}
                className="mt-1.5 text-xs font-medium text-[#8b1e2d]"
              >
                {phoneError}
              </p>
            ) : null}
          </div>
        </div>

        <div>
          <label
            htmlFor={`${idPrefix}-request-body`}
            className="block text-sm font-semibold text-[#0b1d3a]"
          >
            Your Prayer Request <span className="text-[#8b1e2d]">*</span>
          </label>
          <textarea
            id={`${idPrefix}-request-body`}
            name="request_body"
            rows={6}
            required
            minLength={10}
            maxLength={4000}
            defaultValue={draft?.request_body ?? ""}
            placeholder="Share your prayer burden or thanksgiving request in confidence..."
            aria-invalid={Boolean(bodyError)}
            aria-describedby={
              bodyError ? `${idPrefix}-body-error` : `${idPrefix}-body-help`
            }
            className={INPUT_CLASS}
          />
          <p id={`${idPrefix}-body-help`} className="mt-1 text-xs text-[#475569]">
            Minimum 10 characters. Every request is marked confidential and
            encrypted in transit.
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
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-[#0b1d3a]/15 bg-[#f2eee6] p-3.5 text-xs leading-relaxed text-[#16325c]">
        <Lock className="mt-0.5 size-4 shrink-0 text-[#9a7209]" aria-hidden="true" />
        <span>
          NDPR Privacy Guarantee: Prayer requests are never displayed on our
          website. Access is strictly restricted to authorised RCCG Mount Zion
          Parish pastoral leadership.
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
            You are offline. Your prayer request stays safe here — reconnect to
            the internet to submit.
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
              ? "Sending Confidential Request..."
              : "Submit Prayer Request"}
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
