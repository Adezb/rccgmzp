import type { Metadata } from "next";
import {
  HymnsCatalogClient,
  type ActiveSanctuaryHymn,
} from "@/components/hymns/HymnsCatalogClient";
import { getCachedPublishedHymns } from "@/lib/hymns/queries";
import { buildPageMetadata } from "@/lib/metadata";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import type { ProjectionLanguage } from "@/types/database";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildPageMetadata({
  title: "Bilingual RCCG Hymnal (English & Yoruba)",
  description:
    "Browse, search offline, and sing along with RCCG Mount Zion Parish English and Yoruba hymns during Sunday worship and fellowship.",
  path: "/hymns",
});

async function getInitialActiveSanctuaryHymn(): Promise<ActiveSanctuaryHymn | null> {
  const supabase = createSupabasePublicClient();
  if (!supabase) return null;

  const { data: stateRow } = await supabase
    .from("live_projection_state")
    .select("mode, slide_type, active_hymn_number, language")
    .eq("id", 1)
    .maybeSingle();

  const isHymnSlide =
    stateRow?.slide_type === "title" ||
    stateRow?.slide_type === "stanza" ||
    stateRow?.slide_type === "chorus";

  if (
    !stateRow ||
    (stateRow.mode !== "fullscreen" && stateRow.mode !== "lower_third") ||
    !isHymnSlide ||
    stateRow.active_hymn_number == null
  ) {
    return null;
  }

  const { data: hymnRow } = await supabase
    .from("hymns")
    .select("hymn_number, title_en, title_yo")
    .eq("hymn_number", stateRow.active_hymn_number)
    .eq("is_published", true)
    .maybeSingle();

  if (!hymnRow) return null;

  return {
    hymn_number: hymnRow.hymn_number,
    title_en: hymnRow.title_en,
    title_yo: hymnRow.title_yo,
    language: (stateRow.language as ProjectionLanguage) || "en",
  };
}

export default async function HymnsPage() {
  let initialUnavailable = false;
  const [hymns, activeBanner] = await Promise.all([
    getCachedPublishedHymns().catch(() => {
      initialUnavailable = true;
      return [];
    }),
    getInitialActiveSanctuaryHymn(),
  ]);

  return (
    <HymnsCatalogClient
      initialHymns={hymns}
      initialActiveBanner={activeBanner}
      initialUnavailable={initialUnavailable}
    />
  );
}
