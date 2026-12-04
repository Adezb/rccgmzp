import { TestimonyModerationQueue } from "@/components/admin/TestimonyModerationQueue";
import { Card } from "@/components/ui/Card";
import { requireActiveAdmin } from "@/lib/auth/admin";
import { selectUnreadServiceTestimonies } from "@/lib/pdf/pulpit-helpers";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AdminTestimoniesPage() {
  await requireActiveAdmin();
  const supabase = await createSupabaseServerClient();

  const { data: testimonies, error } = await supabase
    .from("testimonies")
    .select("*")
    .order("created_at", { ascending: false });

  const rows = testimonies ?? [];
  const pendingCount = rows.filter((r) => r.status === "pending").length;
  const approvedCount = rows.filter((r) => r.status === "approved").length;
  const unreadPulpitCount = selectUnreadServiceTestimonies(rows).length;
  const archivedCount = rows.filter((r) => r.status === "archived").length;

  return (
    <section aria-labelledby="admin-testimonies-heading" className="space-y-6">
      <div>
        <h1
          id="admin-testimonies-heading"
          className="font-display text-3xl font-bold text-[#0b1d3a]"
        >
          Testimony Moderation &amp; Pulpit PDF
        </h1>
        <p className="mt-1 text-sm text-[#475569]">
          Review congregational testimonies, approve online sharing, generate
          large-print A4 Sunday pulpit sheets client-side, and track read
          status.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <p className="text-xs font-bold tracking-wider text-[#475569] uppercase">
            Pending Review
          </p>
          <p className="mt-1 text-3xl font-bold text-[#9a7209]">
            {pendingCount}
          </p>
        </Card>
        <Card>
          <p className="text-xs font-bold tracking-wider text-[#475569] uppercase">
            Approved
          </p>
          <p className="mt-1 text-3xl font-bold text-[#0b1d3a]">
            {approvedCount}
          </p>
        </Card>
        <Card>
          <p className="text-xs font-bold tracking-wider text-[#475569] uppercase">
            Unread Sunday Pulpit
          </p>
          <p className="mt-1 text-3xl font-bold text-[#16325c]">
            {unreadPulpitCount}
          </p>
        </Card>
        <Card>
          <p className="text-xs font-bold tracking-wider text-[#475569] uppercase">
            Archived
          </p>
          <p className="mt-1 text-3xl font-bold text-[#475569]">
            {archivedCount}
          </p>
        </Card>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-[#8b1e2d]/30 bg-[#8b1e2d]/10 p-4 text-sm font-medium text-[#8b1e2d]"
        >
          Could not load testimonies: {error.message}
        </div>
      ) : (
        <TestimonyModerationQueue testimonies={rows} />
      )}
    </section>
  );
}
