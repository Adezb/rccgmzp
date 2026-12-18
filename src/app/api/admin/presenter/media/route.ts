import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { requireActiveAdminApi } from "@/lib/auth/admin";
import { mapProjectionRowToSnapshot } from "@/lib/projection/normalize";
import {
  PROJECTION_MEDIA_BUCKET,
  VIDEO_STORAGE_PATH_REGEX,
  presenterMediaDeleteSchema,
} from "@/lib/validators/projection";

export const dynamic = "force-dynamic";

export async function DELETE(request: Request) {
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
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const parsed = presenterMediaDeleteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Invalid media delete request.",
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (parsed.data.action === "delete_slide_image") {
    const { error: removeError } = await supabase.storage
      .from(PROJECTION_MEDIA_BUCKET)
      .remove([parsed.data.storagePath]);

    if (removeError) {
      return NextResponse.json(
        { error: removeError.message || "Could not delete slide image." },
        { status: 500, headers: { "Cache-Control": "no-store" } }
      );
    }

    return NextResponse.json(
      {
        deleted: true,
        storagePath: parsed.data.storagePath,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  // delete_video or end_service_reset: purge ALL objects under videos/ prefix
  const { data: currentRow, error: readError } = await supabase
    .from("live_projection_state")
    .select("*")
    .eq("id", 1)
    .maybeSingle();

  if (readError || !currentRow) {
    return NextResponse.json(
      { error: readError?.message || "Could not read live projection state." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }

  const currentSnapshot = mapProjectionRowToSnapshot(currentRow);
  const pathsToDelete = new Set<string>();
  let freedBytes = 0;

  const { data: listedVideos } = await supabase.storage
    .from(PROJECTION_MEDIA_BUCKET)
    .list("videos", { limit: 100 });

  for (const item of listedVideos ?? []) {
    if (!item.name || item.name === ".emptyFolderPlaceholder") continue;
    const candidatePath = `videos/${item.name}`;
    if (!VIDEO_STORAGE_PATH_REGEX.test(candidatePath)) continue;
    pathsToDelete.add(candidatePath);
    const metaSize =
      item.metadata &&
      typeof item.metadata === "object" &&
      "size" in item.metadata &&
      typeof item.metadata.size === "number"
        ? item.metadata.size
        : 0;
    freedBytes += metaSize;
  }

  if (
    currentSnapshot.video_announcement?.storage_path &&
    VIDEO_STORAGE_PATH_REGEX.test(
      currentSnapshot.video_announcement.storage_path
    )
  ) {
    if (!pathsToDelete.has(currentSnapshot.video_announcement.storage_path)) {
      pathsToDelete.add(currentSnapshot.video_announcement.storage_path);
      freedBytes += currentSnapshot.video_announcement.size_bytes;
    } else if (freedBytes === 0) {
      freedBytes = currentSnapshot.video_announcement.size_bytes;
    }
  }

  if (pathsToDelete.size > 0) {
    const { error: storageDeleteError } = await supabase.storage
      .from(PROJECTION_MEDIA_BUCKET)
      .remove(Array.from(pathsToDelete));

    if (storageDeleteError) {
      return NextResponse.json(
        {
          error:
            storageDeleteError.message ||
            "Could not delete announcement video from storage.",
        },
        { status: 500, headers: { "Cache-Control": "no-store" } }
      );
    }
  }

  const nextRevision = Number(currentRow.revision ?? 0) + 1;
  const updatePayload =
    parsed.data.action === "end_service_reset"
      ? {
          mode: "logo",
          active_hymn_number: null,
          slide_type: "title",
          stanza_index: 0,
          active_custom_slide_id: null,
          qr_overlay: "none",
          video_announcement: null,
          revision: nextRevision,
          updated_by: admin.id,
        }
      : {
          ...(currentRow.slide_type === "video"
            ? { mode: "logo", slide_type: "title" }
            : {}),
          video_announcement: null,
          revision: nextRevision,
          updated_by: admin.id,
        };

  const { data: updatedRow, error: updateError } = await supabase
    .from("live_projection_state")
    .update(updatePayload)
    .eq("id", 1)
    .select("*")
    .maybeSingle();

  if (updateError || !updatedRow) {
    return NextResponse.json(
      {
        error:
          updateError?.message ||
          "Video deleted from storage, but projection state update failed.",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }

  revalidatePath("/admin");
  revalidatePath("/hymns");
  revalidatePath("/api/projection/active");

  return NextResponse.json(
    {
      state: mapProjectionRowToSnapshot(updatedRow),
      deletedCount: pathsToDelete.size,
      freedBytes,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
