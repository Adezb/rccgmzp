"use client";

import { CheckCircle2, Send, ShieldCheck, WifiOff } from "lucide-react";
import { useActionState, useId } from "react";
import {
  submitContactMessageAction,
  type ContactActionState,
} from "@/app/(public)/contact/actions";
import { TapSubmitButton } from "@/components/motion/TapButton";
import { useToast } from "@/components/ui/ToastRegion";
import { useOnlineStatus } from "@/lib/offline/use-online-status";

const INITIAL_STATE: ContactActionState = {
  status: "idle",
  submissionCount: 0,
};

const INPUT_CLASS =
  "mt-1.5 block min-h-11 w-full rounded-lg border border-[#0b1d3a]/25 bg-white px-3.5 py-2.5 text-sm text-[#0b1d3a] placeholder:text-[#475569]/75 focus:border-[#0b1d3a]";

function getFirstError(
  fieldErrors: ContactActionState["fieldErrors"],
  field: string
): string | undefined {
  return fieldErrors?.[field]?.[0];
}

export function ContactForm() {
  const idPrefix = useId();
  const { showToast } = useToast();
  const isOnline = useOnlineStatus();

  const [state, formAction, isPending] = useActionState(
    async (prev: ContactActionState, formData: FormData) => {
      const result = await submitContactMessageAction(prev, formData);

      if (result.status === "success") {
        showToast({
          tone: "success",
          title: "Message sent",
          description: result.message,
        });
      } else if (result.status === "error" && result.message) {
        showToast({
          tone: "error",
          title: "Could not send message",
          description: result.message,
        });
      }

      return result;
    },
    INITIAL_STATE
  );

  const errors = state.fieldErrors;
  const draft = state.values;
  const nameError = getFirstError(errors, "sender_name");
  const emailError = getFirstError(errors, "sender_email");
  const phoneError = getFirstError(errors, "sender_phone");
  const subjectError = getFirstError(errors, "subject");
  const bodyError = getFirstError(errors, "message_body");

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
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor={`${idPrefix}-sender-name`}
              className="block text-sm font-semibold text-[#0b1d3a]"
            >
              Your Name <span className="text-[#8b1e2d]">*</span>
            </label>
            <input
              id={`${idPrefix}-sender-name`}
              name="sender_name"
              type="text"
              required
              minLength={2}
              maxLength={120}
              autoComplete="name"
              defaultValue={draft?.sender_name ?? ""}
              placeholder="e.g., Brother Daniel Ogunleye"
              aria-invalid={Boolean(nameError)}
              aria-describedby={
                nameError ? `${idPrefix}-name-error` : undefined
              }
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

          <div>
            <label
              htmlFor={`${idPrefix}-sender-email`}
              className="block text-sm font-semibold text-[#0b1d3a]"
            >
              Email Address <span className="text-[#8b1e2d]">*</span>
            </label>
            <input
              id={`${idPrefix}-sender-email`}
              name="sender_email"
              type="email"
              required
              maxLength={160}
              autoComplete="email"
              defaultValue={draft?.sender_email ?? ""}
              placeholder="you@example.com"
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
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor={`${idPrefix}-sender-phone`}
              className="block text-sm font-semibold text-[#0b1d3a]"
            >
              Phone Number{" "}
              <span className="font-normal text-[#475569]">(optional)</span>
            </label>
            <input
              id={`${idPrefix}-sender-phone`}
              name="sender_phone"
              type="tel"
              maxLength={40}
              autoComplete="tel"
              defaultValue={draft?.sender_phone ?? ""}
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

          <div>
            <label
              htmlFor={`${idPrefix}-subject`}
              className="block text-sm font-semibold text-[#0b1d3a]"
            >
              Subject <span className="text-[#8b1e2d]">*</span>
            </label>
            <input
              id={`${idPrefix}-subject`}
              name="subject"
              type="text"
              required
              minLength={3}
              maxLength={150}
              defaultValue={draft?.subject ?? ""}
              placeholder="e.g., First-Time Visit or Joining a Department"
              aria-invalid={Boolean(subjectError)}
              aria-describedby={
                subjectError ? `${idPrefix}-subject-error` : undefined
              }
              className={INPUT_CLASS}
            />
            {subjectError ? (
              <p
                id={`${idPrefix}-subject-error`}
                className="mt-1.5 text-xs font-medium text-[#8b1e2d]"
              >
                {subjectError}
              </p>
            ) : null}
          </div>
        </div>

        <div>
          <label
            htmlFor={`${idPrefix}-message-body`}
            className="block text-sm font-semibold text-[#0b1d3a]"
          >
            Message <span className="text-[#8b1e2d]">*</span>
          </label>
          <textarea
            id={`${idPrefix}-message-body`}
            name="message_body"
            rows={5}
            required
            minLength={10}
            maxLength={4000}
            defaultValue={draft?.message_body ?? ""}
            placeholder="How can our Parish Office assist you today?"
            aria-invalid={Boolean(bodyError)}
            aria-describedby={
              bodyError ? `${idPrefix}-body-error` : undefined
            }
            className={INPUT_CLASS}
          />
          {bodyError ? (
            <p
              id={`${idPrefix}-body-error`}
              className="mt-1.5 text-xs font-medium text-[#8b1e2d]"
            >
              {bodyError}
            </p>
          ) : null}
        </div>
      </div>

      <div className="flex items-center gap-2 text-xs text-[#475569]">
        <ShieldCheck
          className="size-4 shrink-0 text-[#9a7209]"
          aria-hidden="true"
        />
        <span>
          Messages are routed privately to the Pastorate Office inbox and protected
          under NDPR standards.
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
            You are offline. Your draft stays safe here — reconnect to the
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
              ? "Sending Message..."
              : "Send Message"}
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
