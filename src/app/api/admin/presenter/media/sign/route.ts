import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { requireActiveAdminApi } from "@/lib/auth/admin";
import {
  PROJECTION_MEDIA_BUCKET,
  presenterMediaSignSchema,
} from "@/lib/validators/projection";

export const dynamic = "force-dynamic";

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "video/mp4": ".mp4",
  "video/webm": ".webm",
};

function sanitizeMediaFilename(filename: string, contentType: string): string {
  const baseOnly = filename.split(/[\\/]/).pop() ?? "media";
  const cleaned = baseOnly
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[.-]+/, "")
    .slice(0, 80);

  const expectedExt = MIME_TO_EXT[contentType.toLowerCase()] ?? "";
  if (!cleaned) {
    return `upload${expectedExt}`;
  }
  if (expectedExt && !cleaned.endsWith(expectedExt)) {
    const stem = cleaned.replace(/\.[^.]+$/, "") || "upload";
    return `${stem}${expectedExt}`;
  }
  return cleaned;
}

export async function POST(request: Request) {
  const authResult = await requireActiveAdminApi();
  if ("response" in authResult) {
    return authResult.response;
  }

  const { supabase } = authResult;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const parsed = presenterMediaSignSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ??
          "Invalid media upload request.",
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const prefix =
    parsed.data.kind === "announcement_video" ? "videos" : "slides";
  const safeName = sanitizeMediaFilename(
    parsed.data.filename,
    parsed.data.contentType
  );
  const uniquePrefix = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
  const storagePath = `${prefix}/${uniquePrefix}-${safeName}`;

  const { data: signedData, error: signError } = await supabase.storage
    .from(PROJECTION_MEDIA_BUCKET)
    .createSignedUploadUrl(storagePath);

  if (signError || !signedData) {
    return NextResponse.json(
      {
        error:
          signError?.message ||
          "Could not generate signed upload URL for projection media.",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }

  const { data: publicData } = supabase.storage
    .from(PROJECTION_MEDIA_BUCKET)
    .getPublicUrl(storagePath);

  return NextResponse.json(
    {
      signedUrl: signedData.signedUrl,
      token: signedData.token,
      storagePath,
      publicUrl: publicData.publicUrl,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
