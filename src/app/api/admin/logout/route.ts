import { NextResponse } from "next/server";
import { getSupabasePublicEnv } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Terminates the authenticated admin SSR session and instructs browsers to clear site session data.
 */
export async function POST() {
  if (getSupabasePublicEnv()) {
    try {
      const supabase = await createSupabaseServerClient();
      await supabase.auth.signOut();
    } catch {
      // Proceed with redirect and Clear-Site-Data even if upstream signOut fails.
    }
  }

  return new NextResponse(null, {
    status: 303,
    headers: {
      Location: "/admin/login",
      "Clear-Site-Data": '"cookies", "storage", "cache"',
      "Cache-Control": "no-store",
    },
  });
}
