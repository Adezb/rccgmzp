import "server-only";

import { createClient } from "@supabase/supabase-js";
import {
  getSupabaseServiceRoleKey,
  requireSupabasePublicEnv,
} from "@/lib/supabase/env";
import type { Database } from "@/types/database";

/**
 * Creates a privileged server-only Supabase client (for internal RPCs such as check_rate_limit).
 */
export function createSupabaseAdminClient() {
  const { url } = requireSupabasePublicEnv();
  const serviceRoleKey = getSupabaseServiceRoleKey();

  return createClient<Database>(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
