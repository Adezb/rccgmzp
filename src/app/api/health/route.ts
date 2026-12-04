import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Lightweight readiness endpoint returning service status without exposing secrets.
 */
export async function GET() {
  return NextResponse.json(
    {
      status: "ok",
      timestamp: new Date().toISOString(),
      env: process.env.NODE_ENV ?? "development",
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
