import { Pencil, Plus, Sparkles } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { AdminPushStatusToast } from "@/components/admin/AdminPushStatusToast";
import { ConfirmDeleteButton } from "@/components/admin/ConfirmDeleteButton";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { requireActiveAdmin } from "@/lib/auth/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { formatLagosEventDateTime } from "@/lib/validators/event";
import { deleteEventAction, toggleEventPublishAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function AdminEventsPage() {
  await requireActiveAdmin();
  const supabase = await createSupabaseServerClient();

  const { data: events, error } = await supabase
    .from("events")
    .select("*")
    .order("start_at", { ascending: false });

  return (
    <section aria-labelledby="admin-events-heading" className="space-y-6">
      <Suspense fallback={null}>
        <AdminPushStatusToast />
      </Suspense>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1
            id="admin-events-heading"
            className="font-display text-3xl font-bold text-[#0b1d3a]"
          >
            Parish Events
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Schedule parish services, conventions, and special programmes (WAT
            time zone) with optional themes and flyers.
          </p>
        </div>

        <ButtonLink href="/admin/events/new">
          <Plus aria-hidden="true" className="size-4" />
          <span>New Event</span>
        </ButtonLink>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-[#8b1e2d]/30 bg-[#8b1e2d]/10 p-4 text-sm font-medium text-[#8b1e2d]"
        >
          Could not load events: {error.message}
        </div>
      ) : !events || events.length === 0 ? (
        <Card tinted className="space-y-3 py-10 text-center">
          <h2 className="font-display text-2xl font-bold text-[#0b1d3a]">
            No Events Scheduled Yet
          </h2>
          <p className="text-sm text-[#475569]">
            Create your first parish programme or special service announcement.
          </p>
          <div>
            <ButtonLink href="/admin/events/new">Create First Event</ButtonLink>
          </div>
        </Card>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#0b1d3a]/15 bg-white shadow-xs">
          <table className="w-full border-collapse text-start text-sm">
            <caption className="sr-only">Parish Events</caption>
            <thead>
              <tr className="border-b border-[#0b1d3a]/15 bg-[#faf9f6] text-xs font-bold tracking-wider text-[#475569] uppercase">
                <th scope="col" className="px-4 py-3 text-start">
                  Event &amp; Theme
                </th>
                <th scope="col" className="px-4 py-3 text-start">
                  Schedule (WAT)
                </th>
                <th scope="col" className="px-4 py-3 text-start">
                  Status
                </th>
                <th scope="col" className="px-4 py-3 text-end">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#0b1d3a]/10">
              {events.map((event) => (
                <tr key={event.id} className="hover:bg-[#faf9f6]/60">
                  <td className="px-4 py-3.5">
                    <p className="font-semibold text-[#0b1d3a]">
                      {event.title}
                    </p>
                    {event.theme ? (
                      <p className="text-xs font-medium text-[#9a7209]">
                        Theme: {event.theme}
                      </p>
                    ) : null}
                    <p className="text-xs text-[#475569]">{event.location}</p>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-xs text-[#475569]">
                    {formatLagosEventDateTime(event.start_at)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5">
                    <div className="flex flex-wrap gap-1.5">
                      <Badge tone={event.is_published ? "gold" : "neutral"}>
                        {event.is_published ? "Published" : "Draft"}
                      </Badge>
                      {event.is_featured ? (
                        <Badge tone="navy" icon={<Sparkles className="size-3" />}>
                          Featured
                        </Badge>
                      ) : null}
                    </div>
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <form action={toggleEventPublishAction}>
                        <input type="hidden" name="id" value={event.id} />
                        <input
                          type="hidden"
                          name="nextPublished"
                          value={String(!event.is_published)}
                        />
                        <button
                          type="submit"
                          className="inline-flex min-h-9 items-center rounded-lg border border-[#0b1d3a]/25 bg-white px-3 py-1.5 text-xs font-semibold text-[#0b1d3a] hover:bg-[#f2eee6]"
                        >
                          {event.is_published ? "Unpublish" : "Publish"}
                        </button>
                      </form>

                      <Link
                        href={`/admin/events/${event.id}/edit`}
                        className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[#0b1d3a]/25 bg-white px-3 py-1.5 text-xs font-semibold text-[#0b1d3a] hover:bg-[#f2eee6]"
                      >
                        <Pencil aria-hidden="true" className="size-3.5" />
                        <span>Edit</span>
                      </Link>

                      <ConfirmDeleteButton
                        itemTitle={event.title}
                        action={deleteEventAction}
                        hiddenFields={{ id: event.id }}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
