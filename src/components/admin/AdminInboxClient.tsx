"use client";

import {
  Archive,
  CheckCircle2,
  Lock,
  Mail,
  MessageSquare,
  RotateCcw,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import {
  deleteContactMessageAction,
  deletePrayerRequestAction,
  updateContactMessageStatusAction,
  updatePrayerRequestStatusAction,
} from "@/app/admin/(dashboard)/inbox/actions";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useToast } from "@/components/ui/ToastRegion";
import {
  formatLagosPastoralTimestamp,
  type ContactMessageStatus,
  type PrayerRequestStatus,
} from "@/lib/validators/pastoral";
import type { ContactMessage, PrayerRequest } from "@/types/database";

type InboxTab = "prayer" | "contact";
type PrayerFilter = "all" | PrayerRequestStatus;
type ContactFilter = "all" | ContactMessageStatus;

interface AdminInboxClientProps {
  prayerRequests: PrayerRequest[];
  contactMessages: ContactMessage[];
}

export function AdminInboxClient({
  prayerRequests,
  contactMessages,
}: AdminInboxClientProps) {
  const idPrefix = useId();
  const router = useRouter();
  const { showToast } = useToast();
  const [isPending, startTransition] = useTransition();

  const [activeTab, setActiveTab] = useState<InboxTab>("prayer");
  const [prayerFilter, setPrayerFilter] = useState<PrayerFilter>("all");
  const [contactFilter, setContactFilter] = useState<ContactFilter>("all");
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [statusAnnouncement, setStatusAnnouncement] = useState<string>("");

  const prayerCounts = {
    all: prayerRequests.length,
    new: prayerRequests.filter((r) => r.status === "new").length,
    prayed_for: prayerRequests.filter((r) => r.status === "prayed_for").length,
    archived: prayerRequests.filter((r) => r.status === "archived").length,
  };

  const contactCounts = {
    all: contactMessages.length,
    new: contactMessages.filter((r) => r.status === "new").length,
    replied: contactMessages.filter((r) => r.status === "replied").length,
    archived: contactMessages.filter((r) => r.status === "archived").length,
  };

  const visiblePrayerRequests = prayerRequests.filter((row) =>
    prayerFilter === "all" ? true : row.status === prayerFilter
  );

  const visibleContactMessages = contactMessages.filter((row) =>
    contactFilter === "all" ? true : row.status === contactFilter
  );

  function handlePrayerStatus(id: string, status: PrayerRequestStatus) {
    startTransition(async () => {
      const result = await updatePrayerRequestStatusAction(id, status);
      if (!result.ok) {
        showToast({
          tone: "error",
          title: "Prayer request update failed",
          description: result.error,
        });
        return;
      }

      const label =
        status === "prayed_for"
          ? "Marked as Prayed For"
          : status === "archived"
            ? "Prayer request archived"
            : "Moved back to New";
      setStatusAnnouncement(label);
      showToast({ tone: "success", title: label });
      router.refresh();
    });
  }

  function handlePrayerDelete(id: string) {
    startTransition(async () => {
      const result = await deletePrayerRequestAction(id);
      if (!result.ok) {
        showToast({
          tone: "error",
          title: "Delete failed",
          description: result.error,
        });
        return;
      }
      setConfirmDeleteKey(null);
      setStatusAnnouncement("Prayer request deleted.");
      showToast({ tone: "success", title: "Prayer request deleted" });
      router.refresh();
    });
  }

  function handleContactStatus(id: string, status: ContactMessageStatus) {
    startTransition(async () => {
      const result = await updateContactMessageStatusAction(id, status);
      if (!result.ok) {
        showToast({
          tone: "error",
          title: "Message status update failed",
          description: result.error,
        });
        return;
      }

      const label =
        status === "replied"
          ? "Marked as Replied"
          : status === "archived"
            ? "Contact message archived"
            : "Moved back to New";
      setStatusAnnouncement(label);
      showToast({ tone: "success", title: label });
      router.refresh();
    });
  }

  function handleContactDelete(id: string) {
    startTransition(async () => {
      const result = await deleteContactMessageAction(id);
      if (!result.ok) {
        showToast({
          tone: "error",
          title: "Delete failed",
          description: result.error,
        });
        return;
      }
      setConfirmDeleteKey(null);
      setStatusAnnouncement("Contact message deleted.");
      showToast({ tone: "success", title: "Contact message deleted" });
      router.refresh();
    });
  }

  const tabButtonClass = (selected: boolean) =>
    `inline-flex min-h-11 items-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold transition-colors ${
      selected
        ? "border-[#0b1d3a] bg-[#0b1d3a] text-white"
        : "border-[#0b1d3a]/20 bg-white text-[#0b1d3a] hover:bg-[#f2eee6]"
    }`;

  const filterPillClass = (active: boolean) =>
    `inline-flex min-h-10 items-center rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
      active
        ? "border-[#16325c] bg-[#16325c] text-white"
        : "border-[#0b1d3a]/20 bg-white text-[#0b1d3a] hover:bg-[#f2eee6]"
    }`;

  const prayerTabId = `${idPrefix}-tab-prayer`;
  const contactTabId = `${idPrefix}-tab-contact`;
  const prayerPanelId = `${idPrefix}-panel-prayer`;
  const contactPanelId = `${idPrefix}-panel-contact`;

  return (
    <div className="space-y-6">
      <div aria-live="polite" role="status" className="sr-only">
        {statusAnnouncement}
      </div>

      <Card tinted className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5 text-xs leading-relaxed text-[#16325c]">
          <ShieldCheck
            className="mt-0.5 size-4 shrink-0 text-[#9a7209]"
            aria-hidden="true"
          />
          <span>
            <strong>NDPR Restricted Pastoral Inbox:</strong> Items listed here
            are never exposed to public PostgreSQL roles (`anon` holds INSERT
            privileges only). Handle all personal details discreetly.
          </span>
        </div>

        <div
          role="tablist"
          aria-label="Confidential Inbox Sections"
          className="flex shrink-0 flex-wrap gap-2"
        >
          <button
            id={prayerTabId}
            type="button"
            role="tab"
            aria-selected={activeTab === "prayer"}
            aria-controls={prayerPanelId}
            onClick={() => setActiveTab("prayer")}
            className={tabButtonClass(activeTab === "prayer")}
          >
            <Lock className="size-4" aria-hidden="true" />
            <span>Prayer Requests ({prayerCounts.new} new)</span>
          </button>

          <button
            id={contactTabId}
            type="button"
            role="tab"
            aria-selected={activeTab === "contact"}
            aria-controls={contactPanelId}
            onClick={() => setActiveTab("contact")}
            className={tabButtonClass(activeTab === "contact")}
          >
            <MessageSquare className="size-4" aria-hidden="true" />
            <span>Contact Messages ({contactCounts.new} new)</span>
          </button>
        </div>
      </Card>

      {activeTab === "prayer" ? (
        <div
          id={prayerPanelId}
          role="tabpanel"
          aria-labelledby={prayerTabId}
          className="space-y-4"
        >
          <div
            role="group"
            aria-label="Filter prayer requests by status"
            className="flex flex-wrap gap-2 rounded-2xl border border-[#0b1d3a]/15 bg-white p-4"
          >
            {(
              [
                ["all", `All (${prayerCounts.all})`],
                ["new", `New (${prayerCounts.new})`],
                ["prayed_for", `Prayed For (${prayerCounts.prayed_for})`],
                ["archived", `Archived (${prayerCounts.archived})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={prayerFilter === key}
                onClick={() => setPrayerFilter(key)}
                className={filterPillClass(prayerFilter === key)}
              >
                {label}
              </button>
            ))}
          </div>

          {visiblePrayerRequests.length === 0 ? (
            <Card tinted className="py-10 text-center">
              <h2 className="font-display text-2xl font-bold text-[#0b1d3a]">
                No prayer requests in this view
              </h2>
              <p className="mt-1.5 text-sm text-[#475569]">
                New prayer submissions from `/prayer-request` will appear here.
              </p>
            </Card>
          ) : (
            <div className="space-y-4">
              {visiblePrayerRequests.map((row) => {
                const deleteKey = `prayer:${row.id}`;
                const isDeleting = confirmDeleteKey === deleteKey;
                const statusTone =
                  row.status === "new"
                    ? "gold"
                    : row.status === "prayed_for"
                      ? "navy"
                      : "neutral";

                return (
                  <Card key={row.id} className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#0b1d3a]/10 pb-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={statusTone}>
                          {row.status === "prayed_for"
                            ? "PRAYED FOR"
                            : row.status.toUpperCase()}
                        </Badge>
                        <Badge tone="crimson" icon={<Lock className="size-3" />}>
                          Confidential
                        </Badge>
                        {row.is_anonymous ? (
                          <Badge tone="neutral">Anonymous Requester</Badge>
                        ) : null}
                      </div>
                      <time
                        dateTime={row.created_at}
                        className="text-xs font-medium text-[#475569]"
                      >
                        {formatLagosPastoralTimestamp(row.created_at)}
                      </time>
                    </div>

                    <p className="whitespace-pre-line text-sm leading-relaxed text-[#0b1d3a]">
                      {row.request_body}
                    </p>

                    <div className="grid gap-2 rounded-xl bg-[#faf9f6] px-3.5 py-2.5 text-xs text-[#475569] sm:grid-cols-3">
                      {row.is_anonymous ? (
                        <div className="sm:col-span-3">
                          <span className="font-semibold text-[#0b1d3a]">
                            Requester:{" "}
                          </span>
                          <span>
                            Anonymous (name, email, and phone excluded on
                            submission)
                          </span>
                        </div>
                      ) : (
                        <>
                          <div>
                            <span className="font-semibold text-[#0b1d3a]">
                              Name:{" "}
                            </span>
                            <span>{row.requester_name ?? "Not provided"}</span>
                          </div>
                          <div>
                            <span className="font-semibold text-[#0b1d3a]">
                              Email:{" "}
                            </span>
                            {row.requester_email ? (
                              <a
                                href={`mailto:${row.requester_email}?subject=${encodeURIComponent(
                                  "RCCG Mount Zion Parish — Prayer Follow-Up"
                                )}`}
                                className="font-semibold text-[#0b1d3a] underline underline-offset-4"
                              >
                                {row.requester_email}
                              </a>
                            ) : (
                              <span>Not provided</span>
                            )}
                          </div>
                          <div>
                            <span className="font-semibold text-[#0b1d3a]">
                              Phone:{" "}
                            </span>
                            <span>{row.requester_phone ?? "Not provided"}</span>
                          </div>
                        </>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="flex flex-wrap gap-2">
                        {row.status !== "prayed_for" ? (
                          <Button
                            type="button"
                            variant="primary"
                            size="md"
                            disabled={isPending}
                            onClick={() =>
                              handlePrayerStatus(row.id, "prayed_for")
                            }
                          >
                            <CheckCircle2
                              className="size-4"
                              aria-hidden="true"
                            />
                            <span>Mark Prayed For</span>
                          </Button>
                        ) : null}

                        {row.status !== "new" ? (
                          <Button
                            type="button"
                            variant="secondary"
                            size="md"
                            disabled={isPending}
                            onClick={() => handlePrayerStatus(row.id, "new")}
                          >
                            <RotateCcw className="size-4" aria-hidden="true" />
                            <span>Move to New</span>
                          </Button>
                        ) : null}

                        {row.status !== "archived" ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="md"
                            disabled={isPending}
                            onClick={() =>
                              handlePrayerStatus(row.id, "archived")
                            }
                          >
                            <Archive className="size-4" aria-hidden="true" />
                            <span>Archive</span>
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
                              onClick={() => handlePrayerDelete(row.id)}
                            >
                              <Trash2 className="size-4" aria-hidden="true" />
                              <span>Confirm Delete</span>
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="md"
                              disabled={isPending}
                              onClick={() => setConfirmDeleteKey(null)}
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
                            onClick={() => setConfirmDeleteKey(deleteKey)}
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
      ) : (
        <div
          id={contactPanelId}
          role="tabpanel"
          aria-labelledby={contactTabId}
          className="space-y-4"
        >
          <div
            role="group"
            aria-label="Filter contact messages by status"
            className="flex flex-wrap gap-2 rounded-2xl border border-[#0b1d3a]/15 bg-white p-4"
          >
            {(
              [
                ["all", `All (${contactCounts.all})`],
                ["new", `New (${contactCounts.new})`],
                ["replied", `Replied (${contactCounts.replied})`],
                ["archived", `Archived (${contactCounts.archived})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={contactFilter === key}
                onClick={() => setContactFilter(key)}
                className={filterPillClass(contactFilter === key)}
              >
                {label}
              </button>
            ))}
          </div>

          {visibleContactMessages.length === 0 ? (
            <Card tinted className="py-10 text-center">
              <h2 className="font-display text-2xl font-bold text-[#0b1d3a]">
                No contact messages in this view
              </h2>
              <p className="mt-1.5 text-sm text-[#475569]">
                New enquiries sent through `/contact` will appear here.
              </p>
            </Card>
          ) : (
            <div className="space-y-4">
              {visibleContactMessages.map((row) => {
                const deleteKey = `contact:${row.id}`;
                const isDeleting = confirmDeleteKey === deleteKey;
                const statusTone =
                  row.status === "new"
                    ? "gold"
                    : row.status === "replied"
                      ? "navy"
                      : "neutral";

                return (
                  <Card key={row.id} className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#0b1d3a]/10 pb-3">
                      <Badge tone={statusTone}>{row.status.toUpperCase()}</Badge>
                      <time
                        dateTime={row.created_at}
                        className="text-xs font-medium text-[#475569]"
                      >
                        {formatLagosPastoralTimestamp(row.created_at)}
                      </time>
                    </div>

                    <div className="space-y-2">
                      <h3 className="font-display text-2xl font-bold text-[#0b1d3a]">
                        {row.subject}
                      </h3>
                      <p className="whitespace-pre-line text-sm leading-relaxed text-[#16325c]">
                        {row.message_body}
                      </p>
                    </div>

                    <div className="grid gap-2 rounded-xl bg-[#faf9f6] px-3.5 py-2.5 text-xs text-[#475569] sm:grid-cols-3">
                      <div>
                        <span className="font-semibold text-[#0b1d3a]">
                          Sender:{" "}
                        </span>
                        <span>{row.sender_name}</span>
                      </div>
                      <div>
                        <span className="font-semibold text-[#0b1d3a]">
                          Email:{" "}
                        </span>
                        <a
                          href={`mailto:${row.sender_email}?subject=${encodeURIComponent(
                            `Re: ${row.subject}`
                          )}`}
                          className="font-semibold text-[#0b1d3a] underline underline-offset-4"
                        >
                          {row.sender_email}
                        </a>
                      </div>
                      <div>
                        <span className="font-semibold text-[#0b1d3a]">
                          Phone:{" "}
                        </span>
                        <span>{row.sender_phone ?? "Not provided"}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="flex flex-wrap gap-2">
                        <a
                          href={`mailto:${row.sender_email}?subject=${encodeURIComponent(
                            `Re: ${row.subject}`
                          )}`}
                          className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#0b1d3a]/25 bg-white px-4 py-2 text-sm font-semibold text-[#0b1d3a] hover:bg-[#f2eee6]"
                        >
                          <Mail className="size-4" aria-hidden="true" />
                          <span>Reply via Email</span>
                        </a>

                        {row.status !== "replied" ? (
                          <Button
                            type="button"
                            variant="primary"
                            size="md"
                            disabled={isPending}
                            onClick={() =>
                              handleContactStatus(row.id, "replied")
                            }
                          >
                            <CheckCircle2
                              className="size-4"
                              aria-hidden="true"
                            />
                            <span>Mark Replied</span>
                          </Button>
                        ) : null}

                        {row.status !== "new" ? (
                          <Button
                            type="button"
                            variant="secondary"
                            size="md"
                            disabled={isPending}
                            onClick={() => handleContactStatus(row.id, "new")}
                          >
                            <RotateCcw className="size-4" aria-hidden="true" />
                            <span>Move to New</span>
                          </Button>
                        ) : null}

                        {row.status !== "archived" ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="md"
                            disabled={isPending}
                            onClick={() =>
                              handleContactStatus(row.id, "archived")
                            }
                          >
                            <Archive className="size-4" aria-hidden="true" />
                            <span>Archive</span>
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
                              onClick={() => handleContactDelete(row.id)}
                            >
                              <Trash2 className="size-4" aria-hidden="true" />
                              <span>Confirm Delete</span>
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="md"
                              disabled={isPending}
                              onClick={() => setConfirmDeleteKey(null)}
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
                            onClick={() => setConfirmDeleteKey(deleteKey)}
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
      )}
    </div>
  );
}
