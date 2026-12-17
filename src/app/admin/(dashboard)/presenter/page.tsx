import { PresenterConsoleClient } from "@/components/admin/PresenterConsoleClient";
import { requireActiveAdmin } from "@/lib/auth/admin";
import {
  mapHymnRowToPublicRecord,
  mapProjectionRowToSnapshot,
} from "@/lib/hymns/queries";
import { getSiteUrl } from "@/lib/metadata";
import {
  getObsProjectionPath,
  getProjectionChannelSecret,
  getServerProjectionTopic,
} from "@/lib/projection/secret";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AdminPresenterPage() {
  await requireActiveAdmin();
  const supabase = await createSupabaseServerClient();

  const [stateRes, hymnsRes] = await Promise.all([
    supabase.from("live_projection_state").select("*").eq("id", 1).maybeSingle(),
    supabase.from("hymns").select("*").order("hymn_number", { ascending: true }),
  ]);

  const snapshot = mapProjectionRowToSnapshot(stateRes.data ?? null);
  const hymns = (hymnsRes.data ?? []).map(mapHymnRowToPublicRecord);

  const channelTopic = getServerProjectionTopic();
  const obsPath = getObsProjectionPath();
  const hasSecret = Boolean(getProjectionChannelSecret());
  const showProductionSecretReminder =
    process.env.NODE_ENV === "production" && !hasSecret;

  return (
    <section aria-labelledby="admin-presenter-heading" className="space-y-6">
      <div>
        <h1
          id="admin-presenter-heading"
          className="font-display text-3xl font-bold text-[#0b1d3a]"
        >
          Media Desk Live Presenter
        </h1>
        <p className="mt-1 text-sm text-[#475569]">
          Control OBS sanctuary projection screens, switch English &amp; Yorùbá
          slides in real time, and toggle corner QR overlays.
        </p>
      </div>

      <PresenterConsoleClient
        initialState={snapshot}
        hymns={hymns}
        channelTopic={channelTopic}
        obsPath={obsPath}
        showProductionSecretReminder={showProductionSecretReminder}
        siteUrl={getSiteUrl().origin}
      />
    </section>
  );
}
