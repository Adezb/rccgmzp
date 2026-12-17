import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { requireActiveAdminApi } from "@/lib/auth/admin";
import { mapProjectionRowToSnapshot } from "@/lib/hymns/queries";
import { projectionStatePatchSchema } from "@/lib/validators/projection";
import type { Json } from "@/types/database";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request) {
  const authResult = await requireActiveAdminApi();
  if ("response" in authResult) {
    return authResult.response;
  }

  const { admin, supabase } = authResult;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const parsed = projectionStatePatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid projection state payload.",
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  const { data: currentRow, error: currentError } = await supabase
    .from("live_projection_state")
    .select("*")
    .eq("id", 1)
    .maybeSingle();

  if (currentError) {
    return NextResponse.json(
      { error: currentError.message || "Could not read projection state." },
      { status: 500 }
    );
  }

  if (!currentRow) {
    return NextResponse.json(
      { error: "Live projection state row not found." },
      { status: 500 }
    );
  }

  const currentRevision = Number(currentRow.revision ?? 0);
  if (parsed.data.revision <= currentRevision) {
    return NextResponse.json(
      {
        stale: true,
        state: mapProjectionRowToSnapshot(currentRow),
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  const { data: updatedRow, error: updateError } = await supabase
    .from("live_projection_state")
    .update({
      mode: parsed.data.mode,
      active_hymn_number: parsed.data.active_hymn_number,
      language: parsed.data.language,
      slide_type: parsed.data.slide_type,
      stanza_index: parsed.data.stanza_index,
      custom_notice: parsed.data.custom_notice as unknown as Json | null,
      qr_overlay: parsed.data.qr_overlay,
      font_scale: parsed.data.font_scale,
      queue: parsed.data.queue as unknown as Json,
      revision: parsed.data.revision,
      updated_by: admin.id,
    })
    .eq("id", 1)
    .eq("revision", currentRevision)
    .select("*")
    .maybeSingle();

  if (updateError) {
    return NextResponse.json(
      { error: updateError.message || "Could not update projection state." },
      { status: 500 }
    );
  }

  if (!updatedRow) {
    const { data: latestRow, error: latestError } = await supabase
      .from("live_projection_state")
      .select("*")
      .eq("id", 1)
      .maybeSingle();

    if (latestError) {
      return NextResponse.json(
        {
          error:
            latestError.message ||
            "Could not reconcile projection state after conflict.",
        },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        stale: true,
        state: mapProjectionRowToSnapshot(latestRow ?? null),
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  revalidatePath("/api/projection/active");
  revalidatePath("/hymns");

  return NextResponse.json(
    {
      stale: false,
      state: mapProjectionRowToSnapshot(updatedRow),
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
