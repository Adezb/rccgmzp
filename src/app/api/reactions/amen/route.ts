import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import {
  enforcePublicRateLimit,
  resolveReactionVoterSecret,
} from "@/lib/security/rate-limit";
import { hashVoterIdentity } from "@/lib/security/rate-limit-helpers";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  amenReactionSchema,
  isValidVisitorId,
  MZP_VISITOR_COOKIE_MAX_AGE,
  MZP_VISITOR_COOKIE_NAME,
  shouldUseSecureVisitorCookie,
} from "@/lib/validators/reaction";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const parsed = amenReactionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Invalid reaction request.",
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  // Sanctuary Wi-Fi friendly limit: 30 toggles / 60s per salted IP hash.
  const rateLimit = await enforcePublicRateLimit("amen_reaction", 30, 60);
  const rateLimitUnavailableInProd =
    process.env.NODE_ENV === "production" && Boolean(rateLimit.skipped);

  if (rateLimit.misconfigured || rateLimitUnavailableInProd) {
    return NextResponse.json(
      {
        error:
          "Reactions are temporarily unavailable right now. Please try again shortly.",
      },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  if (!rateLimit.allowed) {
    return NextResponse.json(
      {
        error:
          "You are tapping quickly — please pause a moment and try again.",
      },
      { status: 429, headers: NO_STORE_HEADERS }
    );
  }

  const voterSecret = resolveReactionVoterSecret();
  if (!voterSecret) {
    return NextResponse.json(
      {
        error:
          "Reactions are temporarily unavailable right now. Please try again shortly.",
      },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  let adminClient: ReturnType<typeof createSupabaseAdminClient>;
  try {
    adminClient = createSupabaseAdminClient();
  } catch {
    return NextResponse.json(
      {
        error:
          "Reactions are temporarily unavailable right now. Please try again shortly.",
      },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  const rawCookie = request.cookies.get(MZP_VISITOR_COOKIE_NAME)?.value;
  const hasValidCookie = isValidVisitorId(rawCookie);
  const visitorId = hasValidCookie
    ? rawCookie.trim().toLowerCase()
    : crypto.randomUUID().toLowerCase();
  const voterHash = hashVoterIdentity(visitorId, voterSecret);

  const { data, error } = await adminClient.rpc("toggle_amen_reaction", {
    p_target_type: parsed.data.targetType,
    p_target_id: parsed.data.targetId,
    p_voter_hash: voterHash,
  });

  if (error) {
    console.error("[reactions/amen] toggle_amen_reaction failed:", error.message);
    return NextResponse.json(
      { error: "Could not save your Amen right now. Please try again." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row || !row.found) {
    return NextResponse.json(
      { error: "This item is not available for reactions." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  if (parsed.data.targetType === "sermon") {
    revalidatePath("/sermons");
    revalidatePath("/sermons/[slug]", "page");
  } else {
    revalidatePath("/testimonies");
  }

  const response = NextResponse.json(
    {
      reacted: Boolean(row.reacted),
      amenCount: Number(row.amen_count ?? 0),
    },
    { status: 200, headers: NO_STORE_HEADERS }
  );

  if (!hasValidCookie) {
    const secureCookie = shouldUseSecureVisitorCookie({
      vercelEnv: process.env.VERCEL,
      nodeEnv: process.env.NODE_ENV,
      protocol: request.nextUrl.protocol,
      forwardedProto: request.headers.get("x-forwarded-proto"),
      host: request.headers.get("host"),
    });

    response.cookies.set(MZP_VISITOR_COOKIE_NAME, visitorId, {
      httpOnly: true,
      sameSite: "lax",
      secure: secureCookie,
      path: "/",
      maxAge: MZP_VISITOR_COOKIE_MAX_AGE,
    });
  }

  return response;
}
