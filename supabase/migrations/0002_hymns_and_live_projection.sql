-- RCCG Mount Zion Parish (rccgmzp.com)
-- Migration: 0002_hymns_and_live_projection
-- Target Supabase Project: rccg-mzp (pealdguwxukufodoupbp)

-- ---------------------------------------------------------------------------
-- 1. Bilingual RCCG Hymnal Table (public.hymns)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hymns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  hymn_number integer NOT NULL UNIQUE CHECK (hymn_number > 0 AND hymn_number <= 9999),
  category text,
  author text,
  tune text,
  title_en text NOT NULL,
  stanzas_en jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(stanzas_en) = 'array'),
  chorus_en jsonb
    CHECK (chorus_en IS NULL OR jsonb_typeof(chorus_en) = 'array'),
  title_yo text,
  stanzas_yo jsonb
    CHECK (stanzas_yo IS NULL OR jsonb_typeof(stanzas_yo) = 'array'),
  chorus_yo jsonb
    CHECK (chorus_yo IS NULL OR jsonb_typeof(chorus_yo) = 'array'),
  is_published boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.admin_profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.hymns IS
  'Bilingual (English + optional Yoruba) RCCG hymnal catalog; single row per hymn_number.';

-- Partial index for ordered public catalog queries
CREATE INDEX IF NOT EXISTS idx_hymns_published_number
  ON public.hymns (hymn_number ASC)
  WHERE is_published = true;

-- Index covering /api/hymns/version (MAX(updated_at) + COUNT) and catalog freshness
CREATE INDEX IF NOT EXISTS idx_hymns_published_updated
  ON public.hymns (is_published, updated_at DESC);

-- FK index (Postgres best practice)
CREATE INDEX IF NOT EXISTS idx_hymns_created_by
  ON public.hymns (created_by);

DROP TRIGGER IF EXISTS trg_hymns_updated_at ON public.hymns;
CREATE TRIGGER trg_hymns_updated_at
  BEFORE UPDATE ON public.hymns
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 2. Singleton OBS Live Projection State Table (public.live_projection_state)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.live_projection_state (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  mode text NOT NULL DEFAULT 'logo'
    CHECK (mode IN ('fullscreen', 'lower_third', 'logo', 'blank')),
  active_hymn_number integer
    REFERENCES public.hymns(hymn_number)
    ON UPDATE CASCADE
    ON DELETE SET NULL,
  language text NOT NULL DEFAULT 'en'
    CHECK (language IN ('en', 'yo')),
  slide_type text NOT NULL DEFAULT 'title'
    CHECK (slide_type IN ('title', 'stanza', 'chorus', 'notice')),
  stanza_index integer NOT NULL DEFAULT 0
    CHECK (stanza_index >= 0 AND stanza_index <= 99),
  custom_notice jsonb
    CHECK (custom_notice IS NULL OR jsonb_typeof(custom_notice) = 'object'),
  qr_overlay text NOT NULL DEFAULT 'none'
    CHECK (qr_overlay IN ('none', 'hymns', 'give', 'testimonies')),
  font_scale text NOT NULL DEFAULT 'normal'
    CHECK (font_scale IN ('normal', 'large', 'xlarge')),
  queue jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(queue) = 'array'),
  revision bigint NOT NULL DEFAULT 0
    CHECK (revision >= 0),
  updated_by uuid REFERENCES public.admin_profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.live_projection_state IS
  'Singleton row (id = 1) storing authoritative OBS projection state, monotonic revision, and Sunday hymn queue.';

CREATE INDEX IF NOT EXISTS idx_live_projection_state_active_hymn
  ON public.live_projection_state (active_hymn_number);

CREATE INDEX IF NOT EXISTS idx_live_projection_state_updated_by
  ON public.live_projection_state (updated_by);

DROP TRIGGER IF EXISTS trg_live_projection_state_updated_at ON public.live_projection_state;
CREATE TRIGGER trg_live_projection_state_updated_at
  BEFORE UPDATE ON public.live_projection_state
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Seed singleton row idempotently
INSERT INTO public.live_projection_state (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 3. Mandatory Explicit REVOKE & Least-Privilege GRANT (ADR-0002)
-- ---------------------------------------------------------------------------
REVOKE ALL ON TABLE
  public.hymns,
  public.live_projection_state
FROM PUBLIC, anon, authenticated;

GRANT SELECT ON TABLE
  public.hymns,
  public.live_projection_state
TO anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.hymns
TO authenticated;

-- Singleton row is pre-seeded; admins only need SELECT and UPDATE
GRANT SELECT, UPDATE ON TABLE
  public.live_projection_state
TO authenticated;

-- ---------------------------------------------------------------------------
-- 4. Role-Scoped Row-Level Security (RLS)
-- ---------------------------------------------------------------------------
ALTER TABLE public.hymns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.live_projection_state ENABLE ROW LEVEL SECURITY;

-- public.hymns
DROP POLICY IF EXISTS hymns_anon_select ON public.hymns;
CREATE POLICY hymns_anon_select
  ON public.hymns
  FOR SELECT
  TO anon
  USING (is_published = true);

DROP POLICY IF EXISTS hymns_admin_select ON public.hymns;
CREATE POLICY hymns_admin_select
  ON public.hymns
  FOR SELECT
  TO authenticated
  USING ((SELECT public.is_active_admin()));

DROP POLICY IF EXISTS hymns_admin_insert ON public.hymns;
CREATE POLICY hymns_admin_insert
  ON public.hymns
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT public.is_active_admin()));

DROP POLICY IF EXISTS hymns_admin_update ON public.hymns;
CREATE POLICY hymns_admin_update
  ON public.hymns
  FOR UPDATE
  TO authenticated
  USING ((SELECT public.is_active_admin()))
  WITH CHECK ((SELECT public.is_active_admin()));

DROP POLICY IF EXISTS hymns_admin_delete ON public.hymns;
CREATE POLICY hymns_admin_delete
  ON public.hymns
  FOR DELETE
  TO authenticated
  USING ((SELECT public.is_active_admin()));

-- public.live_projection_state
DROP POLICY IF EXISTS live_projection_state_anon_select ON public.live_projection_state;
CREATE POLICY live_projection_state_anon_select
  ON public.live_projection_state
  FOR SELECT
  TO anon
  USING (id = 1);

DROP POLICY IF EXISTS live_projection_state_admin_select ON public.live_projection_state;
CREATE POLICY live_projection_state_admin_select
  ON public.live_projection_state
  FOR SELECT
  TO authenticated
  USING ((SELECT public.is_active_admin()));

DROP POLICY IF EXISTS live_projection_state_admin_update ON public.live_projection_state;
CREATE POLICY live_projection_state_admin_update
  ON public.live_projection_state
  FOR UPDATE
  TO authenticated
  USING (id = 1 AND (SELECT public.is_active_admin()))
  WITH CHECK (id = 1 AND (SELECT public.is_active_admin()));

-- ---------------------------------------------------------------------------
-- 5. Enable Realtime postgres_changes Reconciliation for Singleton Table
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'live_projection_state'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.live_projection_state;
  END IF;
END
$$;
