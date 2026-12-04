import "server-only";

import { redirect } from "next/navigation";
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
