import { BellRing, ExternalLink } from "lucide-react";
import Link from "next/link";
import { NotificationComposer } from "@/components/admin/NotificationComposer";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { requireActiveAdmin } from "@/lib/auth/admin";
import { getOneSignalServerStatus } from "@/lib/push/onesignal";
import { getAudienceLabel } from "@/lib/push/topics";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { formatLagosEventDateTime } from "@/lib/validators/event";
import type { PushNotificationLogWithAdmin } from "@/types/database";

export const dynamic = "force-dynamic";

function formatSourceLabel(sourceType: string): string {
  if (sourceType === "sermon") return "Word / Sermon";
  if (sourceType === "event") return "Event";
  return "Manual";
}

export default async function AdminNotificationsPage() {
  await requireActiveAdmin();
  const status = getOneSignalServerStatus();
  const supabase = await createSupabaseServerClient();

  const { data: rawLogs, error } = await supabase
    .from("push_notification_logs")
    .select("*, admin_profiles(full_name)")
    .order("created_at", { ascending: false })
    .limit(50);

  const logs = (rawLogs ?? []) as PushNotificationLogWithAdmin[];

  return (
    <section aria-labelledby="admin-notifications-heading" className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1
            id="admin-notifications-heading"
            className="font-display text-3xl font-bold text-[#0b1d3a]"
          >
            Push Notifications
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Compose parish broadcasts via OneSignal and review delivery logs for
            manual blasts, devotionals, sermons, and events.
          </p>
        </div>
      </div>

      <NotificationComposer
        isConfigured={status.configured}
        hasAppId={status.hasAppId}
        hasRestApiKey={status.hasRestApiKey}
      />

      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-2xl font-bold text-[#0b1d3a]">
            Recent Send History
          </h2>
          <span className="text-xs font-medium text-[#64748b]">
            Latest {logs.length} dispatch{logs.length === 1 ? "" : "es"}
          </span>
        </div>

        {error ? (
          <div
            role="alert"
            className="rounded-xl border border-[#8b1e2d]/30 bg-[#8b1e2d]/10 p-4 text-sm font-medium text-[#8b1e2d]"
          >
            Could not load notification history: {error.message}
          </div>
        ) : logs.length === 0 ? (
          <Card tinted className="space-y-2 py-10 text-center">
            <div className="mx-auto inline-flex size-11 items-center justify-center rounded-full bg-[#0b1d3a]/10 text-[#0b1d3a]">
              <BellRing aria-hidden="true" className="size-5" />
            </div>
            <h3 className="font-display text-2xl font-bold text-[#0b1d3a]">
              No Notifications Sent Yet
            </h3>
            <p className="text-sm text-[#475569]">
              Manual broadcasts and opt-in sermon or event alerts will appear
              here with their WAT timestamp and status.
            </p>
          </Card>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-[#0b1d3a]/15 bg-white shadow-xs">
            <table className="w-full border-collapse text-start text-sm">
              <caption className="sr-only">
                Push Notification Delivery History
              </caption>
              <thead>
                <tr className="border-b border-[#0b1d3a]/15 bg-[#faf9f6] text-xs font-bold tracking-wider text-[#475569] uppercase">
                  <th scope="col" className="px-4 py-3 text-start">
                    Sent (WAT)
                  </th>
                  <th scope="col" className="px-4 py-3 text-start">
                    Audience
                  </th>
                  <th scope="col" className="px-4 py-3 text-start">
                    Title &amp; Message
                  </th>
                  <th scope="col" className="px-4 py-3 text-start">
                    Source
                  </th>
                  <th scope="col" className="px-4 py-3 text-start">
                    Status
                  </th>
                  <th scope="col" className="px-4 py-3 text-start">
                    Sender
                  </th>
                  <th scope="col" className="px-4 py-3 text-end">
                    Target
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0b1d3a]/10">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#faf9f6]/60">
                    <td className="whitespace-nowrap px-4 py-3.5 text-xs text-[#475569]">
                      {formatLagosEventDateTime(log.created_at)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <Badge tone="navy">{getAudienceLabel(log.topic)}</Badge>
                    </td>
                    <td className="max-w-xs px-4 py-3.5">
                      <p className="font-semibold text-[#0b1d3a]">
                        {log.title}
                      </p>
                      <p className="line-clamp-2 text-xs text-[#475569]">
                        {log.body}
                      </p>
                      {log.error_message ? (
                        <p className="mt-1 text-[11px] font-medium text-[#8b1e2d]">
                          {log.error_message}
                        </p>
                      ) : null}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <Badge tone="neutral">
                        {formatSourceLabel(log.source_type)}
                      </Badge>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <Badge
                        tone={log.status === "sent" ? "gold" : "crimson"}
                      >
                        {log.status === "sent" ? "Sent" : "Failed"}
                      </Badge>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-xs text-[#475569]">
                      {log.admin_profiles?.full_name ?? "Admin"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-end">
                      <Link
                        href={log.target_url}
                        target="_blank"
                        className="inline-flex min-h-8 items-center gap-1 rounded-md border border-[#0b1d3a]/20 bg-white px-2.5 py-1 text-xs font-semibold text-[#16325c] hover:bg-[#f2eee6]"
                      >
                        <span className="max-w-[140px] truncate">
                          {log.target_url}
                        </span>
                        <ExternalLink aria-hidden="true" className="size-3" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
