import {
  AdminFirstTimersClient,
  type AdminFirstTimersCounts,
  type AdminFirstTimersFilterState,
} from "@/components/admin/AdminFirstTimersClient";
import { Card } from "@/components/ui/Card";
import { requireActiveAdmin } from "@/lib/auth/admin";
import { sanitizePostgrestSearchTerm } from "@/lib/media/storage";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  BIRTH_MONTHS,
  getCurrentLagosDateInfo,
  type FirstTimerFollowUpStatus,
} from "@/lib/validators/first-timer";
import type { FirstTimerWithHandler } from "@/types/database";

export const dynamic = "force-dynamic";

const ADMIN_FIRST_TIMERS_PAGE_SIZE = 25;

type SearchParamValue = string | string[] | undefined;

interface AdminFirstTimersPageProps {
  searchParams: Promise<Record<string, SearchParamValue>>;
}

function getSingleParam(
  params: Record<string, SearchParamValue>,
  key: string
): string | undefined {
  const value = params[key];
  return Array.isArray(value) ? value[0] : value;
}

function parseStatusFilter(
  raw: string | undefined
): "all" | FirstTimerFollowUpStatus {
  if (raw === "new" || raw === "contacted" || raw === "integrated") {
    return raw;
  }
  return "all";
}

function parsePageNumber(raw: string | undefined): number {
  if (!raw) return 1;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
}

export default async function AdminFirstTimersPage({
  searchParams,
}: AdminFirstTimersPageProps) {
  await requireActiveAdmin();
  const resolvedParams = await searchParams;
  const supabase = await createSupabaseServerClient();
  const currentLagos = getCurrentLagosDateInfo();
  const currentMonthName =
    BIRTH_MONTHS.find((m) => m.value === currentLagos.month)?.label ??
    "This Month";

  const statusFilter = parseStatusFilter(
    getSingleParam(resolvedParams, "status")
  );
  const onlyCounseling =
    getSingleParam(resolvedParams, "counseling") === "1";
  const onlyNewConverts =
    getSingleParam(resolvedParams, "converts") === "1";
  const onlyBirthdays =
    getSingleParam(resolvedParams, "birthdays") === "1";
  const rawQuery = (getSingleParam(resolvedParams, "q") ?? "").trim();
  const safeSearch = sanitizePostgrestSearchTerm(rawQuery);
  const requestedPage = parsePageNumber(
    getSingleParam(resolvedParams, "page")
  );

  function buildFilteredListQuery(from: number, to: number) {
    let query = supabase
      .from("first_timers")
      .select("*, admin_profiles:handled_by(full_name)", { count: "exact" });

    if (statusFilter !== "all") {
      query = query.eq("follow_up_status", statusFilter);
    }
    if (onlyCounseling) {
      query = query
        .eq("needs_counseling", true)
        .neq("follow_up_status", "integrated");
    }
    if (onlyNewConverts) {
      query = query.in("visit_type", ["new_convert", "both"]);
    }
    if (onlyBirthdays) {
      query = query.eq("birth_month", currentLagos.month);
    }
    if (safeSearch.length > 0) {
      const pattern = `%${safeSearch}%`;
      query = query.or(
        `full_name.ilike.${pattern},phone.ilike.${pattern},email.ilike.${pattern},nearest_bus_stop.ilike.${pattern},home_address.ilike.${pattern},occupation.ilike.${pattern}`
      );
    }

    return query
      .order("visit_date", { ascending: false })
      .order("created_at", { ascending: false })
      .range(from, to);
  }

  const initialFrom = (requestedPage - 1) * ADMIN_FIRST_TIMERS_PAGE_SIZE;
  const initialTo = initialFrom + ADMIN_FIRST_TIMERS_PAGE_SIZE - 1;

  const [
    initialRowsRes,
    totalCountRes,
    newCountRes,
    contactedCountRes,
    integratedCountRes,
    counselingCountRes,
    newConvertsCountRes,
    birthdaysCountRes,
  ] = await Promise.all([
    buildFilteredListQuery(initialFrom, initialTo),
    supabase.from("first_timers").select("id", { count: "exact", head: true }),
    supabase
      .from("first_timers")
      .select("id", { count: "exact", head: true })
      .eq("follow_up_status", "new"),
    supabase
      .from("first_timers")
      .select("id", { count: "exact", head: true })
      .eq("follow_up_status", "contacted"),
    supabase
      .from("first_timers")
      .select("id", { count: "exact", head: true })
      .eq("follow_up_status", "integrated"),
    supabase
      .from("first_timers")
      .select("id", { count: "exact", head: true })
      .eq("needs_counseling", true)
      .neq("follow_up_status", "integrated"),
    supabase
      .from("first_timers")
      .select("id", { count: "exact", head: true })
      .in("visit_type", ["new_convert", "both"]),
    supabase
      .from("first_timers")
      .select("id", { count: "exact", head: true })
      .eq("birth_month", currentLagos.month),
  ]);

  let rowsRes = initialRowsRes;
  let fetchedPage = requestedPage;
  if (rowsRes.error?.code === "PGRST103" && requestedPage > 1) {
    rowsRes = await buildFilteredListQuery(0, ADMIN_FIRST_TIMERS_PAGE_SIZE - 1);
    fetchedPage = 1;
  }

  const initialTotalCount = rowsRes.error ? 0 : (rowsRes.count ?? 0);
  const initialTotalPages = Math.max(
    1,
    Math.ceil(initialTotalCount / ADMIN_FIRST_TIMERS_PAGE_SIZE)
  );
  const clampedTargetPage = Math.min(requestedPage, initialTotalPages);

  if (
    !rowsRes.error &&
    clampedTargetPage !== fetchedPage &&
    initialTotalCount > 0
  ) {
    const clampedFrom =
      (clampedTargetPage - 1) * ADMIN_FIRST_TIMERS_PAGE_SIZE;
    const clampedTo = clampedFrom + ADMIN_FIRST_TIMERS_PAGE_SIZE - 1;
    rowsRes = await buildFilteredListQuery(clampedFrom, clampedTo);
    fetchedPage = clampedTargetPage;

    if (rowsRes.error?.code === "PGRST103" && fetchedPage > 1) {
      rowsRes = await buildFilteredListQuery(
        0,
        ADMIN_FIRST_TIMERS_PAGE_SIZE - 1
      );
      fetchedPage = 1;
    }
  }

  const totalMatchingCount = rowsRes.error ? 0 : (rowsRes.count ?? 0);
  const totalPages = Math.max(
    1,
    Math.ceil(totalMatchingCount / ADMIN_FIRST_TIMERS_PAGE_SIZE)
  );
  const currentPage = rowsRes.error ? 1 : Math.min(fetchedPage, totalPages);

  const rows = (rowsRes.data ?? []) as FirstTimerWithHandler[];
  const countResults = [
    totalCountRes,
    newCountRes,
    contactedCountRes,
    integratedCountRes,
    counselingCountRes,
    newConvertsCountRes,
    birthdaysCountRes,
  ];
  const hasCountError = countResults.some((res) => Boolean(res.error));

  const counts: AdminFirstTimersCounts = {
    all: totalCountRes.error ? null : (totalCountRes.count ?? 0),
    new: newCountRes.error ? null : (newCountRes.count ?? 0),
    contacted: contactedCountRes.error ? null : (contactedCountRes.count ?? 0),
    integrated: integratedCountRes.error
      ? null
      : (integratedCountRes.count ?? 0),
    counseling: counselingCountRes.error
      ? null
      : (counselingCountRes.count ?? 0),
    converts: newConvertsCountRes.error
      ? null
      : (newConvertsCountRes.count ?? 0),
    birthdays: birthdaysCountRes.error ? null : (birthdaysCountRes.count ?? 0),
  };

  const formatSummaryCount = (value: number | null) =>
    value === null ? "—" : value;

  const filters: AdminFirstTimersFilterState = {
    status: statusFilter,
    counseling: onlyCounseling,
    converts: onlyNewConverts,
    birthdays: onlyBirthdays,
    q: rawQuery,
  };

  return (
    <section aria-labelledby="admin-first-timers-heading" className="space-y-6">
      <div>
        <h1
          id="admin-first-timers-heading"
          className="font-display text-3xl font-bold text-[#0b1d3a]"
        >
          First-Timers &amp; New Converts Follow-Up
        </h1>
        <p className="mt-1 text-sm text-[#475569]">
          Track digital QR check-ins and transcribed paper welcome cards, reach
          guests in 1 tap via WhatsApp or phone, and celebrate monthly
          birthdays.
        </p>
      </div>

      {hasCountError ? (
        <div
          role="alert"
          className="rounded-xl border border-[#8b1e2d]/30 bg-[#8b1e2d]/10 p-3.5 text-sm font-medium text-[#8b1e2d]"
        >
          Some summary totals could not be loaded and are marked with
          &ldquo;&mdash;&rdquo;; displayed totals are incomplete until
          reloaded.
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <p className="text-xs font-bold tracking-wider text-[#475569] uppercase">
            New (Pending Follow-Up)
          </p>
          <p className="mt-1 text-3xl font-bold text-[#9a7209]">
            {formatSummaryCount(counts.new)}
          </p>
        </Card>
        <Card>
          <p className="text-xs font-bold tracking-wider text-[#475569] uppercase">
            Needs Counseling
          </p>
          <p className="mt-1 text-3xl font-bold text-[#8b1e2d]">
            {formatSummaryCount(counts.counseling)}
          </p>
        </Card>
        <Card>
          <p className="text-xs font-bold tracking-wider text-[#475569] uppercase">
            New Converts
          </p>
          <p className="mt-1 text-3xl font-bold text-[#0b1d3a]">
            {formatSummaryCount(counts.converts)}
          </p>
        </Card>
        <Card>
          <p className="text-xs font-bold tracking-wider text-[#475569] uppercase">
            Birthdays ({currentMonthName})
          </p>
          <p className="mt-1 text-3xl font-bold text-[#16325c]">
            {formatSummaryCount(counts.birthdays)}
          </p>
        </Card>
      </div>

      {rowsRes.error ? (
        <div
          role="alert"
          className="rounded-xl border border-[#8b1e2d]/30 bg-[#8b1e2d]/10 p-4 text-sm font-medium text-[#8b1e2d]"
        >
          Could not load first-timer records: {rowsRes.error.message}
        </div>
      ) : null}

      <AdminFirstTimersClient
        rows={rows}
        counts={counts}
        totalMatchingCount={totalMatchingCount}
        currentPage={currentPage}
        totalPages={totalPages}
        pageSize={ADMIN_FIRST_TIMERS_PAGE_SIZE}
        filters={filters}
        currentLagosMonth={currentLagos.month}
        todayLagosIso={currentLagos.isoDate}
      />
    </section>
  );
}
