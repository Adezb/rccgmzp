import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { enforcePublicRateLimit } from "@/lib/security/rate-limit";
import { isHoneypotTriggered } from "@/lib/security/rate-limit-helpers";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  audioTestimonySignSchema,
  TESTIMONY_AUDIO_BUCKET,
  TESTIMONY_AUDIO_MAX_BYTES,
} from "@/lib/validators/testimony-audio";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (
    body &&
    typeof body === "object" &&
    "website_hp" in body &&
    isHoneypotTriggered(
      (body as { website_hp?: string | null }).website_hp ?? null
    )
  ) {
    return NextResponse.json(
      { error: "Unable to process audio upload request." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const parsed = audioTestimonySignSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "Invalid audio upload request.",
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  // Sanctuary Wi-Fi friendly limit (10 signed uploads / 15 min per salted network hash)
  const rateLimit = await enforcePublicRateLimit(
    "testimony_audio_sign",
    10,
    900
  );
  const rateLimitUnavailableInProd =
    process.env.NODE_ENV === "production" && Boolean(rateLimit.skipped);

  if (rateLimit.misconfigured || rateLimitUnavailableInProd) {
    return NextResponse.json(
      {
        error:
          "Voice testimony uploads are temporarily unavailable right now. Please write your testimony or try again shortly.",
      },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  if (!rateLimit.allowed) {
    return NextResponse.json(
      {
        error:
          "Too many audio upload attempts were received from this network recently. Please wait a few minutes before trying again.",
      },
      { status: 429, headers: NO_STORE_HEADERS }
    );
  }

  let adminClient: ReturnType<typeof createSupabaseAdminClient>;
  try {
    adminClient = createSupabaseAdminClient();
  } catch {
    return NextResponse.json(
      {
        error:
          "Voice testimony uploads are temporarily unavailable until parish storage is configured.",
      },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  // Never trust client filenames; always mint a server-owned UUID path.
  const storagePath = `audio/${crypto.randomUUID().toLowerCase()}${parsed.data.extension}`;

  const { data: signedData, error: signError } = await adminClient.storage
    .from(TESTIMONY_AUDIO_BUCKET)
    .createSignedUploadUrl(storagePath, { upsert: false });

  if (signError || !signedData) {
    console.error(
      "[testimony-audio] createSignedUploadUrl failed:",
      signError?.message ?? "No data returned"
    );
    return NextResponse.json(
      {
        error:
          "Could not prepare secure audio upload. Please try again in a moment.",
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    {
      signedUrl: signedData.signedUrl,
      token: signedData.token,
      storagePath,
      normalizedMimeType: parsed.data.normalizedMimeType,
      maxBytes: TESTIMONY_AUDIO_MAX_BYTES,
    },
    { status: 200, headers: NO_STORE_HEADERS }
  );
}
