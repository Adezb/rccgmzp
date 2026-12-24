import { AlertTriangle, HardDrive } from "lucide-react";
import Link from "next/link";
import { requireActiveAdmin } from "@/lib/auth/admin";
import { mapProjectionRowToSnapshot } from "@/lib/projection/normalize";
import { getOneSignalServerStatus } from "@/lib/push/onesignal";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { LiveProjectionStateRow } from "@/types/database";

export const dynamic = "force-dynamic";

const SIX_HOURS_MS = 6 * 60 * 60 * 1000;

export default async function AdminDashboardPage() {
  const admin = await requireActiveAdmin();
  const supabase = await createSupabaseServerClient();

  const [
    sermonsRes,
    eventsRes,
    galleryRes,
    pendingTestimoniesRes,
    newPrayerRes,
    newContactRes,
    newFirstTimersRes,
    firstTimersCounselingRes,
    hymnsTotalRes,
    hymnsBilingualRes,
    projectionRes,
    pushSentRes,
  ] = await Promise.all([
    supabase.from("sermons").select("id", { count: "exact", head: true }),
    supabase.from("events").select("id", { count: "exact", head: true }),
    supabase.from("gallery_items").select("id", { count: "exact", head: true }),
    supabase
      .from("testimonies")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending"),
    supabase
      .from("prayer_requests")
      .select("id", { count: "exact", head: true })
      .eq("status", "new"),
    supabase
      .from("contact_messages")
      .select("id", { count: "exact", head: true })
      .eq("status", "new"),
    supabase
      .from("first_timers")
      .select("id", { count: "exact", head: true })
      .eq("follow_up_status", "new"),
    supabase
      .from("first_timers")
      .select("id", { count: "exact", head: true })
      .eq("needs_counseling", true)
      .neq("follow_up_status", "integrated"),
    supabase.from("hymns").select("id", { count: "exact", head: true }),
    supabase
      .from("hymns")
      .select("id", { count: "exact", head: true })
      .not("title_yo", "is", null),
    supabase
      .from("live_projection_state")
      .select("*")
      .eq("id", 1)
      .maybeSingle(),
    supabase
      .from("push_notification_logs")
      .select("id", { count: "exact", head: true })
      .eq("status", "sent"),
  ]);

  const pushConfigured = getOneSignalServerStatus().configured;
  const newFirstTimersCount =
    newFirstTimersRes.error || newFirstTimersRes.count === null
      ? null
      : newFirstTimersRes.count;
  const activeCounselingCount =
    firstTimersCounselingRes.error || firstTimersCounselingRes.count === null
      ? null
      : firstTimersCounselingRes.count;
  const hasFirstTimerCountError =
    newFirstTimersCount === null || activeCounselingCount === null;

  const snapshot = mapProjectionRowToSnapshot(
    (projectionRes.data as LiveProjectionStateRow | null) ?? null
  );
  const activeVideo = snapshot.video_announcement;
  const videoMb = activeVideo
    ? (activeVideo.size_bytes / (1024 * 1024)).toFixed(1)
    : null;
  const videoUploadedMs = activeVideo
    ? Date.parse(activeVideo.uploaded_at)
    : Number.NaN;
  const isVideoUrgent =
    Boolean(activeVideo) &&
    Number.isFinite(videoUploadedMs) &&
    Date.now() - videoUploadedMs >= SIX_HOURS_MS;

  const projectionStatusLabel = snapshot.active_hymn_number
    ? `Hymn #${snapshot.active_hymn_number}`
    : snapshot.slide_type === "video" && activeVideo
      ? "VIDEO LIVE"
      : snapshot.slide_type === "custom"
        ? "SERVICE SLIDE"
        : snapshot.mode.toUpperCase();

  const cards = [
    {
      title: "Sermons",
      count: sermonsRes.count ?? 0,
      href: "/admin/sermons",
      note: "Publish text devotionals, video & MP3 sermons",
    },
    {
      title: "Hymns",
      count: hymnsTotalRes.count ?? 0,
      href: "/admin/hymns",
      note: `${hymnsBilingualRes.count ?? 0} bilingual EN+YO hymns synced offline`,
    },
    {
      title: "Live Presenter",
      count: projectionStatusLabel,
      href: "/admin/presenter",
      note: "Control OBS sanctuary screens, queues & QR overlays",
    },
    {
      title: "Events",
      count: eventsRes.count ?? 0,
      href: "/admin/events",
      note: "Manage upcoming programmes, themes & flyers",
    },
    {
      title: "Gallery Items",
      count: galleryRes.count ?? 0,
      href: "/admin/gallery",
      note: "Curate parish photo showcase & display order",
    },
    {
      title: "Pending Testimonies",
      count: pendingTestimoniesRes.count ?? 0,
      href: "/admin/testimonies",
      note: "Moderate submissions & export A4 Pulpit PDF",
    },
    {
      title: "New Prayer Requests",
      count: newPrayerRes.count ?? 0,
      href: "/admin/inbox",
      note: "Review confidential pastoral prayer requests",
    },
    {
      title: "New Contact Messages",
      count: newContactRes.count ?? 0,
      href: "/admin/inbox",
      note: "Respond to parish enquiries & ministry interest",
    },
    {
      title: "New First-Timers",
      count: newFirstTimersCount === null ? "—" : newFirstTimersCount,
      href: "/admin/first-timers",
      note:
        newFirstTimersCount === null
          ? "First-timer count unavailable — open registry to verify pending cards"
          : "Follow up on digital QR & physical welcome cards",
    },
    {
      title: "Push Alerts",
      count: pushSentRes.count ?? 0,
      href: "/admin/notifications",
      note: pushConfigured
        ? "OneSignal Ready · Broadcast parish updates & review history"
        : "Setup Pending · Configure OneSignal keys to send alerts",
    },
  ];

  return (
    <section aria-labelledby="admin-dashboard-heading" className="space-y-6">
      <div>
        <h1 id="admin-dashboard-heading" className="text-2xl font-bold text-[#0b1d3a]">
          Admin Dashboard
        </h1>
        <p className="mt-1 text-sm text-[#475569]">
          Welcome, {admin.full_name}. Select a parish workspace below.
        </p>
      </div>

      {hasFirstTimerCountError ? (
        <div
          role="alert"
          data-testid="dashboard-first-timers-count-error"
          className="rounded-xl border border-[#8b1e2d]/30 bg-[#8b1e2d]/10 px-4 py-3 text-sm font-medium text-[#721623]"
        >
          Some first-timer follow-up totals could not be loaded and are marked
          with &ldquo;&mdash;&rdquo;; displayed totals are unavailable until
          reloaded.{" "}
          <Link
            href="/admin/first-timers"
            className="font-bold underline underline-offset-4"
          >
            Open First-Timers
          </Link>
        </div>
      ) : null}

      {activeVideo && videoMb ? (
        <div
          role={isVideoUrgent ? "alert" : "status"}
          data-testid="dashboard-video-cleanup-reminder"
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            isVideoUrgent
              ? "border-[#8b1e2d]/45 bg-[#8b1e2d]/10 text-[#721623]"
              : "border-[#c59b27]/55 bg-[#f3e4b2]/45 text-[#5c4302]"
          }`}
        >
          <div className="flex items-center gap-2.5">
            {isVideoUrgent ? (
              <AlertTriangle aria-hidden="true" className="size-4 shrink-0" />
            ) : (
              <HardDrive aria-hidden="true" className="size-4 shrink-0" />
            )}
            <span>
              <strong>
                {isVideoUrgent
                  ? "Past-Service Video Pending Cleanup:"
                  : "Video Announcement Stored:"}
              </strong>{" "}
              {activeVideo.title} ({videoMb} MB). Delete after service in Live
              Presenter.
            </span>
          </div>
          <Link
            href="/admin/presenter"
            className="font-bold underline underline-offset-4"
          >
            Open Live Presenter
          </Link>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((card) => (
          <div
            key={card.title}
            className="flex flex-col justify-between rounded-xl border border-[#0b1d3a]/15 bg-white p-5 shadow-sm"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-[#475569]">{card.title}</p>
                {card.title === "Live Presenter" && activeVideo && videoMb ? (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                      isVideoUrgent
                        ? "bg-[#8b1e2d] text-white"
                        : "bg-[#f3e4b2] text-[#5c4302]"
                    }`}
                  >
                    {videoMb} MB video pending cleanup
                  </span>
                ) : null}
                {card.title === "New First-Timers" &&
                activeCounselingCount === null ? (
                  <span className="rounded-full bg-[#f3e4b2] px-2.5 py-0.5 text-[11px] font-bold text-[#5c4302]">
                    Counseling count unavailable
                  </span>
                ) : card.title === "New First-Timers" &&
                  activeCounselingCount !== null &&
                  activeCounselingCount > 0 ? (
                  <span className="rounded-full bg-[#8b1e2d] px-2.5 py-0.5 text-[11px] font-bold text-white">
                    {activeCounselingCount} Needs Counseling
                  </span>
                ) : null}
              </div>
              <p className="mt-2 text-3xl font-bold text-[#0b1d3a]">{card.count}</p>
              <p className="mt-1 text-xs text-[#64748b]">{card.note}</p>
            </div>
            <div className="mt-4">
              <Link
                href={card.href}
                className="inline-flex min-h-9 items-center text-sm font-semibold text-[#16325c] underline underline-offset-4 hover:text-[#0b1d3a]"
              >
                Open {card.title}
              </Link>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
