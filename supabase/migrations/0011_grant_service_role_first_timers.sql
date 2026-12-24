-- 0011_grant_service_role_first_timers.sql
-- Explicitly grants service_role DML privileges on public.first_timers across fresh
-- migration chains without relying on environment-specific default privileges,
-- while preserving migration 0010's zero-privilege restriction on anon.

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.first_timers TO service_role;
