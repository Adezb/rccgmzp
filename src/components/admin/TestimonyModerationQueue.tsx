"use client";

import {
  AlertTriangle,
  Archive,
  CheckCheck,
  CheckCircle2,
  EyeOff,
  HardDrive,
  Lock,
  RotateCcw,
  Save,
  Trash2,
  Volume2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import {
  cleanupOrphanedTestimonyAudioAction,
  deleteTestimonyAction,
  deleteTestimonyAudioAction,
  markTestimoniesReadAction,
  unmarkTestimonyReadAction,
  updateTestimonyPulpitSummaryAction,
  updateTestimonyStatusAction,
} from "@/app/admin/(dashboard)/testimonies/actions";
import { PulpitPdfExportButton } from "@/components/admin/PulpitPdfExportButton";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { useToast } from "@/components/ui/ToastRegion";
import {
  selectManualServiceTestimonies,
  selectUnreadServiceTestimonies,
  toPulpitTestimonyItem,
} from "@/lib/pdf/pulpit-helpers";
import {
  formatAudioBytes,
  formatAudioDuration,
  formatAudioMimeLabel,
  TESTIMONY_PULPIT_SUMMARY_MAX_LENGTH,
} from "@/lib/validators/testimony-audio";
import type {
  AdminTestimonyRow,
  TestimonyAudioStorageSummary,
} from "@/types/database";

type StatusFilter = "all" | "pending" | "approved" | "archived";

const lagosDateTimeFormatter = new Intl.DateTimeFormat("en-NG", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Africa/Lagos",
});

function formatLagosTimestamp(isoString: string): string {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return isoString;
  return `${lagosDateTimeFormatter.format(parsed)} WAT`;
}

interface TestimonyModerationQueueProps {
  testimonies: AdminTestimonyRow[];
  storageSummary: TestimonyAudioStorageSummary;
}

export function TestimonyModerationQueue({
  testimonies,
  storageSummary,
}: TestimonyModerationQueueProps) {
  const idPrefix = useId();
  const router = useRouter();
  const { showToast } = useToast();
  const [isPending, startTransition] = useTransition();

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [serviceConsentedOnly, setServiceConsentedOnly] = useState(false);
  const [audioOnly, setAudioOnly] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleteAudioTarget, setDeleteAudioTarget] =
    useState<AdminTestimonyRow | null>(null);
  const [deleteAudioRequiresFullDelete, setDeleteAudioRequiresFullDelete] =
    useState(false);
  const [summaryDrafts, setSummaryDrafts] = useState<Record<string, string>>(
    () =>
      Object.fromEntries(
        testimonies.map((row) => [row.id, row.pulpit_summary ?? ""])
      )
  );
  const [expandedSummaries, setExpandedSummaries] = useState<Set<string>>(
    () => new Set()
  );
  const [savingSummaryId, setSavingSummaryId] = useState<string | null>(null);
  const [audioLoadErrors, setAudioLoadErrors] = useState<Set<string>>(
    () => new Set()
  );
  const [statusAnnouncement, setStatusAnnouncement] = useState<string>("");

  const counts = {
    all: testimonies.length,
    pending: testimonies.filter((t) => t.status === "pending").length,
    approved: testimonies.filter((t) => t.status === "approved").length,
    archived: testimonies.filter((t) => t.status === "archived").length,
  };

  const unreadServiceItems =
    selectUnreadServiceTestimonies(testimonies).map(toPulpitTestimonyItem);

  const manualSelectedRows = selectManualServiceTestimonies(
    testimonies,
    selectedIds
  );
  const manualSelectedPdfItems = manualSelectedRows.map(toPulpitTestimonyItem);
  const manualSelectedUnreadIds = manualSelectedRows
    .filter((row) => !row.is_read_in_service)
    .map((row) => row.id);

  const filteredTestimonies = testimonies.filter((row) => {
    if (statusFilter !== "all" && row.status !== statusFilter) {
      return false;
    }
    if (unreadOnly) {
      if (
        row.status !== "approved" ||
        !row.consent_read_in_service ||
        row.is_read_in_service
      ) {
        return false;
      }
    }
    if (serviceConsentedOnly && !row.consent_read_in_service) {
      return false;
    }
    if (audioOnly && !row.audio_storage_path) {
      return false;
    }
    return true;
  });

  const eligibleVisibleRows = filteredTestimonies.filter(
    (row) => row.status === "approved" && row.consent_read_in_service
  );
  const allVisibleEligibleSelected =
    eligibleVisibleRows.length > 0 &&
    eligibleVisibleRows.every((row) => selectedIds.has(row.id));

  function toggleRowSelection(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  function handleSelectAllVisible() {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleEligibleSelected) {
        for (const row of eligibleVisibleRows) {
          next.delete(row.id);
        }
      } else {
        for (const row of eligibleVisibleRows) {
          next.add(row.id);
        }
      }
      return next;
    });
  }

  function handleStatusChange(
    id: string,
    targetStatus: "pending" | "approved" | "archived"
  ) {
    startTransition(async () => {
      const result = await updateTestimonyStatusAction(id, targetStatus);
      if (!result.ok) {
        showToast({
          tone: "error",
          title: "Moderation update failed",
          description: result.error,
        });
        return;
      }

      if (targetStatus !== "approved") {
        setSelectedIds((prev) => {
          if (!prev.has(id)) return prev;
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
      }

      const label =
        targetStatus === "approved"
          ? "Testimony approved"
          : targetStatus === "archived"
            ? "Testimony archived"
            : "Moved back to pending";
      setStatusAnnouncement(label);
      showToast({ tone: "success", title: label });
      router.refresh();
    });
  }

  function handleSaveSummary(id: string) {
    const submittedDraft = summaryDrafts[id] ?? "";
    setSavingSummaryId(id);
    startTransition(async () => {
      try {
        const result = await updateTestimonyPulpitSummaryAction(
          id,
          submittedDraft
        );
        if (!result.ok) {
          showToast({
            tone: "error",
            title: "Could not save summary",
            description: result.error,
          });
          return;
        }
        setSummaryDrafts((prev) => {
          if ((prev[id] ?? "") !== submittedDraft) {
            return prev;
          }
          return {
            ...prev,
            [id]: result.summary ?? "",
          };
        });
        setStatusAnnouncement("Pulpit summary saved.");
        showToast({ tone: "success", title: "Pulpit summary saved" });
        router.refresh();
      } finally {
        setSavingSummaryId(null);
      }
    });
  }

  function openDeleteAudioModal(row: AdminTestimonyRow) {
    const hasText = Boolean(
      row.body?.trim() || row.pulpit_summary?.trim()
    );
    setDeleteAudioRequiresFullDelete(!hasText);
    setDeleteAudioTarget(row);
  }

  function handleConfirmDeleteAudio() {
    if (!deleteAudioTarget) return;
    const targetId = deleteAudioTarget.id;

    startTransition(async () => {
      const result = await deleteTestimonyAudioAction(targetId);
      if (!result.ok) {
        if (result.code === "NO_TEXT_REMAINING") {
          setDeleteAudioRequiresFullDelete(true);
          return;
        }
        showToast({
          tone: "error",
          title: "Could not delete audio",
          description: result.error,
        });
        return;
      }

      setDeleteAudioTarget(null);
      setDeleteAudioRequiresFullDelete(false);
      setStatusAnnouncement("Audio file deleted from storage.");
      showToast({
        tone: "success",
        title: "Audio removed",
        description:
          "The audio recording was deleted while text/summary notes remained intact.",
      });
      router.refresh();
    });
  }

  function handleDeleteEntireFromModal() {
    if (!deleteAudioTarget) return;
    const targetId = deleteAudioTarget.id;

    startTransition(async () => {
      const result = await deleteTestimonyAction(targetId);
      if (!result.ok) {
        showToast({
          tone: "error",
          title: "Delete failed",
          description: result.error,
        });
        return;
      }

      setDeleteAudioTarget(null);
      setDeleteAudioRequiresFullDelete(false);
      setSelectedIds((prev) => {
        if (!prev.has(targetId)) return prev;
        const next = new Set(prev);
        next.delete(targetId);
        return next;
      });
      setStatusAnnouncement("Testimony and audio deleted.");
      showToast({ tone: "success", title: "Testimony deleted" });
      router.refresh();
    });
  }

  function handleCleanupOrphans() {
    startTransition(async () => {
      const result = await cleanupOrphanedTestimonyAudioAction();
      if (!result.ok) {
        showToast({
          tone: "error",
          title: "Orphan cleanup failed",
          description: result.error,
        });
        return;
      }

      const count = result.deletedCount ?? 0;
      const summary =
        count === 0
          ? "No unused uploads older than 24 hours were found."
          : `Removed ${count} unused ${count === 1 ? "file" : "files"} (${formatAudioBytes(
              result.freedBytes ?? 0
            )} freed).`;
      setStatusAnnouncement(summary);
      showToast({ tone: "success", title: "Storage cleanup complete", description: summary });
      router.refresh();
    });
  }

  function handleBatchMarkRead() {
    if (manualSelectedUnreadIds.length === 0) return;
    startTransition(async () => {
      const result = await markTestimoniesReadAction(manualSelectedUnreadIds);
      if (!result.ok) {
        showToast({
          tone: "error",
          title: "Batch mark read failed",
          description: result.error,
        });
        return;
      }

      setSelectedIds((prev) => {
        const next = new Set(prev);
        for (const id of manualSelectedUnreadIds) {
          next.delete(id);
        }
        return next;
      });

      const updatedCount = result.count ?? manualSelectedUnreadIds.length;
      const summary = `Marked ${updatedCount} ${
        updatedCount === 1 ? "testimony" : "testimonies"
      } as read in Sunday service.`;
      setStatusAnnouncement(summary);
      showToast({ tone: "success", title: "Service queue updated", description: summary });
      router.refresh();
    });
  }

  function handleSingleMarkRead(id: string) {
    startTransition(async () => {
      const result = await markTestimoniesReadAction([id]);
      if (!result.ok) {
        showToast({
          tone: "error",
          title: "Could not mark read",
          description: result.error,
        });
        return;
      }
      setSelectedIds((prev) => {
        if (!prev.has(id)) return prev;
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      setStatusAnnouncement("Marked testimony as read in service.");
      showToast({ tone: "success", title: "Marked as read in service" });
      router.refresh();
    });
  }

  function handleSingleUnmarkRead(id: string) {
    startTransition(async () => {
      const result = await unmarkTestimonyReadAction(id);
      if (!result.ok) {
        showToast({
          tone: "error",
          title: "Could not revert read status",
          description: result.error,
        });
        return;
      }
      setStatusAnnouncement("Returned testimony to unread Sunday service queue.");
      showToast({ tone: "info", title: "Returned to unread queue" });
      router.refresh();
    });
  }

  function handleDelete(id: string) {
    startTransition(async () => {
      const result = await deleteTestimonyAction(id);
      if (!result.ok) {
        showToast({
          tone: "error",
          title: "Delete failed",
          description: result.error,
        });
        return;
      }
      setConfirmDeleteId(null);
      setSelectedIds((prev) => {
        if (!prev.has(id)) return prev;
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      setStatusAnnouncement("Testimony deleted.");
      showToast({ tone: "success", title: "Testimony deleted" });
      router.refresh();
    });
  }

  const filterPillClass = (active: boolean) =>
    `inline-flex min-h-10 items-center rounded-lg border px-3.5 py-1.5 text-sm font-semibold transition-colors ${
      active
        ? "border-[#0b1d3a] bg-[#0b1d3a] text-white"
        : "border-[#0b1d3a]/20 bg-white text-[#0b1d3a] hover:bg-[#f2eee6]"
    }`;

  return (
    <div className="space-y-6">
      <div aria-live="polite" role="status" className="sr-only">
        {statusAnnouncement}
      </div>

      {/* Private Audio Storage Budget & Orphan Cleanup Strip */}
      <Card>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <HardDrive
              className="mt-0.5 size-5 shrink-0 text-[#9a7209]"
              aria-hidden="true"
            />
            <div className="space-y-0.5">
              <p className="text-sm font-bold text-[#0b1d3a]">
                Private Testimony Audio Storage
              </p>
              <p className="text-xs text-[#475569] tabular-nums">
                {storageSummary.activeFileCount}{" "}
                {storageSummary.activeFileCount === 1 ? "file" : "files"} &bull;{" "}
                {formatAudioBytes(storageSummary.totalBytes)} stored
                {storageSummary.storageUnavailable
                  ? " (live bucket scan unavailable)"
                  : ` • ${storageSummary.orphanCountOver24h} unused >24h (${formatAudioBytes(
                      storageSummary.orphanBytesOver24h
                    )})${
                      storageSummary.isPartial
                        ? " (partial scan — first 2,000 objects)"
                        : ""
                    }`}
              </p>
            </div>
          </div>

          <Button
            type="button"
            variant="secondary"
            size="md"
            disabled={isPending || Boolean(storageSummary.storageUnavailable)}
            onClick={handleCleanupOrphans}
          >
            <Trash2 className="size-4" aria-hidden="true" />
            <span>Clean Unused Uploads (&gt;24h)</span>
          </Button>
        </div>
      </Card>

      {/* Dual-Mode Pulpit Export & Batch Service Toolbar */}
      <Card tinted className="space-y-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-display text-xl font-bold text-[#0b1d3a]">
              Sunday Service Pulpit Sheet Export (A4)
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-[#475569]">
              Generates a large-print A4 PDF strictly inside your browser for
              approved testimonies with service consent—including testimonies
              marked private from online publication. Uses Pulpit Summary notes
              for audio testimonies.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <PulpitPdfExportButton
              variant="primary"
              testimonies={unreadServiceItems}
              label={`Download Unread Pulpit PDF (${unreadServiceItems.length})`}
            />

            <PulpitPdfExportButton
              variant="gold"
              testimonies={manualSelectedPdfItems}
              label={`Download Selected PDF (${manualSelectedPdfItems.length})`}
            />

            <Button
              type="button"
              variant="secondary"
              disabled={isPending || manualSelectedUnreadIds.length === 0}
              onClick={handleBatchMarkRead}
            >
              <CheckCheck className="size-4" aria-hidden="true" />
              <span>
                Mark Read in Service ({manualSelectedUnreadIds.length})
              </span>
            </Button>
          </div>
        </div>
      </Card>

      {/* Filters Toolbar */}
      <div className="flex flex-col gap-4 rounded-2xl border border-[#0b1d3a]/15 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div
          role="group"
          aria-label="Filter testimonies by moderation status"
          className="flex flex-wrap gap-2"
        >
          {(
            [
              ["all", `All (${counts.all})`],
              ["pending", `Pending (${counts.pending})`],
              ["approved", `Approved (${counts.approved})`],
              ["archived", `Archived (${counts.archived})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={statusFilter === key}
              onClick={() => setStatusFilter(key)}
              className={filterPillClass(statusFilter === key)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-5 text-sm">
          <div className="flex items-center gap-2">
            <input
              id={`${idPrefix}-unread-only`}
              type="checkbox"
              checked={unreadOnly}
              onChange={(event) => setUnreadOnly(event.target.checked)}
              className="size-4 rounded border-[#0b1d3a]/35 accent-[#0b1d3a]"
            />
            <label
              htmlFor={`${idPrefix}-unread-only`}
              className="cursor-pointer font-medium text-[#0b1d3a]"
            >
              Unread for Sunday Service only
            </label>
          </div>

          <div className="flex items-center gap-2">
            <input
              id={`${idPrefix}-service-consented-only`}
              type="checkbox"
              checked={serviceConsentedOnly}
              onChange={(event) =>
                setServiceConsentedOnly(event.target.checked)
              }
              className="size-4 rounded border-[#0b1d3a]/35 accent-[#0b1d3a]"
            />
            <label
              htmlFor={`${idPrefix}-service-consented-only`}
              className="cursor-pointer font-medium text-[#0b1d3a]"
            >
              Service-Consented only
            </label>
          </div>

          <div className="flex items-center gap-2">
            <input
              id={`${idPrefix}-audio-only`}
              type="checkbox"
              checked={audioOnly}
              onChange={(event) => setAudioOnly(event.target.checked)}
              className="size-4 rounded border-[#0b1d3a]/35 accent-[#0b1d3a]"
            />
            <label
              htmlFor={`${idPrefix}-audio-only`}
              className="cursor-pointer font-medium text-[#0b1d3a]"
            >
              Audio testimonies only
            </label>
          </div>

          {eligibleVisibleRows.length > 0 ? (
            <div className="flex items-center gap-2 border-l border-[#0b1d3a]/15 pl-4">
              <input
                id={`${idPrefix}-select-all`}
                type="checkbox"
                checked={allVisibleEligibleSelected}
                onChange={handleSelectAllVisible}
                className="size-4 rounded border-[#0b1d3a]/35 accent-[#0b1d3a]"
              />
              <label
                htmlFor={`${idPrefix}-select-all`}
                className="cursor-pointer font-semibold text-[#16325c]"
              >
                Select all eligible ({eligibleVisibleRows.length})
              </label>
            </div>
          ) : null}
        </div>
      </div>

      {/* Queue List */}
      {filteredTestimonies.length === 0 ? (
        <Card tinted className="py-10 text-center">
          <h3 className="font-display text-2xl font-bold text-[#0b1d3a]">
            No testimonies match this filter
          </h3>
          <p className="mt-1.5 text-sm text-[#475569]">
            Adjust the status tabs or checkboxes above to view other parish
            submissions.
          </p>
        </Card>
      ) : (
        <div className="space-y-4">
          {filteredTestimonies.map((row) => {
            const isEligibleForPulpit =
              row.status === "approved" && row.consent_read_in_service;
            const isSelected = selectedIds.has(row.id);
            const isDeleting = confirmDeleteId === row.id;
            const hasAudio = Boolean(row.audio_storage_path);
            const hasBody = Boolean(row.body?.trim());
            const currentDraft = summaryDrafts[row.id] ?? "";
            const isSummaryDirty =
              currentDraft.trim() !== (row.pulpit_summary ?? "").trim();
            const showSummaryEditor =
              hasAudio ||
              Boolean(row.pulpit_summary?.trim()) ||
              expandedSummaries.has(row.id);
            const showPastoralSummaryNudge =
              hasAudio &&
              !hasBody &&
              row.consent_publish_online &&
              !row.audio_public_consent &&
              !row.pulpit_summary?.trim();
            const hasAudioLoadError = audioLoadErrors.has(row.id);

            const statusTone =
              row.status === "approved"
                ? "navy"
                : row.status === "pending"
                  ? "gold"
                  : "neutral";

            return (
              <Card
                key={row.id}
                className={`space-y-4 ${
                  isSelected ? "ring-2 ring-[#9a7209] ring-offset-2" : ""
                }`}
              >
                <div className="flex flex-col gap-3 border-b border-[#0b1d3a]/10 pb-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={statusTone}>
                      {row.status.toUpperCase()}
                    </Badge>
                    <Badge tone="neutral">{row.category}</Badge>

                    {hasAudio ? (
                      <Badge tone="gold" icon={<Volume2 className="size-3" />}>
                        {row.submission_type === "both"
                          ? "Voice + Written"
                          : "Audio Testimony"}
                      </Badge>
                    ) : null}

                    {row.consent_read_in_service ? (
                      <Badge tone="gold">Service Reading Consented</Badge>
                    ) : (
                      <Badge tone="neutral">No Service Reading</Badge>
                    )}

                    {row.consent_publish_online ? (
                      <Badge tone="navy">Online Publish Consented</Badge>
                    ) : (
                      <Badge tone="crimson" icon={<EyeOff className="size-3" />}>
                        Service Only — Private Online
                      </Badge>
                    )}

                    {row.is_anonymous ? (
                      <Badge tone="neutral">Public/PDF: Anonymous Member</Badge>
                    ) : null}

                    {row.is_read_in_service ? (
                      <Badge
                        tone="navy"
                        icon={<CheckCircle2 className="size-3" />}
                      >
                        Read in Service
                      </Badge>
                    ) : row.consent_read_in_service ? (
                      <Badge tone="gold">Unread for Service</Badge>
                    ) : null}
                  </div>

                  {isEligibleForPulpit ? (
                    <div className="flex shrink-0 items-center gap-2 rounded-lg border border-[#0b1d3a]/15 bg-[#faf9f6] px-3 py-1.5">
                      <input
                        id={`${idPrefix}-select-${row.id}`}
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleRowSelection(row.id)}
                        className="size-4 rounded border-[#0b1d3a]/35 accent-[#0b1d3a]"
                      />
                      <label
                        htmlFor={`${idPrefix}-select-${row.id}`}
                        className="cursor-pointer text-xs font-semibold text-[#0b1d3a]"
                      >
                        Select for Pulpit
                      </label>
                    </div>
                  ) : null}
                </div>

                <div className="space-y-3">
                  <h3 className="font-display text-2xl font-bold text-[#0b1d3a]">
                    {row.title}
                  </h3>

                  {hasAudio ? (
                    <div className="space-y-3 rounded-xl border border-[#c59b27]/45 bg-[#faf9f6] p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <Badge tone="neutral">
                            {formatAudioMimeLabel(row.audio_mime_type)}
                          </Badge>
                          <Badge tone="neutral">
                            {formatAudioDuration(row.audio_duration_seconds)}
                          </Badge>
                          <Badge tone="neutral">
                            {formatAudioBytes(row.audio_size_bytes)}
                          </Badge>
                          {row.audio_public_consent ? (
                            <Badge
                              tone="navy"
                              icon={<Volume2 className="size-3" />}
                            >
                              Public Voice Consent
                            </Badge>
                          ) : (
                            <Badge
                              tone="crimson"
                              icon={<Lock className="size-3" />}
                            >
                              Pastoral / Pulpit Only
                            </Badge>
                          )}
                        </div>

                        <Button
                          type="button"
                          variant="ghost"
                          size="md"
                          disabled={isPending}
                          onClick={() => openDeleteAudioModal(row)}
                          className="min-h-10 px-3 py-1.5 text-xs text-[#8b1e2d] hover:bg-[#8b1e2d]/10"
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                          <span>Delete Audio</span>
                        </Button>
                      </div>

                      {!row.signed_audio_url || hasAudioLoadError ? (
                        <p
                          role="status"
                          className="rounded-lg border border-[#0b1d3a]/15 bg-white px-3 py-2 text-xs text-[#475569]"
                        >
                          Audio unavailable — refresh this page or check if the
                          file was already removed.
                        </p>
                      ) : (
                        <audio
                          controls
                          preload="none"
                          src={row.signed_audio_url}
                          onError={() =>
                            setAudioLoadErrors((prev) => {
                              const next = new Set(prev);
                              next.add(row.id);
                              return next;
                            })
                          }
                          aria-label={`Moderation playback for ${row.title}`}
                          className="w-full"
                        />
                      )}
                    </div>
                  ) : null}

                  {showPastoralSummaryNudge ? (
                    <div
                      role="note"
                      className="flex items-start gap-2.5 rounded-xl border border-[#c59b27]/60 bg-[#f3e4b2]/45 px-3.5 py-2.5 text-xs font-medium text-[#5c4302]"
                    >
                      <AlertTriangle
                        className="mt-0.5 size-4 shrink-0 text-[#9a7209]"
                        aria-hidden="true"
                      />
                      <span>
                        <strong>Summary needed before approving online:</strong>{" "}
                        This member kept their voice recording private
                        (pastoral/pulpit only). Save a{" "}
                        <strong>Pulpit Summary</strong> below so the public
                        testimony card has readable content.
                      </span>
                    </div>
                  ) : null}

                  {hasBody ? (
                    <p className="whitespace-pre-line text-sm leading-relaxed text-[#16325c]">
                      {row.body}
                    </p>
                  ) : (
                    <p className="text-xs italic text-[#475569]">
                      No written note submitted with this voice testimony.
                    </p>
                  )}

                  {/* Editable Pulpit Summary */}
                  {showSummaryEditor ? (
                    <div className="space-y-2 rounded-xl border border-[#0b1d3a]/15 bg-[#faf9f6] p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor={`${idPrefix}-summary-${row.id}`}
                          className="text-xs font-bold tracking-wide text-[#0b1d3a] uppercase"
                        >
                          Pulpit Summary Notes
                        </label>
                        <span className="text-xs tabular-nums text-[#475569]">
                          {currentDraft.length} /{" "}
                          {TESTIMONY_PULPIT_SUMMARY_MAX_LENGTH}
                        </span>
                      </div>
                      <textarea
                        id={`${idPrefix}-summary-${row.id}`}
                        rows={3}
                        maxLength={TESTIMONY_PULPIT_SUMMARY_MAX_LENGTH}
                        disabled={savingSummaryId === row.id}
                        value={currentDraft}
                        onChange={(e) =>
                          setSummaryDrafts((prev) => ({
                            ...prev,
                            [row.id]: e.target.value,
                          }))
                        }
                        placeholder="Write a neat summary or key transcript for Sunday pulpit reading and accessible public display..."
                        className="block w-full rounded-lg border border-[#0b1d3a]/25 bg-white px-3 py-2 text-sm text-[#0b1d3a] placeholder:text-[#475569]/75 focus:border-[#0b1d3a] disabled:cursor-not-allowed disabled:opacity-70"
                      />
                      <div className="flex items-center justify-end">
                        <Button
                          type="button"
                          variant="secondary"
                          size="md"
                          disabled={
                            isPending ||
                            savingSummaryId === row.id ||
                            !isSummaryDirty
                          }
                          onClick={() => handleSaveSummary(row.id)}
                          className="min-h-10 px-3.5 py-1.5 text-xs"
                        >
                          <Save className="size-3.5" aria-hidden="true" />
                          <span>
                            {savingSummaryId === row.id
                              ? "Saving..."
                              : "Save Summary"}
                          </span>
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedSummaries((prev) => {
                            const next = new Set(prev);
                            next.add(row.id);
                            return next;
                          })
                        }
                        className="cursor-pointer text-xs font-semibold text-[#16325c] underline underline-offset-4 hover:text-[#0b1d3a]"
                      >
                        + Add Pulpit Summary Notes
                      </button>
                    </div>
                  )}
                </div>

                <div className="grid gap-2 rounded-xl bg-[#faf9f6] px-3.5 py-2.5 text-xs text-[#475569] sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <span className="font-semibold text-[#0b1d3a]">
                      Author (Admin Only):{" "}
                    </span>
                    <span>{row.author_name}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-[#0b1d3a]">
                      Email:{" "}
                    </span>
                    <span>{row.author_email ?? "Not provided"}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-[#0b1d3a]">
                      Phone:{" "}
                    </span>
                    <span>{row.author_phone ?? "Not provided"}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-[#0b1d3a]">
                      Submitted:{" "}
                    </span>
                    <span>{formatLagosTimestamp(row.created_at)}</span>
                  </div>
                  {row.read_in_service_at ? (
                    <div className="sm:col-span-2 lg:col-span-4">
                      <span className="font-semibold text-[#0b1d3a]">
                        Marked Read at Pulpit:{" "}
                      </span>
                      <span>{formatLagosTimestamp(row.read_in_service_at)}</span>
                    </div>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap gap-2">
                    {row.status !== "approved" ? (
                      <Button
                        type="button"
                        variant="primary"
                        size="md"
                        disabled={isPending}
                        onClick={() => handleStatusChange(row.id, "approved")}
                      >
                        <CheckCircle2 className="size-4" aria-hidden="true" />
                        <span>Approve</span>
                      </Button>
                    ) : null}

                    {row.status !== "pending" ? (
                      <Button
                        type="button"
                        variant="secondary"
                        size="md"
                        disabled={isPending}
                        onClick={() => handleStatusChange(row.id, "pending")}
                      >
                        <RotateCcw className="size-4" aria-hidden="true" />
                        <span>Move to Pending</span>
                      </Button>
                    ) : null}

                    {row.status !== "archived" ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="md"
                        disabled={isPending}
                        onClick={() => handleStatusChange(row.id, "archived")}
                      >
                        <Archive className="size-4" aria-hidden="true" />
                        <span>Archive</span>
                      </Button>
                    ) : null}

                    {isEligibleForPulpit && !row.is_read_in_service ? (
                      <Button
                        type="button"
                        variant="gold"
                        size="md"
                        disabled={isPending}
                        onClick={() => handleSingleMarkRead(row.id)}
                      >
                        <CheckCheck className="size-4" aria-hidden="true" />
                        <span>Mark Read</span>
                      </Button>
                    ) : null}

                    {isEligibleForPulpit && row.is_read_in_service ? (
                      <Button
                        type="button"
                        variant="secondary"
                        size="md"
                        disabled={isPending}
                        onClick={() => handleSingleUnmarkRead(row.id)}
                      >
                        <RotateCcw className="size-4" aria-hidden="true" />
                        <span>Unmark Read</span>
                      </Button>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-2">
                    {isDeleting ? (
                      <>
                        <Button
                          type="button"
                          variant="danger"
                          size="md"
                          disabled={isPending}
                          onClick={() => handleDelete(row.id)}
                        >
                          <Trash2 className="size-4" aria-hidden="true" />
                          <span>Confirm Delete</span>
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="md"
                          disabled={isPending}
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          Cancel
                        </Button>
                      </>
                    ) : (
                      <Button
                        type="button"
                        variant="ghost"
                        size="md"
                        disabled={isPending}
                        onClick={() => setConfirmDeleteId(row.id)}
                        className="text-[#8b1e2d] hover:bg-[#8b1e2d]/10"
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                        <span>Delete</span>
                      </Button>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Native <ModalDialog> Confirmation for 1-Click Delete Audio */}
      <ModalDialog
        open={Boolean(deleteAudioTarget)}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setDeleteAudioTarget(null);
            setDeleteAudioRequiresFullDelete(false);
          }
        }}
        title={
          deleteAudioRequiresFullDelete
            ? "No Written Text or Summary Remains"
            : "Delete Audio Recording?"
        }
        maxWidthClass="max-w-lg"
      >
        {deleteAudioTarget ? (
          <div className="space-y-4">
            {deleteAudioRequiresFullDelete ? (
              <>
                <p className="text-sm leading-relaxed text-[#16325c]">
                  <strong>&ldquo;{deleteAudioTarget.title}&rdquo;</strong> is an
                  audio-only testimony with no written note or saved Pulpit
                  Summary. To delete the audio file while keeping the testimony
                  record, cancel and save a <strong>Pulpit Summary</strong>{" "}
                  first — or delete the entire testimony below.
                </p>
                <div className="flex flex-wrap justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    disabled={isPending}
                    onClick={() => {
                      setDeleteAudioTarget(null);
                      setDeleteAudioRequiresFullDelete(false);
                    }}
                  >
                    Cancel (Add Summary First)
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    size="md"
                    disabled={isPending}
                    onClick={handleDeleteEntireFromModal}
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                    <span>Delete Entire Testimony</span>
                  </Button>
                </div>
              </>
            ) : (
              <>
                <p className="text-sm leading-relaxed text-[#16325c]">
                  This permanently deletes the voice recording for{" "}
                  <strong>&ldquo;{deleteAudioTarget.title}&rdquo;</strong> from
                  private storage to free space. The written note and Pulpit
                  Summary notes will remain intact.
                </p>
                <div className="flex flex-wrap justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    disabled={isPending}
                    onClick={() => {
                      setDeleteAudioTarget(null);
                      setDeleteAudioRequiresFullDelete(false);
                    }}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    size="md"
                    disabled={isPending}
                    onClick={handleConfirmDeleteAudio}
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                    <span>Confirm Delete Audio</span>
                  </Button>
                </div>
              </>
            )}
          </div>
        ) : null}
      </ModalDialog>
    </div>
  );
}
