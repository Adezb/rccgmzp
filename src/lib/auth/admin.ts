import "server-only";

import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { getSupabasePublicEnv } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { AdminProfile } from "@/types/database";

/**
 * Normalizes post-login redirect paths to prevent open redirects outside /admin.
 */
export function sanitizeAdminNextPath(raw: string | undefined): string {
  if (!raw) return "/admin";
  const trimmed = raw.trim();
  if (
    !trimmed.startsWith("/admin") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/admin/login")
  ) {
    return "/admin";
  }
  return trimmed;
}

/**
 * Validates the current Supabase user and returns their active admin profile, or null.
 */
export async function getActiveAdmin(): Promise<AdminProfile | null> {
  if (!getSupabasePublicEnv()) {
    return null;
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return null;
  }

  const { data: profile, error: profileError } = await supabase
    .from("admin_profiles")
    .select("*")
    .eq("id", user.id)
    .eq("is_active", true)
    .maybeSingle();

  if (profileError || !profile) {
    return null;
  }

  return profile;
}

/**
 * Requires an active admin session on server pages and actions, redirecting to /admin/login otherwise.
 */
export async function requireActiveAdmin(): Promise<AdminProfile> {
  const admin = await getActiveAdmin();
  if (!admin) {
    redirect("/admin/login");
  }
  return admin;
}

export type AdminApiAuthResult =
  | {
      admin: AdminProfile;
      supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>;
    }
  | {
      response: NextResponse;
    };

/**
 * Enforces active admin authentication for /api/admin/* route handlers, returning JSON 401/403/503.
 */
export async function requireActiveAdminApi(): Promise<AdminApiAuthResult> {
  if (!getSupabasePublicEnv()) {
    return {
      response: NextResponse.json(
        { error: "Supabase environment variables are not configured." },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      ),
    };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return {
      response: NextResponse.json(
        { error: "Authentication required." },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      ),
    };
  }

  const { data: profile, error: profileError } = await supabase
    .from("admin_profiles")
    .select("*")
    .eq("id", user.id)
    .eq("is_active", true)
    .maybeSingle();

  if (profileError || !profile) {
    return {
      response: NextResponse.json(
        { error: "Active admin access required." },
        { status: 403, headers: { "Cache-Control": "no-store" } }
      ),
    };
  }

  return { admin: profile, supabase };
}
