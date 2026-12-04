"use client";

import {
  Archive,
  CheckCheck,
  CheckCircle2,
  EyeOff,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import {
  deleteTestimonyAction,
  markTestimoniesReadAction,
  unmarkTestimonyReadAction,
  updateTestimonyStatusAction,
} from "@/app/admin/(dashboard)/testimonies/actions";
import { PulpitPdfExportButton } from "@/components/admin/PulpitPdfExportButton";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useToast } from "@/components/ui/ToastRegion";
import {
  selectManualServiceTestimonies,
  selectUnreadServiceTestimonies,
  toPulpitTestimonyItem,
} from "@/lib/pdf/pulpit-helpers";
import type { Testimony } from "@/types/database";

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
  testimonies: Testimony[];
}

export function TestimonyModerationQueue({
  testimonies,
}: TestimonyModerationQueueProps) {
  const idPrefix = useId();
  const router = useRouter();
  const { showToast } = useToast();
  const [isPending, startTransition] = useTransition();

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [serviceConsentedOnly, setServiceConsentedOnly] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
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
              marked private from online publication.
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

                <div className="space-y-2">
                  <h3 className="font-display text-2xl font-bold text-[#0b1d3a]">
                    {row.title}
                  </h3>
                  <p className="whitespace-pre-line text-sm leading-relaxed text-[#16325c]">
                    {row.body}
                  </p>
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
    </div>
  );
}
