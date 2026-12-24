-- 0010_harden_first_timers_anon_insert.sql
-- Hardens public.first_timers against unthrottled direct PostgREST anon inserts.
-- Public /welcome submissions route exclusively through submitFirstTimerAction,
-- which enforces honeypot validation, Zod validation, and PostgreSQL RPC
-- sliding-window rate limiting (12 submissions per 900s per network hash)
-- before writing via service_role.

REVOKE ALL ON TABLE public.first_timers FROM PUBLIC, anon;

DROP POLICY IF EXISTS first_timers_anon_insert ON public.first_timers;
