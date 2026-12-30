"use client";

import {
  CheckCircle2,
  Mic,
  PenLine,
  Send,
  ShieldCheck,
  WifiOff,
} from "lucide-react";
import {
  useActionState,
  useCallback,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import {
  submitTestimonyAction,
  type TestimonyActionState,
} from "@/app/(public)/testimonies/actions";
import { TapSubmitButton } from "@/components/motion/TapButton";
import {
  AudioRecorderField,
  type SelectedTestimonyAudio,
} from "@/components/testimonies/AudioRecorderField";
import { useToast } from "@/components/ui/ToastRegion";
import { uploadFileToSignedUrl } from "@/lib/media/upload-signed";
import { useOnlineStatus } from "@/lib/offline/use-online-status";
import { TESTIMONY_CATEGORIES } from "@/lib/validators/testimony";
import {
  getExtensionForAudioMime,
  type CanonicalAudioMime,
} from "@/lib/validators/testimony-audio";

type FormMode = "written" | "voice";

interface UploadedAudioMeta {
  selectionId: string;
  storagePath: string;
  normalizedMimeType: CanonicalAudioMime;
  durationSeconds: number;
  sizeBytes: number;
}

const INITIAL_STATE: TestimonyActionState = {
  status: "idle",
  submissionCount: 0,
};

const INPUT_CLASS =
  "mt-1.5 block min-h-12 w-full rounded-lg border border-[#0b1d3a]/25 bg-white px-3.5 py-2.5 text-base text-[#0b1d3a] placeholder:text-[#475569]/75 focus:border-[#0b1d3a] sm:text-sm";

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

  const [mode, setMode] = useState<FormMode>("written");
  const [writtenBody, setWrittenBody] = useState("");
  const [voiceNote, setVoiceNote] = useState("");
  const [audioSelection, setAudioSelection] =
    useState<SelectedTestimonyAudio | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [audioUploadError, setAudioUploadError] = useState<string | null>(null);
  const [dismissedAudioErrorCount, setDismissedAudioErrorCount] = useState<
    number | null
  >(null);
  const [recorderBusy, setRecorderBusy] = useState({
    isRecording: false,
    isProbing: false,
  });
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [consentReadInService, setConsentReadInService] = useState(true);
  const [consentPublishOnline, setConsentPublishOnline] = useState(true);
  const [audioPublicConsent, setAudioPublicConsent] = useState(false);

  const uploadedCacheRef = useRef<UploadedAudioMeta | null>(null);
  const writtenTabRef = useRef<HTMLButtonElement | null>(null);
  const voiceTabRef = useRef<HTMLButtonElement | null>(null);

  const handleRecorderBusyChange = useCallback(
    (next: { isRecording: boolean; isProbing: boolean }) => {
      setRecorderBusy((prev) =>
        prev.isRecording === next.isRecording &&
        prev.isProbing === next.isProbing
          ? prev
          : next
      );
    },
    []
  );

  const switchMode = (nextMode: FormMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    setAudioUploadError(null);
    setUploadProgress(null);
    if (nextMode === "written") {
      // Unmounting AudioRecorderField automatically stops active microphone tracks;
      // keep audioSelection, voiceNote, and writtenBody intact so drafts survive switching.
      setRecorderBusy({ isRecording: false, isProbing: false });
    }
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      if (mode === "written") {
        switchMode("voice");
        voiceTabRef.current?.focus();
      } else {
        switchMode("written");
        writtenTabRef.current?.focus();
      }
    }
  };

  const [state, formAction, isPending] = useActionState<
    TestimonyActionState,
    FormData
  >(
    async (
      prev: TestimonyActionState,
      formData: FormData
    ): Promise<TestimonyActionState> => {
      setAudioUploadError(null);
      setDismissedAudioErrorCount(null);

      // Block submission while recorder or file duration probe is still active
      if (mode === "voice" && (recorderBusy.isRecording || recorderBusy.isProbing)) {
        const busyMessage = recorderBusy.isRecording
          ? "Please stop recording before submitting your testimony."
          : "Please wait while we finish checking your audio file.";
        setAudioUploadError(busyMessage);
        return {
          status: "error",
          submissionCount: (prev.submissionCount ?? 0) + 1,
          message: busyMessage,
          values: prev.values,
        };
      }

      // Keep React-controlled checkbox flags authoritative
      if (isAnonymous) formData.set("is_anonymous", "on");
      else formData.delete("is_anonymous");

      if (consentReadInService) formData.set("consent_read_in_service", "on");
      else formData.delete("consent_read_in_service");

      if (consentPublishOnline) formData.set("consent_publish_online", "on");
      else formData.delete("consent_publish_online");

      const currentNote = mode === "voice" ? voiceNote : writtenBody;
      formData.set("body", currentNote);
      const currentName = String(formData.get("author_name") ?? "").trim();
      const currentCategory = String(formData.get("category") ?? "").trim();
      const currentTitle = String(formData.get("title") ?? "").trim();
      const websiteHp = String(formData.get("website_hp") ?? "");

      if (mode === "written") {
        formData.set("submission_type", "written");
        formData.delete("audio_storage_path");
        formData.delete("audio_mime_type");
        formData.delete("audio_duration_seconds");
        formData.delete("audio_size_bytes");
        formData.delete("audio_public_consent");
      } else {
        const effectiveType =
          currentNote.trim().length > 0 ? "both" : "audio";
        formData.set("submission_type", effectiveType);

        if (audioPublicConsent && consentPublishOnline) {
          formData.set("audio_public_consent", "on");
        } else {
          formData.delete("audio_public_consent");
        }

        // Skip upload if honeypot is filled; server action returns neutral response.
        if (!websiteHp.trim()) {
          if (!audioSelection) {
            setAudioUploadError(
              "Please record or upload your voice testimony before submitting."
            );
            showToast({
              tone: "error",
              title: "Voice note required",
              description:
                "Record a short voice note or upload an audio file (up to 3 min / 3 MB).",
            });
            return {
              status: "error",
              submissionCount: (prev.submissionCount ?? 0) + 1,
              message:
                "Please record or upload your voice testimony before submitting.",
              fieldErrors: {
                audio_storage_path: [
                  "Please record or upload a voice testimony before submitting.",
                ],
              },
              values: {
                author_name: currentName,
                author_email: String(formData.get("author_email") ?? ""),
                author_phone: String(formData.get("author_phone") ?? ""),
                category: currentCategory,
                title: currentTitle,
                body: currentNote,
                submission_type: effectiveType,
                audio_storage_path: "",
                audio_mime_type: "",
                audio_duration_seconds: "",
                audio_size_bytes: "",
                is_anonymous: isAnonymous,
                consent_read_in_service: consentReadInService,
                consent_publish_online: consentPublishOnline,
                audio_public_consent: audioPublicConsent,
              },
            };
          }

          // Pre-check basic text fields before uploading audio to avoid orphan files
          const preErrors: Partial<Record<string, string[]>> = {};
          if (currentName.length < 2) {
            preErrors.author_name = [
              "Please provide your name (at least 2 characters).",
            ];
          }
          if (!currentCategory) {
            preErrors.category = ["Please choose a testimony category."];
          }
          if (currentTitle.length < 4) {
            preErrors.title = [
              "Please add a short testimony headline (at least 4 characters).",
            ];
          }
          if (!consentReadInService && !consentPublishOnline) {
            preErrors.consent_read_in_service = [
              "Please select at least one permission (Sunday service reading or online publication).",
            ];
          }

          if (Object.keys(preErrors).length > 0) {
            return {
              status: "error",
              submissionCount: (prev.submissionCount ?? 0) + 1,
              message: "Please review the highlighted fields before submitting.",
              fieldErrors: preErrors,
              values: {
                author_name: currentName,
                author_email: String(formData.get("author_email") ?? ""),
                author_phone: String(formData.get("author_phone") ?? ""),
                category: currentCategory,
                title: currentTitle,
                body: currentNote,
                submission_type: effectiveType,
                audio_storage_path: "",
                audio_mime_type: "",
                audio_duration_seconds: "",
                audio_size_bytes: "",
                is_anonymous: isAnonymous,
                consent_read_in_service: consentReadInService,
                consent_publish_online: consentPublishOnline,
                audio_public_consent: audioPublicConsent,
              },
            };
          }

          let uploaded = uploadedCacheRef.current;
          if (!uploaded || uploaded.selectionId !== audioSelection.id) {
            setUploadProgress(0);
            try {
              const signRes = await fetch("/api/testimonies/audio/sign", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  contentType: audioSelection.mimeType,
                  filename: audioSelection.filename,
                  sizeBytes: audioSelection.sizeBytes,
                  durationSeconds: audioSelection.durationSeconds,
                  website_hp: websiteHp,
                }),
              });

              const signJson = (await signRes.json().catch(() => ({}))) as {
                signedUrl?: string;
                storagePath?: string;
                normalizedMimeType?: CanonicalAudioMime;
                error?: string;
              };

              if (
                !signRes.ok ||
                !signJson.signedUrl ||
                !signJson.storagePath ||
                !signJson.normalizedMimeType
              ) {
                throw new Error(
                  signJson.error ?? "Could not prepare secure audio upload."
                );
              }

              const ext = getExtensionForAudioMime(signJson.normalizedMimeType);
              const wrappedFile = new File(
                [audioSelection.blob],
                `voice-testimony${ext}`,
                { type: signJson.normalizedMimeType }
              );

              await uploadFileToSignedUrl({
                signedUrl: signJson.signedUrl,
                file: wrappedFile,
                contentType: signJson.normalizedMimeType,
                cacheControl: "300",
                onProgress: setUploadProgress,
              });

              uploaded = {
                selectionId: audioSelection.id,
                storagePath: signJson.storagePath,
                normalizedMimeType: signJson.normalizedMimeType,
                durationSeconds: audioSelection.durationSeconds,
                sizeBytes: wrappedFile.size,
              };
              uploadedCacheRef.current = uploaded;
            } catch (err) {
              const msg =
                err instanceof Error
                  ? err.message
                  : "Could not upload voice recording. Please try again.";
              setAudioUploadError(msg);
              setUploadProgress(null);
              showToast({
                tone: "error",
                title: "Audio upload failed",
                description: msg,
              });
              return {
                status: "error",
                submissionCount: (prev.submissionCount ?? 0) + 1,
                message: msg,
                values: {
                  author_name: currentName,
                  author_email: String(formData.get("author_email") ?? ""),
                  author_phone: String(formData.get("author_phone") ?? ""),
                  category: currentCategory,
                  title: currentTitle,
                  body: currentNote,
                  submission_type: effectiveType,
                  audio_storage_path: "",
                  audio_mime_type: "",
                  audio_duration_seconds: "",
                  audio_size_bytes: "",
                  is_anonymous: isAnonymous,
                  consent_read_in_service: consentReadInService,
                  consent_publish_online: consentPublishOnline,
                  audio_public_consent: audioPublicConsent,
                },
              };
            } finally {
              setUploadProgress(null);
            }
          }

          formData.set("audio_storage_path", uploaded.storagePath);
          formData.set("audio_mime_type", uploaded.normalizedMimeType);
          formData.set(
            "audio_duration_seconds",
            String(uploaded.durationSeconds)
          );
          formData.set("audio_size_bytes", String(uploaded.sizeBytes));
        }
      }

      const result = await submitTestimonyAction(prev, formData);

      if (result.status === "success") {
        setWrittenBody("");
        setVoiceNote("");
        setAudioSelection(null);
        uploadedCacheRef.current = null;
        setAudioPublicConsent(false);
        setIsAnonymous(false);
        setConsentReadInService(true);
        setConsentPublishOnline(true);
        setDismissedAudioErrorCount(null);
        showToast({
          tone: "success",
          title: "Testimony received",
          description: result.message,
        });
      } else if (result.status === "error") {
        if (result.values && result.values.audio_storage_path === "") {
          uploadedCacheRef.current = null;
        }
        if (result.message) {
          showToast({
            tone: "error",
            title: "Submission could not be completed",
            description: result.message,
          });
        }
      }

      return result;
    },
    INITIAL_STATE
  );

  const handleAudioChange = (next: SelectedTestimonyAudio | null) => {
    setAudioSelection(next);
    setAudioUploadError(null);
    setDismissedAudioErrorCount(state.submissionCount ?? 0);
    if (!next || uploadedCacheRef.current?.selectionId !== next.id) {
      uploadedCacheRef.current = null;
    }
  };

  const errors = state.fieldErrors;
  const draft = state.values;
  const authorNameError = getFirstError(errors, "author_name");
  const authorEmailError = getFirstError(errors, "author_email");
  const authorPhoneError = getFirstError(errors, "author_phone");
  const categoryError = getFirstError(errors, "category");
  const titleError = getFirstError(errors, "title");
  const bodyError = getFirstError(errors, "body");
  const isAudioErrorDismissed =
    dismissedAudioErrorCount !== null &&
    (state.submissionCount ?? 0) === dismissedAudioErrorCount;
  const audioError =
    audioUploadError ||
    (isAudioErrorDismissed
      ? undefined
      : getFirstError(errors, "audio_storage_path") ||
        getFirstError(errors, "audio_mime_type") ||
        getFirstError(errors, "audio_duration_seconds") ||
        getFirstError(errors, "audio_size_bytes"));
  const consentError = getFirstError(errors, "consent_read_in_service");
  const audioConsentError = getFirstError(errors, "audio_public_consent");

  const writtenPanelId = `${idPrefix}-panel-written`;
  const voicePanelId = `${idPrefix}-panel-voice`;
  const writtenTabId = `${idPrefix}-tab-written`;
  const voiceTabId = `${idPrefix}-tab-voice`;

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

      {/* Mode Switcher */}
      <div
        role="tablist"
        aria-label="Choose testimony format"
        className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#0b1d3a]/15 bg-white p-1"
      >
        <button
          ref={writtenTabRef}
          id={writtenTabId}
          type="button"
          role="tab"
          aria-selected={mode === "written"}
          aria-controls={writtenPanelId}
          tabIndex={mode === "written" ? 0 : -1}
          onClick={() => switchMode("written")}
          onKeyDown={handleTabKeyDown}
          className={`inline-flex min-h-12 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-bold transition-colors sm:text-sm ${
            mode === "written"
              ? "bg-[#0b1d3a] text-white shadow-xs"
              : "text-[#16325c] hover:bg-[#f2eee6]"
          }`}
        >
          <PenLine className="size-4 shrink-0" aria-hidden="true" />
          <span>Write Testimony</span>
        </button>

        <button
          ref={voiceTabRef}
          id={voiceTabId}
          type="button"
          role="tab"
          aria-selected={mode === "voice"}
          aria-controls={voicePanelId}
          tabIndex={mode === "voice" ? 0 : -1}
          onClick={() => switchMode("voice")}
          onKeyDown={handleTabKeyDown}
          className={`inline-flex min-h-12 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-bold transition-colors sm:text-sm ${
            mode === "voice"
              ? "bg-[#0b1d3a] text-white shadow-xs"
              : "text-[#16325c] hover:bg-[#f2eee6]"
          }`}
        >
          <Mic className="size-4 shrink-0" aria-hidden="true" />
          <span>Record / Upload Voice Note</span>
        </button>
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
              checked={isAnonymous}
              onChange={(e) => setIsAnonymous(e.target.checked)}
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
            Your name is shared strictly with the Pastorate for verification
            and never shown publicly when checked.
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

        {mode === "voice" ? (
          <div
            id={voicePanelId}
            role="tabpanel"
            aria-labelledby={voiceTabId}
            className="space-y-4"
          >
            <AudioRecorderField
              value={audioSelection}
              onChange={handleAudioChange}
              onBusyChange={handleRecorderBusyChange}
              disabled={isPending}
              isOnline={isOnline}
              uploadProgress={uploadProgress}
              externalError={audioError}
            />

            <div>
              <label
                htmlFor={`${idPrefix}-body-note`}
                className="block text-sm font-semibold text-[#0b1d3a]"
              >
                Optional Short Note{" "}
                <span className="font-normal text-[#475569]">(optional)</span>
              </label>
              <textarea
                id={`${idPrefix}-body-note`}
                name="body"
                rows={3}
                maxLength={4000}
                value={voiceNote}
                onChange={(e) => setVoiceNote(e.target.value)}
                placeholder="Add any extra context, key dates, or a brief summary for our pastors..."
                aria-invalid={Boolean(bodyError)}
                aria-describedby={
                  bodyError
                    ? `${idPrefix}-body-error`
                    : `${idPrefix}-body-note-help`
                }
                className={INPUT_CLASS}
              />
              <p
                id={`${idPrefix}-body-note-help`}
                className="mt-1 text-xs text-[#475569]"
              >
                Optional when sharing a voice recording.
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
        ) : (
          <div
            id={writtenPanelId}
            role="tabpanel"
            aria-labelledby={writtenTabId}
          >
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
              value={writtenBody}
              onChange={(e) => setWrittenBody(e.target.value)}
              placeholder="Share what the Lord has done for you and your family..."
              aria-invalid={Boolean(bodyError)}
              aria-describedby={
                bodyError ? `${idPrefix}-body-error` : `${idPrefix}-body-help`
              }
              className={INPUT_CLASS}
            />
            <p
              id={`${idPrefix}-body-help`}
              className="mt-1 text-xs text-[#475569]"
            >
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
        )}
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
            checked={consentReadInService}
            onChange={(e) => setConsentReadInService(e.target.checked)}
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
            checked={consentPublishOnline}
            onChange={(e) => {
              const checked = e.target.checked;
              setConsentPublishOnline(checked);
              if (!checked) {
                setAudioPublicConsent(false);
              }
            }}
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

        {mode === "voice" ? (
          <div className="space-y-2 rounded-lg border border-[#c59b27]/45 bg-white p-3">
            <div className="flex items-start gap-3">
              <input
                id={`${idPrefix}-audio-public-consent`}
                name="audio_public_consent"
                type="checkbox"
                checked={audioPublicConsent && consentPublishOnline}
                disabled={!consentPublishOnline}
                onChange={(e) => setAudioPublicConsent(e.target.checked)}
                aria-invalid={Boolean(audioConsentError)}
                aria-describedby={`${idPrefix}-audio-consent-help`}
                className={CHECKBOX_CLASS}
              />
              <label
                htmlFor={`${idPrefix}-audio-public-consent`}
                className={`text-sm leading-snug ${
                  consentPublishOnline
                    ? "cursor-pointer text-[#0b1d3a]"
                    : "cursor-not-allowed text-[#475569]"
                }`}
              >
                <span className="font-semibold">
                  Allow my voice recording to be played publicly on RCCG Mount
                  Zion Parish&rsquo;s website &amp; app once approved
                </span>
                <span
                  id={`${idPrefix}-audio-consent-help`}
                  className="mt-0.5 block text-xs text-[#475569]"
                >
                  {consentPublishOnline
                    ? "Leave unchecked to keep your actual voice private to our pastors while allowing a written or pulpit summary online."
                    : "Enable 'Allow publishing on the parish website' above to allow public voice playback."}
                </span>
              </label>
            </div>

            {isAnonymous && audioPublicConsent && consentPublishOnline ? (
              <p className="pl-8 text-xs font-medium text-[#5c4302]">
                Privacy note: Your name will be hidden as &ldquo;Anonymous
                Member&rdquo;, though listeners who know you may still recognize
                your voice.
              </p>
            ) : null}

            {audioConsentError ? (
              <p className="pl-8 text-xs font-medium text-[#8b1e2d]">
                {audioConsentError}
              </p>
            ) : null}
          </div>
        ) : null}

        {consentError ? (
          <p
            id={`${idPrefix}-consent-error`}
            className="text-xs font-medium text-[#8b1e2d]"
          >
            {consentError}
          </p>
        ) : null}
      </fieldset>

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
        disabled={
          isPending ||
          !isOnline ||
          (mode === "voice" &&
            (recorderBusy.isRecording || recorderBusy.isProbing))
        }
        className="w-full"
      >
        <Send className="size-4" aria-hidden="true" />
        <span>
          {!isOnline
            ? "Reconnect to internet to submit"
            : mode === "voice" && recorderBusy.isRecording
              ? "Stop recording to submit"
              : mode === "voice" && recorderBusy.isProbing
                ? "Checking audio..."
                : uploadProgress !== null
                  ? `Uploading Audio (${uploadProgress}%)...`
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
