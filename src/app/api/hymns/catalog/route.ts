import { NextResponse } from "next/server";
import {
  getCachedHymnsVersion,
  getCachedPublishedHymns,
} from "@/lib/hymns/queries";

export const dynamic = "force-dynamic";

const MAX_SNAPSHOT_ATTEMPTS = 3;

export async function GET(request: Request) {
  const ifNoneMatch = request.headers.get("if-none-match");
  let versionInfo: Awaited<ReturnType<typeof getCachedHymnsVersion>> | null =
    null;
  let hymns: Awaited<ReturnType<typeof getCachedPublishedHymns>> | null = null;

  try {
    for (let attempt = 0; attempt < MAX_SNAPSHOT_ATTEMPTS; attempt += 1) {
      const versionBefore = await getCachedHymnsVersion();
      const beforeEtag = `W/"${versionBefore.version}"`;
      if (ifNoneMatch === beforeEtag) {
        return new NextResponse(null, {
          status: 304,
          headers: {
            "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
            ETag: beforeEtag,
          },
        });
      }

      const fetchedHymns = await getCachedPublishedHymns();
      const versionAfter = await getCachedHymnsVersion();

      if (
        versionBefore.version === versionAfter.version &&
        fetchedHymns.length === versionAfter.count
      ) {
        versionInfo = versionAfter;
        hymns = fetchedHymns;
        break;
      }
    }
  } catch {
    return NextResponse.json(
      { error: "Hymnal catalog is temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (!versionInfo || !hymns) {
    return NextResponse.json(
      { error: "Hymnal catalog is temporarily unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  const etag = `W/"${versionInfo.version}"`;
  const headers = {
    "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
    ETag: etag,
  };

  return NextResponse.json(
    {
      version: versionInfo.version,
      count: versionInfo.count,
      maxUpdatedAt: versionInfo.maxUpdatedAt,
      hymns,
    },
    { status: 200, headers }
  );
}
