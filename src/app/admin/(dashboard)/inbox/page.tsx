import { AdminInboxClient } from "@/components/admin/AdminInboxClient";
import { Card } from "@/components/ui/Card";
import { requireActiveAdmin } from "@/lib/auth/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AdminInboxPage() {
  await requireActiveAdmin();
  const supabase = await createSupabaseServerClient();

  const [prayerRes, contactRes] = await Promise.all([
    supabase
      .from("prayer_requests")
      .select("*")
      .order("created_at", { ascending: false }),
    supabase
      .from("contact_messages")
      .select("*")
      .order("created_at", { ascending: false }),
  ]);

  const prayerRequests = prayerRes.data ?? [];
  const contactMessages = contactRes.data ?? [];

  const newPrayerCount = prayerRequests.filter((r) => r.status === "new").length;
  const newContactCount = contactMessages.filter(
    (r) => r.status === "new"
  ).length;

  return (
    <section aria-labelledby="admin-inbox-heading" className="space-y-6">
      <div>
        <h1
          id="admin-inbox-heading"
          className="font-display text-3xl font-bold text-[#0b1d3a]"
        >
          Confidential Pastoral Inbox
        </h1>
        <p className="mt-1 text-sm text-[#475569]">
          Review confidential congregational prayer requests and reply to
          parish contact messages.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <p className="text-xs font-bold tracking-wider text-[#475569] uppercase">
            New Prayer Requests
          </p>
          <p className="mt-1 text-3xl font-bold text-[#9a7209]">
            {newPrayerCount}
          </p>
        </Card>
        <Card>
          <p className="text-xs font-bold tracking-wider text-[#475569] uppercase">
            Total Prayer Requests
          </p>
          <p className="mt-1 text-3xl font-bold text-[#0b1d3a]">
            {prayerRequests.length}
          </p>
        </Card>
        <Card>
          <p className="text-xs font-bold tracking-wider text-[#475569] uppercase">
            New Contact Messages
          </p>
          <p className="mt-1 text-3xl font-bold text-[#9a7209]">
            {newContactCount}
          </p>
        </Card>
        <Card>
          <p className="text-xs font-bold tracking-wider text-[#475569] uppercase">
            Total Contact Messages
          </p>
          <p className="mt-1 text-3xl font-bold text-[#16325c]">
            {contactMessages.length}
          </p>
        </Card>
      </div>

      {prayerRes.error || contactRes.error ? (
        <div
          role="alert"
          className="rounded-xl border border-[#8b1e2d]/30 bg-[#8b1e2d]/10 p-4 text-sm font-medium text-[#8b1e2d]"
        >
          Could not load inbox records:{" "}
          {prayerRes.error?.message ?? contactRes.error?.message}
        </div>
      ) : null}

      <AdminInboxClient
        prayerRequests={prayerRequests}
        contactMessages={contactMessages}
      />
    </section>
  );
}
