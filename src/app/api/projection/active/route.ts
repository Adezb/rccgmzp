import { NextResponse } from "next/server";
import { createSupabasePublicClient } from "@/lib/supabase/public";

export async function GET() {
  const headers = {
    "Cache-Control": "public, s-maxage=10, stale-while-revalidate=20",
  };

  const supabase = createSupabasePublicClient();
  if (!supabase) {
    return NextResponse.json({ active: null }, { status: 200, headers });
  }

  const { data: stateRow, error: stateError } = await supabase
    .from("live_projection_state")
    .select("mode, slide_type, active_hymn_number, language, updated_at")
    .eq("id", 1)
    .maybeSingle();

  const isHymnSlide =
    stateRow?.slide_type === "title" ||
    stateRow?.slide_type === "stanza" ||
    stateRow?.slide_type === "chorus";

  if (
    stateError ||
    !stateRow ||
    (stateRow.mode !== "fullscreen" && stateRow.mode !== "lower_third") ||
    !isHymnSlide ||
    stateRow.active_hymn_number == null
  ) {
    return NextResponse.json({ active: null }, { status: 200, headers });
  }

  const { data: hymnRow } = await supabase
    .from("hymns")
    .select("hymn_number, title_en, title_yo, is_published")
    .eq("hymn_number", stateRow.active_hymn_number)
    .eq("is_published", true)
    .maybeSingle();

  if (!hymnRow) {
    return NextResponse.json({ active: null }, { status: 200, headers });
  }

  return NextResponse.json(
    {
      active: {
        hymn_number: hymnRow.hymn_number,
        title_en: hymnRow.title_en,
        title_yo: hymnRow.title_yo,
        language: stateRow.language,
        mode: stateRow.mode,
        updated_at: stateRow.updated_at,
      },
    },
    { status: 200, headers }
  );
}
