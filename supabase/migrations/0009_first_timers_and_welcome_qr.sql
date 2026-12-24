-- RCCG Mount Zion Parish (rccgmzp.com)
-- Migration: 0009_first_timers_and_welcome_qr
-- Target Supabase Project: rccg-mzp (pealdguwxukufodoupbp)
-- Purpose: Sensitive pastoral PII table for Digital & Paper First-Timer / New Convert
--          welcome cards (strict ADR-0002), plus OBS Live Presenter 'welcome' QR overlay.

-- ---------------------------------------------------------------------------
-- 1. First-Timers & New Converts Table (public.first_timers)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.first_timers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  visit_type text NOT NULL
    CHECK (visit_type IN ('first_timer', 'new_convert', 'both')),
  visit_date date NOT NULL DEFAULT (now() AT TIME ZONE 'Africa/Lagos')::date,
  title text
    CHECK (title IS NULL OR title IN ('Mr.', 'Mrs.', 'Miss', 'Dr.', 'Pastor', 'Other')),
  full_name text NOT NULL
    CHECK (char_length(btrim(full_name)) BETWEEN 2 AND 120),
  phone text NOT NULL
    CHECK (char_length(btrim(phone)) BETWEEN 7 AND 30),
  email text
    CHECK (email IS NULL OR char_length(btrim(email)) BETWEEN 3 AND 160),
  birth_day smallint
    CHECK (birth_day IS NULL OR birth_day BETWEEN 1 AND 31),
  birth_month smallint
    CHECK (birth_month IS NULL OR birth_month BETWEEN 1 AND 12),
  age_group text
    CHECK (age_group IS NULL OR age_group IN ('under_15', '15_20', '21_30', 'above_30')),
  marital_status text
    CHECK (marital_status IS NULL OR marital_status IN ('single', 'married', 'widowed', 'prefer_not_to_say')),
  occupation text
    CHECK (occupation IS NULL OR char_length(btrim(occupation)) <= 120),
  home_address text
    CHECK (home_address IS NULL OR char_length(btrim(home_address)) <= 300),
  nearest_bus_stop text
    CHECK (nearest_bus_stop IS NULL OR char_length(btrim(nearest_bus_stop)) <= 150),
  time_available_at_home text
    CHECK (time_available_at_home IS NULL OR char_length(btrim(time_available_at_home)) <= 120),
  needs_counseling boolean NOT NULL DEFAULT false,
  is_born_again boolean,
  born_again_when text
    CHECK (born_again_when IS NULL OR char_length(btrim(born_again_when)) <= 120),
  born_again_where text
    CHECK (born_again_where IS NULL OR char_length(btrim(born_again_where)) <= 160),
  entry_source text NOT NULL DEFAULT 'web_qr'
    CHECK (entry_source IN ('web_qr', 'paper_card')),
  follow_up_status text NOT NULL DEFAULT 'new'
    CHECK (follow_up_status IN ('new', 'contacted', 'integrated')),
  follow_up_notes text
    CHECK (follow_up_notes IS NULL OR char_length(btrim(follow_up_notes)) <= 2000),
  contacted_at timestamptz,
  handled_by uuid REFERENCES public.admin_profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT first_timers_birthday_valid_check CHECK (
    (birth_day IS NULL AND birth_month IS NULL)
    OR (
      birth_day IS NOT NULL
      AND birth_month IS NOT NULL
      AND (
        (birth_month IN (1, 3, 5, 7, 8, 10, 12) AND birth_day BETWEEN 1 AND 31)
        OR (birth_month IN (4, 6, 9, 11) AND birth_day BETWEEN 1 AND 30)
        OR (birth_month = 2 AND birth_day BETWEEN 1 AND 29)
      )
    )
  )
);

COMMENT ON TABLE public.first_timers IS
  'NDPR-protected First-Timer and New Convert welcome cards (web QR & transcribed paper cards). Anon holds INSERT-only privileges.';

-- ---------------------------------------------------------------------------
-- 2. Trigger (updated_at)
-- ---------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_first_timers_updated_at ON public.first_timers;
CREATE TRIGGER trg_first_timers_updated_at
  BEFORE UPDATE ON public.first_timers
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 3. Covering & Partial Indexes
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_first_timers_status_visit_created
  ON public.first_timers (follow_up_status, visit_date DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_first_timers_needs_counseling
  ON public.first_timers (needs_counseling, follow_up_status)
  WHERE needs_counseling = true;

CREATE INDEX IF NOT EXISTS idx_first_timers_birthday
  ON public.first_timers (birth_month, birth_day)
  WHERE birth_month IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_first_timers_handled_by
  ON public.first_timers (handled_by)
  WHERE handled_by IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 4. Mandatory Explicit REVOKE & Least-Privilege GRANT (ADR-0002)
-- ---------------------------------------------------------------------------
REVOKE ALL ON TABLE public.first_timers FROM PUBLIC, anon, authenticated;

GRANT INSERT ON TABLE public.first_timers TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.first_timers TO authenticated;

-- ---------------------------------------------------------------------------
-- 5. Role-Scoped Row-Level Security (Strict Anon Insert-Only; Admin CRUD)
-- ---------------------------------------------------------------------------
ALTER TABLE public.first_timers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS first_timers_anon_insert ON public.first_timers;
CREATE POLICY first_timers_anon_insert
  ON public.first_timers
  FOR INSERT
  TO anon
  WITH CHECK (
    entry_source = 'web_qr'
    AND follow_up_status = 'new'
    AND visit_date = (now() AT TIME ZONE 'Africa/Lagos')::date
    AND follow_up_notes IS NULL
    AND handled_by IS NULL
    AND contacted_at IS NULL
  );

DROP POLICY IF EXISTS first_timers_admin_select ON public.first_timers;
CREATE POLICY first_timers_admin_select
  ON public.first_timers
  FOR SELECT
  TO authenticated
  USING ((SELECT public.is_active_admin()));

DROP POLICY IF EXISTS first_timers_admin_insert ON public.first_timers;
CREATE POLICY first_timers_admin_insert
  ON public.first_timers
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT public.is_active_admin()));

DROP POLICY IF EXISTS first_timers_admin_update ON public.first_timers;
CREATE POLICY first_timers_admin_update
  ON public.first_timers
  FOR UPDATE
  TO authenticated
  USING ((SELECT public.is_active_admin()))
  WITH CHECK ((SELECT public.is_active_admin()));

DROP POLICY IF EXISTS first_timers_admin_delete ON public.first_timers;
CREATE POLICY first_timers_admin_delete
  ON public.first_timers
  FOR DELETE
  TO authenticated
  USING ((SELECT public.is_active_admin()));

-- ---------------------------------------------------------------------------
-- 6. Extend live_projection_state.qr_overlay CHECK for 'welcome'
-- ---------------------------------------------------------------------------
ALTER TABLE public.live_projection_state
  DROP CONSTRAINT IF EXISTS live_projection_state_qr_overlay_check;

ALTER TABLE public.live_projection_state
  ADD CONSTRAINT live_projection_state_qr_overlay_check
  CHECK (qr_overlay IN ('none', 'hymns', 'give', 'testimonies', 'welcome'));
