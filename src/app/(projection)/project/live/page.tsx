import { LiveProjectionClient } from "@/components/projection/LiveProjectionClient";
import {
  mapHymnRowToPublicRecord,
  mapProjectionRowToSnapshot,
} from "@/lib/hymns/queries";
import { getSiteUrl } from "@/lib/metadata";
import {
  getServerProjectionTopic,
  verifyProjectionAccessKey,
} from "@/lib/projection/secret";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import type { HymnPublicRecord } from "@/types/database";

export const dynamic = "force-dynamic";

interface ProjectLivePageProps {
  searchParams: Promise<{ k?: string }>;
}

export default async function ProjectLivePage({
  searchParams,
}: ProjectLivePageProps) {
  const params = await searchParams;
  const authorized = verifyProjectionAccessKey(params.k);
  const siteUrl = getSiteUrl().origin;

  const fallbackSnapshot = mapProjectionRowToSnapshot(null);

  if (!authorized) {
    return (
      <LiveProjectionClient
        initialState={fallbackSnapshot}
        initialActiveHymn={null}
        initialQueueHymns={[]}
        accessDenied
        siteUrl={siteUrl}
      />
    );
  }

  const channelTopic = getServerProjectionTopic();

  const supabase = createSupabasePublicClient();
  if (!supabase) {
    return (
      <LiveProjectionClient
        initialState={fallbackSnapshot}
        initialActiveHymn={null}
        initialQueueHymns={[]}
        channelTopic={channelTopic}
        siteUrl={siteUrl}
      />
    );
  }

  const { data: stateRow } = await supabase
    .from("live_projection_state")
    .select("*")
    .eq("id", 1)
    .maybeSingle();

  const snapshot = mapProjectionRowToSnapshot(stateRow ?? null);

  const hymnNumbersToHydrate = new Set<number>(snapshot.queue);
  if (snapshot.active_hymn_number != null) {
    hymnNumbersToHydrate.add(snapshot.active_hymn_number);
  }

  let hydratedHymns: HymnPublicRecord[] = [];
  if (hymnNumbersToHydrate.size > 0) {
    const { data: hymnRows } = await supabase
      .from("hymns")
      .select("*")
      .in("hymn_number", Array.from(hymnNumbersToHydrate));
    hydratedHymns = (hymnRows ?? []).map(mapHymnRowToPublicRecord);
  }

  const activeHymn =
    snapshot.active_hymn_number != null
      ? hydratedHymns.find(
          (h) => h.hymn_number === snapshot.active_hymn_number
        ) ?? null
      : null;

  return (
    <LiveProjectionClient
      initialState={snapshot}
      initialActiveHymn={activeHymn}
      initialQueueHymns={hydratedHymns}
      channelTopic={channelTopic}
      siteUrl={siteUrl}
    />
  );
}
