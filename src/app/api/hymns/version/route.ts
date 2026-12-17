import { NextResponse } from "next/server";
import { getCachedHymnsVersion } from "@/lib/hymns/queries";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  let info: Awaited<ReturnType<typeof getCachedHymnsVersion>>;
  try {
    info = await getCachedHymnsVersion();
  } catch {
    return NextResponse.json(
      { error: "Hymnal catalog version is temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
  const etag = `W/"${info.version}"`;
  const ifNoneMatch = request.headers.get("if-none-match");

  const headers = {
    "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120",
    ETag: etag,
  };

  if (ifNoneMatch === etag) {
    return new NextResponse(null, { status: 304, headers });
  }

  return NextResponse.json(info, { status: 200, headers });
}
