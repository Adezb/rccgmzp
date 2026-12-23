-- RCCG Mount Zion Parish (rccgmzp.com)
-- Migration: 0008_push_notification_logs
-- Target Supabase Project: rccg-mzp (pealdguwxukufodoupbp)
-- Purpose: Immutable admin-only audit log for OneSignal web push broadcasts
--          and publish-triggered sermon/event alerts (Sprint 2B).

-- ---------------------------------------------------------------------------
-- 1. Push Notification Audit Log Table (public.push_notification_logs)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.push_notification_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  topic text NOT NULL
    CHECK (topic IN ('all', 'daily_devotional', 'sermons', 'events', 'announcements')),
  title text NOT NULL
    CHECK (char_length(btrim(title)) BETWEEN 1 AND 120),
  body text NOT NULL
    CHECK (char_length(btrim(body)) BETWEEN 1 AND 300),
  target_url text NOT NULL
    CHECK (char_length(btrim(target_url)) BETWEEN 1 AND 500),
  source_type text NOT NULL
    CHECK (source_type IN ('manual', 'sermon', 'event')),
  source_id uuid,
  onesignal_notification_id text,
  status text NOT NULL
    CHECK (status IN ('sent', 'failed')),
  error_message text,
  sent_by uuid REFERENCES public.admin_profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT push_notification_logs_source_consistency_check CHECK (
    (source_type = 'manual' AND source_id IS NULL)
    OR (source_type IN ('sermon', 'event') AND source_id IS NOT NULL)
  )
);

COMMENT ON TABLE public.push_notification_logs IS
  'Admin-only immutable audit log of OneSignal web push broadcasts and publish-triggered alerts.';

-- ---------------------------------------------------------------------------
-- 2. Indexes (History, Duplicate-Send Check, Foreign Key)
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_push_notification_logs_created_at
  ON public.push_notification_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_push_notification_logs_source
  ON public.push_notification_logs (source_type, source_id, created_at DESC)
  WHERE source_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_push_notification_logs_sent_by
  ON public.push_notification_logs (sent_by)
  WHERE sent_by IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 3. Mandatory Explicit REVOKE & Least-Privilege GRANT (ADR-0002)
-- ---------------------------------------------------------------------------
REVOKE ALL ON TABLE public.push_notification_logs FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT ON TABLE public.push_notification_logs TO authenticated;

-- ---------------------------------------------------------------------------
-- 4. Role-Scoped Row-Level Security (Admin-Only; Zero Anon Policies)
-- ---------------------------------------------------------------------------
ALTER TABLE public.push_notification_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS push_notification_logs_admin_select ON public.push_notification_logs;
CREATE POLICY push_notification_logs_admin_select
  ON public.push_notification_logs
  FOR SELECT
  TO authenticated
  USING ((SELECT public.is_active_admin()));

DROP POLICY IF EXISTS push_notification_logs_admin_insert ON public.push_notification_logs;
CREATE POLICY push_notification_logs_admin_insert
  ON public.push_notification_logs
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT public.is_active_admin()));
