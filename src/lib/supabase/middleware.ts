import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabasePublicEnv } from "@/lib/supabase/env";
import type { Database } from "@/types/database";

/**
 * Builds an absolute same-origin redirect URL for Edge Middleware while preserving
 * loopback hosts (e.g. 127.0.0.1 vs localhost) so strict CSP 'self' checks stay intact.
 */
function buildMiddlewareRedirectUrl(
  request: NextRequest,
  targetPathname: string,
  query?: Record<string, string>
): URL {
  const url = request.nextUrl.clone();
  const requestHost = request.headers.get("host")?.trim().toLowerCase();
  const expectedPort = url.port ? `:${url.port}` : "";

  if (
    (url.hostname === "localhost" || url.hostname === "127.0.0.1") &&
    requestHost &&
    (requestHost === `127.0.0.1${expectedPort}` ||
      requestHost === `localhost${expectedPort}` ||
      requestHost === `[::1]${expectedPort}`)
  ) {
    url.host = requestHost;
  }

  url.pathname = targetPathname;
  url.search = "";
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      url.searchParams.set(key, value);
    }
  }
  return url;
}

/**
 * Refreshes the Supabase SSR session and enforces active-admin authentication on /admin/* routes.
 */
export async function updateSessionAndGuardAdmin(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");
  const isLoginRoute = pathname === "/admin/login";

  const env = getSupabasePublicEnv();
  if (!env) {
    if (isAdminRoute && !isLoginRoute) {
      return NextResponse.redirect(
        buildMiddlewareRedirectUrl(request, "/admin/login", { error: "config" })
      );
    }
    return NextResponse.next({ request });
  }

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient<Database>(env.url, env.anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          supabaseResponse.cookies.set(name, value, options);
        });
        if (headers) {
          Object.entries(headers).forEach(([key, value]) => {
            supabaseResponse.headers.set(key, value);
          });
        }
      },
    },
  });

  const redirectWithCookies = (targetPathname: string, query?: Record<string, string>) => {
    const redirectResponse = NextResponse.redirect(
      buildMiddlewareRedirectUrl(request, targetPathname, query)
    );
    supabaseResponse.cookies.getAll().forEach((cookie) => {
      redirectResponse.cookies.set(cookie);
    });
    return redirectResponse;
  };

  // Always verify session authenticity via getUser() rather than trusting cookie claims alone.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!isAdminRoute) {
    return supabaseResponse;
  }

  if (!user) {
    if (isLoginRoute) {
      return supabaseResponse;
    }
    return redirectWithCookies(
      "/admin/login",
      pathname !== "/admin" ? { next: pathname } : undefined
    );
  }

  const { data: adminProfile } = await supabase
    .from("admin_profiles")
    .select("id, role, is_active")
    .eq("id", user.id)
    .eq("is_active", true)
    .maybeSingle();

  if (!adminProfile) {
    if (isLoginRoute) {
      return supabaseResponse;
    }
    return redirectWithCookies("/admin/login", { error: "unauthorized" });
  }

  if (isLoginRoute) {
    return redirectWithCookies("/admin");
  }

  return supabaseResponse;
}
