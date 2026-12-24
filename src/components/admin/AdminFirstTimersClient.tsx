"use client";

import {
  Cake,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  HeartHandshake,
  Mail,
  MessageCircle,
  Phone,
  PlusCircle,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
} from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import {
  deleteFirstTimerAction,
  saveFirstTimerNotesAction,
  updateFirstTimerStatusAction,
} from "@/app/admin/(dashboard)/first-timers/actions";
import { PaperCardModal } from "@/components/admin/PaperCardModal";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { useToast } from "@/components/ui/ToastRegion";
import { buildNigeriaWhatsAppUrl, buildTelHref } from "@/lib/pastoral/whatsapp";
import {
  FIRST_TIMER_AGE_GROUP_LABELS,
  FIRST_TIMER_FOLLOW_UP_STATUS_LABELS,
  FIRST_TIMER_MARITAL_STATUS_LABELS,
  FIRST_TIMER_VISIT_TYPE_LABELS,
  formatBirthdayLabel,
  formatVisitDate,
  type FirstTimerAgeGroup,
  type FirstTimerFollowUpStatus,
  type FirstTimerMaritalStatus,
  type FirstTimerVisitType,
} from "@/lib/validators/first-timer";
import { formatLagosPastoralTimestamp } from "@/lib/validators/pastoral";
import type { FirstTimerWithHandler } from "@/types/database";

type StatusFilter = "all" | FirstTimerFollowUpStatus;

export interface AdminFirstTimersCounts {
  all: number | null;
  new: number | null;
  contacted: number | null;
  integrated: number | null;
  counseling: number | null;
  converts: number | null;
  birthdays: number | null;
}

function formatCount(value: number | null): string {
  return value === null ? "—" : String(value);
}

export interface AdminFirstTimersFilterState {
  status: StatusFilter;
  counseling: boolean;
  converts: boolean;
  birthdays: boolean;
  q: string;
}

interface AdminFirstTimersClientProps {
  rows: FirstTimerWithHandler[];
  counts: AdminFirstTimersCounts;
  totalMatchingCount: number;
  currentPage: number;
  totalPages: number;
  pageSize: number;
  filters: AdminFirstTimersFilterState;
  currentLagosMonth: number;
  todayLagosIso: string;
}

function serializeFilterState(filters: AdminFirstTimersFilterState): string {
  return JSON.stringify([
    filters.status,
    filters.counseling,
    filters.converts,
    filters.birthdays,
    filters.q.trim(),
  ]);
}

function buildFirstTimersHref(
  nextFilters: AdminFirstTimersFilterState,
  page = 1
): string {
  const params = new URLSearchParams();
  if (nextFilters.status !== "all") {
    params.set("status", nextFilters.status);
  }
  if (nextFilters.counseling) {
    params.set("counseling", "1");
  }
  if (nextFilters.converts) {
    params.set("converts", "1");
  }
  if (nextFilters.birthdays) {
    params.set("birthdays", "1");
  }
  const trimmedQ = nextFilters.q.trim();
  if (trimmedQ.length > 0) {
    params.set("q", trimmedQ);
  }
  if (page > 1) {
    params.set("page", String(page));
  }
  const qs = params.toString();
  return qs ? `/admin/first-timers?${qs}` : "/admin/first-timers";
}

export function AdminFirstTimersClient({
  rows,
  counts,
  totalMatchingCount,
  currentPage,
  totalPages,
  pageSize,
  filters,
  currentLagosMonth,
  todayLagosIso,
}: AdminFirstTimersClientProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const [isFilterPending, startFilterTransition] = useTransition();
  const [isMutating, setIsMutating] = useState(false);

  const [activeFilters, setActiveFilters] =
    useState<AdminFirstTimersFilterState>(filters);
  const [searchInput, setSearchInput] = useState(filters.q);
  const [paperModalOpen, setPaperModalOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [statusAnnouncement, setStatusAnnouncement] = useState("");
  const activeFiltersRef = useRef<AdminFirstTimersFilterState>(filters);
  const searchInputRef = useRef(filters.q);
  const debounceTimerRef = useRef<number | null>(null);

  const serverFilterKey = serializeFilterState(filters);

  useEffect(() => {
    if (isFilterPending) {
      return;
    }
    activeFiltersRef.current = filters;
    setActiveFilters(filters);
    if (
      debounceTimerRef.current === null &&
      searchInputRef.current.trim() !== filters.q.trim()
    ) {
      setSearchInput(filters.q);
      searchInputRef.current = filters.q;
    }
  }, [filters, isFilterPending]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const navigateWithFilters = useCallback(
    (
      nextFilters: AdminFirstTimersFilterState,
      page = 1,
      mode: "replace" | "push" = "replace"
    ) => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      activeFiltersRef.current = nextFilters;
      setActiveFilters(nextFilters);

      const href = buildFirstTimersHref(nextFilters, page);
      startFilterTransition(() => {
        if (mode === "push") {
          router.push(href, { scroll: false });
        } else {
          router.replace(href, { scroll: false });
        }
      });
    },
    [router]
  );

  function handleSearchChange(nextValue: string) {
    setSearchInput(nextValue);
    searchInputRef.current = nextValue;
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
    }
    const nextTrimmed = nextValue.trim();
    debounceTimerRef.current = window.setTimeout(() => {
      debounceTimerRef.current = null;
      if (nextTrimmed === activeFiltersRef.current.q.trim()) return;
      navigateWithFilters(
        { ...activeFiltersRef.current, q: nextTrimmed },
        1,
        "replace"
      );
    }, 250);
  }

  function handleSearchSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    const nextTrimmed = searchInputRef.current.trim();
    if (nextTrimmed === activeFiltersRef.current.q.trim()) return;
    navigateWithFilters(
      { ...activeFiltersRef.current, q: nextTrimmed },
      1,
      "replace"
    );
  }

  function resetAllFilters() {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    setSearchInput("");
    searchInputRef.current = "";
    navigateWithFilters(
      {
        status: "all",
        counseling: false,
        converts: false,
        birthdays: false,
        q: "",
      },
      1,
      "replace"
    );
  }

  function handlePaginate(targetPage: number) {
    const pendingSearch = searchInputRef.current.trim();
    const appliedSearch = activeFiltersRef.current.q.trim();
    if (pendingSearch !== appliedSearch) {
      navigateWithFilters(
        {
          ...activeFiltersRef.current,
          q: pendingSearch,
        },
        1,
        "replace"
      );
      return;
    }

    navigateWithFilters(
      {
        ...activeFiltersRef.current,
        q: appliedSearch,
      },
      targetPage,
      "push"
    );
  }

  const visibleRows = activeFilters.counseling
    ? rows.filter(
        (row) => row.needs_counseling && row.follow_up_status !== "integrated"
      )
    : rows;

  const isFilterNavigating =
    isFilterPending || serializeFilterState(activeFilters) !== serverFilterKey;

  const hasActiveFilters =
    activeFilters.status !== "all" ||
    activeFilters.counseling ||
    activeFilters.converts ||
    activeFilters.birthdays ||
    activeFilters.q.trim().length > 0;

  const rangeStart =
    totalMatchingCount === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const rangeEnd = Math.min(
    totalMatchingCount,
    (currentPage - 1) * pageSize + visibleRows.length
  );

  async function handleStatusChange(
    id: string,
    status: FirstTimerFollowUpStatus
  ) {
    setIsMutating(true);
    try {
      const result = await updateFirstTimerStatusAction(id, status);
      if (!result.ok) {
        showToast({
          tone: "error",
          title: "Follow-up status update failed",
          description: result.error,
        });
        return;
      }

      const label = `Marked as ${FIRST_TIMER_FOLLOW_UP_STATUS_LABELS[status]}`;
      setStatusAnnouncement(label);
      showToast({ tone: "success", title: label });
      router.refresh();
    } catch (err) {
      showToast({
        tone: "error",
        title: "Follow-up status update failed",
        description:
          err instanceof Error
            ? err.message
            : "Connection interrupted. Please try again.",
      });
    } finally {
      setIsMutating(false);
    }
  }

  async function handleSaveNotes(row: FirstTimerWithHandler) {
    const notes = noteDrafts[row.id] ?? row.follow_up_notes ?? "";
    setIsMutating(true);
    try {
      const result = await saveFirstTimerNotesAction(row.id, notes);
      if (!result.ok) {
        showToast({
          tone: "error",
          title: "Could not save notes",
          description: result.error,
        });
        return;
      }

      setNoteDrafts((prev) => {
        if (
          !Object.prototype.hasOwnProperty.call(prev, row.id) ||
          prev[row.id] !== notes
        ) {
          return prev;
        }
        const next = { ...prev };
        delete next[row.id];
        return next;
      });
      setStatusAnnouncement("Follow-up notes saved.");
      showToast({ tone: "success", title: "Follow-up notes saved" });
      router.refresh();
    } catch (err) {
      showToast({
        tone: "error",
        title: "Could not save notes",
        description:
          err instanceof Error
            ? err.message
            : "Connection interrupted. Your typed notes are still here — please try again.",
      });
    } finally {
      setIsMutating(false);
    }
  }

  async function handleDelete(id: string) {
    setIsMutating(true);
    try {
      const result = await deleteFirstTimerAction(id);
      if (!result.ok) {
        showToast({
          tone: "error",
          title: "Delete failed",
          description: result.error,
        });
        if (result.notFound) {
          setConfirmDeleteId(null);
          router.refresh();
        }
        return;
      }

      setConfirmDeleteId(null);
      setStatusAnnouncement("Welcome card deleted.");
      showToast({ tone: "success", title: "Welcome card deleted" });
      router.refresh();
    } catch (err) {
      showToast({
        tone: "error",
        title: "Delete failed",
        description:
          err instanceof Error
            ? err.message
            : "Connection interrupted. Please try again.",
      });
    } finally {
      setIsMutating(false);
    }
  }

  const filterPillClass = (active: boolean) =>
    `inline-flex min-h-10 items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
      active
        ? "border-[#0b1d3a] bg-[#0b1d3a] text-white"
        : "border-[#0b1d3a]/20 bg-white text-[#0b1d3a] hover:bg-[#f2eee6]"
    }`;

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
            <strong>NDPR Protected Follow-Up Registry:</strong> Anonymous callers
            cannot query `first_timers`. Only active parish admins can view and
            follow up on guest records.
          </span>
        </div>

        <Button
          type="button"
          variant="primary"
          size="md"
          onClick={() => setPaperModalOpen(true)}
          className="shrink-0"
        >
          <PlusCircle className="size-4" aria-hidden="true" />
          <span>+ Record Paper Card</span>
        </Button>
      </Card>

      {/* Filter & Search Toolbar */}
      <div className="space-y-3 rounded-2xl border border-[#0b1d3a]/15 bg-white p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="group"
            aria-label="Filter first-timers by follow-up status"
            className="flex flex-wrap gap-2"
          >
            {(
              [
                ["all", `All (${formatCount(counts.all)})`],
                ["new", `New (${formatCount(counts.new)})`],
                ["contacted", `Contacted (${formatCount(counts.contacted)})`],
                [
                  "integrated",
                  `Integrated (${formatCount(counts.integrated)})`,
                ],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={activeFilters.status === key}
                onClick={() =>
                  navigateWithFilters(
                    {
                      ...activeFiltersRef.current,
                      status: key,
                      q: searchInputRef.current.trim(),
                    },
                    1,
                    "replace"
                  )
                }
                className={filterPillClass(activeFilters.status === key)}
              >
                {label}
              </button>
            ))}
          </div>

          <search className="w-full lg:max-w-xs">
            <form onSubmit={handleSearchSubmit} className="relative">
              <label htmlFor="first-timers-search" className="visually-hidden">
                Search guests by name, phone, email, or nearest bus stop
              </label>
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#475569]"
              />
              <input
                id="first-timers-search"
                type="search"
                value={searchInput}
                onChange={(e) => handleSearchChange(e.target.value)}
                placeholder="Search name, phone, bus stop..."
                className="min-h-10 w-full rounded-lg border border-[#0b1d3a]/25 bg-[#faf9f6] py-2 pr-3 pl-9 text-sm text-[#0b1d3a] placeholder:text-[#64748b] focus:border-[#0b1d3a] focus:bg-white"
              />
            </form>
          </search>
        </div>

        <div
          role="group"
          aria-label="Quick pastoral filters"
          className="flex flex-wrap items-center gap-2 border-t border-[#0b1d3a]/10 pt-3"
        >
          <span className="text-xs font-bold tracking-wider text-[#475569] uppercase">
            Quick Filters:
          </span>

          <button
            type="button"
            aria-pressed={activeFilters.counseling}
            onClick={() =>
              navigateWithFilters(
                {
                  ...activeFiltersRef.current,
                  counseling: !activeFiltersRef.current.counseling,
                  q: searchInputRef.current.trim(),
                },
                1,
                "replace"
              )
            }
            className={filterPillClass(activeFilters.counseling)}
          >
            <HeartHandshake className="size-3.5" aria-hidden="true" />
            <span>Needs Counseling ({formatCount(counts.counseling)})</span>
          </button>

          <button
            type="button"
            aria-pressed={activeFilters.converts}
            onClick={() =>
              navigateWithFilters(
                {
                  ...activeFiltersRef.current,
                  converts: !activeFiltersRef.current.converts,
                  q: searchInputRef.current.trim(),
                },
                1,
                "replace"
              )
            }
            className={filterPillClass(activeFilters.converts)}
          >
            <span>New Converts ({formatCount(counts.converts)})</span>
          </button>

          <button
            type="button"
            aria-pressed={activeFilters.birthdays}
            onClick={() =>
              navigateWithFilters(
                {
                  ...activeFiltersRef.current,
                  birthdays: !activeFiltersRef.current.birthdays,
                  q: searchInputRef.current.trim(),
                },
                1,
                "replace"
              )
            }
            className={filterPillClass(activeFilters.birthdays)}
          >
            <Cake className="size-3.5" aria-hidden="true" />
            <span>Birthdays This Month ({formatCount(counts.birthdays)})</span>
          </button>

          {hasActiveFilters ? (
            <button
              type="button"
              onClick={resetAllFilters}
              className="ml-auto inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#0b1d3a]/20 bg-[#faf9f6] px-3 py-1.5 text-xs font-semibold text-[#0b1d3a] hover:bg-[#f2eee6] cursor-pointer"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              <span>Reset Filters</span>
            </button>
          ) : null}
        </div>
      </div>

      {visibleRows.length === 0 ? (
        isFilterNavigating ? (
          <Card
            tinted
            role="status"
            aria-live="polite"
            aria-busy="true"
            className="py-10 text-center"
          >
            <h2 className="font-display text-2xl font-bold text-[#0b1d3a]">
              Updating welcome cards&hellip;
            </h2>
            <p className="mt-1.5 text-sm text-[#475569]">
              Loading matching records for your selected filters.
            </p>
          </Card>
        ) : (
          <Card tinted className="py-10 text-center">
            <h2 className="font-display text-2xl font-bold text-[#0b1d3a]">
              No welcome cards match this view
            </h2>
            <p className="mt-1.5 text-sm text-[#475569]">
              Adjust the filters above or record a physical welcome card using
              the button at the top.
            </p>
            {hasActiveFilters ? (
              <div className="mt-4">
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  onClick={resetAllFilters}
                >
                  <RotateCcw className="size-4" aria-hidden="true" />
                  <span>Clear All Filters</span>
                </Button>
              </div>
            ) : null}
          </Card>
        )
      ) : (
        <div
          className="space-y-4"
          aria-busy={isFilterNavigating || isMutating}
        >
          {visibleRows.map((row) => {
            const visitType = row.visit_type as FirstTimerVisitType;
            const status = row.follow_up_status as FirstTimerFollowUpStatus;
            const statusTone =
              status === "new"
                ? "gold"
                : status === "contacted"
                  ? "navy"
                  : "neutral";
            const displayName =
              row.title && row.title !== "Other"
                ? `${row.title} ${row.full_name}`
                : row.full_name;
            const birthdayLabel = formatBirthdayLabel(
              row.birth_month,
              row.birth_day
            );
            const isBirthdayThisMonth = row.birth_month === currentLagosMonth;
            const whatsappUrl = buildNigeriaWhatsAppUrl({
              fullName: row.full_name,
              title: row.title,
              phone: row.phone,
              visitType,
            });
            const telHref = buildTelHref(row.phone);
            const noteValue = noteDrafts[row.id] ?? row.follow_up_notes ?? "";
            const notesChanged =
              noteValue.trim() !== (row.follow_up_notes ?? "").trim();
            const isDeleting = confirmDeleteId === row.id;

            return (
              <Card
                key={row.id}
                data-testid={`first-timer-card-${row.id}`}
                className="space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#0b1d3a]/10 pb-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-2xl font-bold text-[#0b1d3a]">
                        {displayName}
                      </h2>
                      <Badge tone={statusTone}>
                        {FIRST_TIMER_FOLLOW_UP_STATUS_LABELS[status].toUpperCase()}
                      </Badge>
                      <Badge
                        tone={
                          visitType === "new_convert" || visitType === "both"
                            ? "gold"
                            : "neutral"
                        }
                      >
                        {FIRST_TIMER_VISIT_TYPE_LABELS[visitType]}
                      </Badge>
                      {row.needs_counseling ? (
                        <Badge
                          tone="crimson"
                          icon={<HeartHandshake className="size-3" />}
                        >
                          Needs Counseling
                        </Badge>
                      ) : null}
                      {birthdayLabel ? (
                        <Badge
                          tone={isBirthdayThisMonth ? "gold" : "neutral"}
                          icon={<Cake className="size-3" />}
                        >
                          {birthdayLabel}
                        </Badge>
                      ) : null}
                    </div>

                    <p className="text-xs font-medium text-[#475569]">
                      Visited:{" "}
                      <strong className="text-[#0b1d3a]">
                        {formatVisitDate(row.visit_date)}
                      </strong>{" "}
                      &bull; Source:{" "}
                      <span>
                        {row.entry_source === "paper_card"
                          ? "Paper Card"
                          : "Web QR (/welcome)"}
                      </span>
                    </p>
                  </div>

                  <time
                    dateTime={row.created_at}
                    className="text-xs font-medium text-[#475569]"
                  >
                    Submitted {formatLagosPastoralTimestamp(row.created_at)}
                  </time>
                </div>

                {/* Details Grid */}
                <div className="grid gap-3 rounded-xl bg-[#faf9f6] p-3.5 text-xs text-[#475569] sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <span className="font-semibold text-[#0b1d3a]">Phone: </span>
                    <span>{row.phone}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-[#0b1d3a]">Email: </span>
                    <span>{row.email ?? "Not provided"}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-[#0b1d3a]">
                      Nearest Bus Stop:{" "}
                    </span>
                    <span>{row.nearest_bus_stop ?? "Not provided"}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-[#0b1d3a]">
                      Home Address:{" "}
                    </span>
                    <span>{row.home_address ?? "Not provided"}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-[#0b1d3a]">
                      Time at Home:{" "}
                    </span>
                    <span>{row.time_available_at_home ?? "Not provided"}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-[#0b1d3a]">
                      Profile:{" "}
                    </span>
                    <span>
                      {[
                        row.age_group
                          ? FIRST_TIMER_AGE_GROUP_LABELS[
                              row.age_group as FirstTimerAgeGroup
                            ]
                          : null,
                        row.marital_status
                          ? FIRST_TIMER_MARITAL_STATUS_LABELS[
                              row.marital_status as FirstTimerMaritalStatus
                            ]
                          : null,
                        row.occupation,
                      ]
                        .filter(Boolean)
                        .join(" · ") || "Not provided"}
                    </span>
                  </div>
                  {row.is_born_again !== null ? (
                    <div className="sm:col-span-2 lg:col-span-3">
                      <span className="font-semibold text-[#0b1d3a]">
                        Born Again:{" "}
                      </span>
                      <span>
                        {row.is_born_again
                          ? `Yes${
                              row.born_again_when
                                ? ` · When: ${row.born_again_when}`
                                : ""
                            }${
                              row.born_again_where
                                ? ` · Where: ${row.born_again_where}`
                                : ""
                            }`
                          : "No"}
                      </span>
                    </div>
                  ) : null}
                </div>

                {/* 1-Tap Outreach Row */}
                <div className="flex flex-wrap items-center gap-2">
                  {whatsappUrl ? (
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#0b6623] px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-[#09531c]"
                    >
                      <MessageCircle className="size-4" aria-hidden="true" />
                      <span>WhatsApp Follow-Up</span>
                    </a>
                  ) : null}

                  {telHref ? (
                    <a
                      href={telHref}
                      className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#0b1d3a]/25 bg-white px-3.5 py-2 text-xs font-semibold text-[#0b1d3a] hover:bg-[#f2eee6]"
                    >
                      <Phone className="size-4" aria-hidden="true" />
                      <span>Call</span>
                    </a>
                  ) : null}

                  {row.email ? (
                    <a
                      href={`mailto:${row.email}?subject=${encodeURIComponent(
                        "Welcome to RCCG Mount Zion Parish, Gbagada"
                      )}`}
                      className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#0b1d3a]/25 bg-white px-3.5 py-2 text-xs font-semibold text-[#0b1d3a] hover:bg-[#f2eee6]"
                    >
                      <Mail className="size-4" aria-hidden="true" />
                      <span>Send Email</span>
                    </a>
                  ) : null}
                </div>

                {/* Follow-Up Notes */}
                <div className="space-y-2 rounded-xl border border-[#0b1d3a]/12 bg-[#faf9f6] p-3.5">
                  <label
                    htmlFor={`notes-${row.id}`}
                    className="block text-xs font-bold text-[#0b1d3a]"
                  >
                    Follow-Up Notes
                  </label>
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                    <textarea
                      id={`notes-${row.id}`}
                      rows={2}
                      maxLength={2000}
                      value={noteValue}
                      onChange={(e) =>
                        setNoteDrafts((prev) => ({
                          ...prev,
                          [row.id]: e.target.value,
                        }))
                      }
                      placeholder="Record call outcomes, visitation updates, or prayer needs..."
                      className="min-h-16 flex-1 rounded-lg border border-[#0b1d3a]/20 bg-white px-3 py-2 text-xs text-[#0b1d3a] placeholder:text-[#64748b] focus:border-[#0b1d3a]"
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      size="md"
                      disabled={isMutating || !notesChanged}
                      onClick={() => handleSaveNotes(row)}
                      className="shrink-0 text-xs"
                    >
                      <Save className="size-3.5" aria-hidden="true" />
                      <span>Save Notes</span>
                    </Button>
                  </div>

                  {row.admin_profiles?.full_name || row.contacted_at ? (
                    <p className="text-[11px] text-[#475569]">
                      {row.admin_profiles?.full_name
                        ? `Last handled by ${row.admin_profiles.full_name}`
                        : "Handled"}
                      {row.contacted_at
                        ? ` · Contacted ${formatLagosPastoralTimestamp(
                            row.contacted_at
                          )}`
                        : ""}
                    </p>
                  ) : null}
                </div>

                {/* Status Transitions & Delete */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap gap-2">
                    {status !== "contacted" ? (
                      <Button
                        type="button"
                        variant="primary"
                        size="md"
                        disabled={isMutating}
                        onClick={() => handleStatusChange(row.id, "contacted")}
                      >
                        <CheckCircle2 className="size-4" aria-hidden="true" />
                        <span>Mark Contacted</span>
                      </Button>
                    ) : null}

                    {status !== "integrated" ? (
                      <Button
                        type="button"
                        variant="gold"
                        size="md"
                        disabled={isMutating}
                        onClick={() => handleStatusChange(row.id, "integrated")}
                      >
                        <UserCheck className="size-4" aria-hidden="true" />
                        <span>Mark Integrated</span>
                      </Button>
                    ) : null}

                    {status !== "new" ? (
                      <Button
                        type="button"
                        variant="secondary"
                        size="md"
                        disabled={isMutating}
                        onClick={() => handleStatusChange(row.id, "new")}
                      >
                        <RotateCcw className="size-4" aria-hidden="true" />
                        <span>Move to New</span>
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
                          disabled={isMutating}
                          onClick={() => handleDelete(row.id)}
                        >
                          <Trash2 className="size-4" aria-hidden="true" />
                          <span>Confirm Delete</span>
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="md"
                          disabled={isMutating}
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
                        disabled={isMutating}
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

      {totalMatchingCount > 0 ? (
        <nav
          aria-label="First-timers pagination"
          className="flex flex-col gap-3 rounded-2xl border border-[#0b1d3a]/15 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <p className="text-xs font-medium text-[#475569]">
            Showing{" "}
            <span className="font-bold text-[#0b1d3a]">
              {rangeStart}&ndash;{rangeEnd}
            </span>{" "}
            of{" "}
            <span className="font-bold text-[#0b1d3a]">
              {totalMatchingCount}
            </span>{" "}
            matching record{totalMatchingCount === 1 ? "" : "s"} (Page{" "}
            <span className="font-bold text-[#0b1d3a]">{currentPage}</span> of{" "}
            <span className="font-bold text-[#0b1d3a]">{totalPages}</span>)
          </p>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={isFilterNavigating || isMutating || currentPage <= 1}
              onClick={() => handlePaginate(Math.max(1, currentPage - 1))}
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
              <span>Previous</span>
            </Button>

            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={
                isFilterNavigating || isMutating || currentPage >= totalPages
              }
              onClick={() =>
                handlePaginate(Math.min(totalPages, currentPage + 1))
              }
            >
              <span>Next</span>
              <ChevronRight className="size-4" aria-hidden="true" />
            </Button>
          </div>
        </nav>
      ) : null}

      <PaperCardModal
        open={paperModalOpen}
        onOpenChange={setPaperModalOpen}
        todayLagosIso={todayLagosIso}
        existingRows={rows}
        isFilteredView={
          filters.status !== "all" ||
          filters.counseling ||
          filters.converts ||
          filters.birthdays ||
          filters.q.trim().length > 0 ||
          currentPage > 1
        }
        onRefreshRegistry={() => router.refresh()}
        onCreated={() => router.refresh()}
      />
    </div>
  );
}
