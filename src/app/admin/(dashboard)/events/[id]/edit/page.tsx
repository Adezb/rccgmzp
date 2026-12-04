import Link from "next/link";
import { notFound } from "next/navigation";
import { EventForm } from "@/components/admin/EventForm";
import { updateEventAction } from "@/app/admin/(dashboard)/events/actions";
import { requireActiveAdmin } from "@/lib/auth/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

interface EditEventPageProps {
  params: Promise<{ id: string }>;
}

export default async function EditEventPage({ params }: EditEventPageProps) {
  await requireActiveAdmin();
  const { id } = await params;

  const supabase = await createSupabaseServerClient();
  const { data: eventItem } = await supabase
    .from("events")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!eventItem) {
    notFound();
  }

  const boundUpdate = updateEventAction.bind(null, eventItem.id);

  return (
    <section aria-labelledby="edit-event-heading" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1
            id="edit-event-heading"
            className="font-display text-3xl font-bold text-[#0b1d3a]"
          >
            Edit Event
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Update programme schedule, theme, or event flyer.
          </p>
        </div>

        <Link
          href="/admin/events"
          className="text-sm font-semibold text-[#16325c] underline underline-offset-4"
        >
          Back to Events
        </Link>
      </div>

      <EventForm
        action={boundUpdate}
        initialEvent={eventItem}
        submitLabel="Update Event"
      />
    </section>
  );
}
