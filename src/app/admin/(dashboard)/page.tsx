import Link from "next/link";
import { requireActiveAdmin } from "@/lib/auth/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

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
    hymnsTotalRes,
    hymnsBilingualRes,
    projectionRes,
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
    supabase.from("hymns").select("id", { count: "exact", head: true }),
    supabase
      .from("hymns")
      .select("id", { count: "exact", head: true })
      .not("title_yo", "is", null),
    supabase
      .from("live_projection_state")
      .select("mode, active_hymn_number")
      .eq("id", 1)
      .maybeSingle(),
  ]);

  const projectionStatusLabel = projectionRes.data?.active_hymn_number
    ? `Hymn #${projectionRes.data.active_hymn_number}`
    : (projectionRes.data?.mode ?? "logo").toUpperCase();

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

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((card) => (
          <div
            key={card.title}
            className="flex flex-col justify-between rounded-xl border border-[#0b1d3a]/15 bg-white p-5 shadow-sm"
          >
            <div>
              <p className="text-sm font-semibold text-[#475569]">{card.title}</p>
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
