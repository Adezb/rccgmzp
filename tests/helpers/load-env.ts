import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../../src/types/database";

export const E2E_PREFIX = "[E2E-TEST]";
export const E2E_SLUG_PREFIX = "e2e-test-";

let envLoaded = false;

/**
 * Synchronously populates `process.env` from `.env.local` if present,
 * without overwriting environment variables already set by the runner.
 */
export function loadLocalEnv(): void {
  if (envLoaded) return;
  envLoaded = true;

  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;

  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;

    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;

    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

export interface TestSupabaseClients {
  url: string;
  anonClient: SupabaseClient<Database>;
  adminClient: SupabaseClient<Database>;
}

/**
 * Creates cookie-free anon and service-role Supabase clients for live integration/E2E suites.
 */
export function createTestSupabaseClients(): TestSupabaseClients {
  loadLocalEnv();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ??
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !anonKey || !serviceRoleKey) {
    throw new Error(
      "Missing Supabase test credentials in environment / .env.local."
    );
  }

  const clientOptions = {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  };

  return {
    url,
    anonClient: createClient<Database>(url, anonKey, clientOptions),
    adminClient: createClient<Database>(url, serviceRoleKey, clientOptions),
  };
}

/**
 * Removes all tagged `[E2E-TEST]` and `e2e-test-` rows across public tables
 * to ensure zero automated test residue remains in `rccg-mzp`.
 */
export async function cleanupE2EData(
  adminClient: SupabaseClient<Database>
): Promise<void> {
  const tagPattern = `%${E2E_PREFIX}%`;
  const slugPattern = `${E2E_SLUG_PREFIX}%`;

  // Delete sermons before word_segments because sermons.segment_id uses ON DELETE RESTRICT
  const { error: sermonsError } = await adminClient
    .from("sermons")
    .delete()
    .or(`title.like.${tagPattern},slug.like.${slugPattern}`);
  if (sermonsError) {
    throw new Error(`cleanupE2EData failed for sermons: ${sermonsError.message}`);
  }

  // Remove private testimony-audio objects referenced by tagged E2E testimonies before deleting rows
  const { data: e2eAudioRows, error: e2eAudioReadError } = await adminClient
    .from("testimonies")
    .select("audio_storage_path")
    .or(`title.like.${tagPattern},author_name.like.${tagPattern},body.like.${tagPattern}`)
    .not("audio_storage_path", "is", null);
  if (e2eAudioReadError) {
    throw new Error(
      `cleanupE2EData failed reading testimony audio paths: ${e2eAudioReadError.message}`
    );
  }
  const audioPaths = (e2eAudioRows ?? [])
    .map((row) => row.audio_storage_path)
    .filter((p): p is string => Boolean(p));
  if (audioPaths.length > 0) {
    const { error: audioRemoveError } = await adminClient.storage
      .from("testimony-audio")
      .remove(audioPaths);
    if (audioRemoveError) {
      throw new Error(
        `cleanupE2EData failed removing testimony audio objects: ${audioRemoveError.message}`
      );
    }
  }

  const cleanupTargets = [
    [
      "word_segments",
      adminClient
        .from("word_segments")
        .delete()
        .eq("is_system", false)
        .or(`name.like.${tagPattern},slug.like.${slugPattern}`),
    ],
    [
      "testimonies",
      adminClient
        .from("testimonies")
        .delete()
        .or(`title.like.${tagPattern},author_name.like.${tagPattern},body.like.${tagPattern}`),
    ],
    [
      "prayer_requests",
      adminClient
        .from("prayer_requests")
        .delete()
        .or(`request_body.like.${tagPattern},requester_name.like.${tagPattern}`),
    ],
    [
      "contact_messages",
      adminClient
        .from("contact_messages")
        .delete()
        .or(`subject.like.${tagPattern},sender_name.like.${tagPattern},message_body.like.${tagPattern}`),
    ],
    [
      "events",
      adminClient
        .from("events")
        .delete()
        .or(`title.like.${tagPattern},slug.like.${slugPattern},theme.like.${tagPattern}`),
    ],
    [
      "gallery_items",
      adminClient.from("gallery_items").delete().like("title", tagPattern),
    ],
    [
      "hymns",
      adminClient.from("hymns").delete().like("title_en", tagPattern),
    ],
    [
      "push_notification_logs",
      adminClient
        .from("push_notification_logs")
        .delete()
        .like("title", tagPattern),
    ],
    [
      "first_timers",
      adminClient
        .from("first_timers")
        .delete()
        .or(`full_name.like.${tagPattern},follow_up_notes.like.${tagPattern}`),
    ],
  ] as const;

  const settled = await Promise.all(
    cleanupTargets.map(async ([table, query]) => ({
      table,
      result: await query,
    }))
  );
  const cleanupErrors = settled
    .filter(({ result }) => Boolean(result.error))
    .map(
      ({ table, result }) =>
        `${table}: ${result.error?.message ?? "unknown error"}`
    );
  if (cleanupErrors.length > 0) {
    throw new Error(`cleanupE2EData failed (${cleanupErrors.join("; ")})`);
  }
}
