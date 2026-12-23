import type { NextRequest } from "next/server";
import { updateSessionAndGuardAdmin } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  return updateSessionAndGuardAdmin(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sw\\.js|manifest\\.webmanifest|push/onesignal/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
