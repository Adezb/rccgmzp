# ADR-0002: Explicit PostgreSQL `REVOKE`/`GRANT`, Role-Scoped RLS & `get_public_testimonies` RPC

- **Status:** Accepted
- **Date:** 2026-11-24

## Context
1. Supabase projects created or configured after Oct 30, 2026 require explicit least-privilege `GRANT` / `REVOKE` statements alongside RLS to ensure predictable Data API exposure.
2. Postgres RLS filters rows, not columns. Granting `SELECT` to `anon` on base `public.testimonies` would allow PostgREST queries to read `author_name`, `author_email`, and `author_phone` of anonymous testifiers.
3. Exposing a `SECURITY DEFINER` view triggers `security_definer_view` warnings in `supabase/get_advisors`, whereas combining `anon` and `authenticated` into one RLS policy causes `anon` queries to evaluate `is_active_admin()` (whose `EXECUTE` is revoked from `anon`).

## Decision
1. Revoke all default privileges across `SCHEMA private` and all `public` tables (`REVOKE ALL ... FROM PUBLIC, anon, authenticated;`).
2. Grant `SELECT` to `anon` ONLY on `sermons`, `events`, and `gallery_items`.
3. Grant `INSERT` ONLY to `anon` (zero `anon` `SELECT`) on `testimonies`, `prayer_requests`, and `contact_messages`.
4. **No `.select()` after `anon` `.insert()`:** Any `anon` client insert into `testimonies`, `prayer_requests`, or `contact_messages` MUST use plain `.insert(payload)` without chaining `.select()`.
5. **Public Testimonies RPC:** Expose approved, online-consented testimonies strictly via `public.get_public_testimonies(p_limit int default 50, p_offset int default 0)` (`SECURITY DEFINER`, `SET search_path = ''`, `REVOKE ALL FROM PUBLIC`, `GRANT EXECUTE TO anon, authenticated`), returning only `id`, masked `display_name` (`'Anonymous Member'` when `is_anonymous = true`), `category`, `title`, `body`, and `created_at`.
6. **Role-Scoped RLS:** Define separate policies explicitly scoped `TO anon` and `TO authenticated` on every table (wrapping `(select auth.uid())` and enforcing `USING` + `WITH CHECK` on `UPDATE`).

## Consequences
- Zero `anon` column/PII leakage on `testimonies`, `prayer_requests`, `contact_messages`, and `admin_profiles`.
- Zero `security_definer_view` warnings and zero `anon` permission errors on admin helper functions.
