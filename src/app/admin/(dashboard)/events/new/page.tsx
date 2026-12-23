import Link from "next/link";
import { EventForm } from "@/components/admin/EventForm";
import { requireActiveAdmin } from "@/lib/auth/admin";
import { getOneSignalServerStatus } from "@/lib/push/onesignal";
import { createEventAction } from "@/app/admin/(dashboard)/events/actions";

export const dynamic = "force-dynamic";

export default async function NewEventPage() {
  await requireActiveAdmin();
  const isPushConfigured = getOneSignalServerStatus().configured;

  return (
    <section aria-labelledby="new-event-heading" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1
            id="new-event-heading"
            className="font-display text-3xl font-bold text-[#0b1d3a]"
          >
            New Parish Event
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Schedule an upcoming church programme with optional theme and
            compressed flyer image.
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
        action={createEventAction}
        isPushConfigured={isPushConfigured}
        submitLabel="Save Event"
      />
    </section>
  );
}
