-- RCCG Mount Zion Parish (rccgmzp.com)
-- Migration: 0005_word_segments_and_rich_content
-- Target Supabase Project: rccg-mzp (pealdguwxukufodoupbp)
-- Purpose: Database-driven Word & Devotionals segments, Tiptap JSON rich content,
--          nullable scripture_reference, memory_verse, and attribution fields.

-- ---------------------------------------------------------------------------
-- 1. Content Segments Table (public.word_segments)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.word_segments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE
    CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' AND char_length(slug) BETWEEN 2 AND 60),
  name text NOT NULL
    CHECK (char_length(btrim(name)) BETWEEN 2 AND 80),
  short_label text NOT NULL
    CHECK (char_length(btrim(short_label)) BETWEEN 2 AND 32),
  description text,
  sort_order integer NOT NULL DEFAULT 0
    CHECK (sort_order >= 0 AND sort_order <= 9999),
  is_active boolean NOT NULL DEFAULT true,
  is_system boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.word_segments IS
  'Admin-manageable content segments for the Word & Devotionals Hub (/sermons).';

CREATE INDEX IF NOT EXISTS idx_word_segments_active_sort
  ON public.word_segments (sort_order ASC, name ASC)
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_word_segments_sort
  ON public.word_segments (sort_order ASC, name ASC);

DROP TRIGGER IF EXISTS trg_word_segments_updated_at ON public.word_segments;
CREATE TRIGGER trg_word_segments_updated_at
  BEFORE UPDATE ON public.word_segments
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.guard_system_word_segments()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF NEW.is_system IS DISTINCT FROM OLD.is_system THEN
    RAISE EXCEPTION 'Cannot modify is_system flag on word segments'
      USING ERRCODE = '42501';
  END IF;

  IF OLD.is_system = true AND NEW.slug IS DISTINCT FROM OLD.slug THEN
    RAISE EXCEPTION 'Cannot change slug of a system word segment'
      USING ERRCODE = '42501';
  END IF;

  IF OLD.slug = 'sermons' AND NEW.is_active = false THEN
    RAISE EXCEPTION 'Cannot deactivate the core sermons segment'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_system_word_segments() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_word_segments_guard_system ON public.word_segments;
CREATE TRIGGER trg_word_segments_guard_system
  BEFORE UPDATE ON public.word_segments
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_system_word_segments();

-- ---------------------------------------------------------------------------
-- 2. Idempotent Seed Data (3 Core System Segments)
-- ---------------------------------------------------------------------------
INSERT INTO public.word_segments (slug, name, short_label, description, sort_order, is_active, is_system)
VALUES
  (
    'sermons',
    'Sermons',
    'Sermons',
    'Sunday & special service teachings with audio, video, and study notes.',
    1,
    true,
    true
  ),
  (
    'weekly-devotionals',
    'Weekly Devotionals',
    'Weekly Services',
    'Tuesday Wisdom Class and Thursday Prayer, Praise & Power (PPP) outlines.',
    2,
    true,
    true
  ),
  (
    'daily-devotionals',
    'Daily Devotionals',
    'Daily Devotionals',
    'Daily spiritual nourishment including Open Heavens reflections and memory verses.',
    3,
    true,
    true
  )
ON CONFLICT (slug) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 3. Extend public.sermons (Zero-Downtime Backfill + Rich Content Fields)
-- ---------------------------------------------------------------------------
ALTER TABLE public.sermons
  ADD COLUMN IF NOT EXISTS segment_id uuid REFERENCES public.word_segments(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS content_json jsonb,
  ADD COLUMN IF NOT EXISTS memory_verse text,
  ADD COLUMN IF NOT EXISTS attribution text;

-- Existing scripture_reference was NOT NULL in 0001; relax to nullable for devotionals
ALTER TABLE public.sermons
  ALTER COLUMN scripture_reference DROP NOT NULL;

ALTER TABLE public.sermons
  DROP CONSTRAINT IF EXISTS sermons_content_json_object_check;

ALTER TABLE public.sermons
  ADD CONSTRAINT sermons_content_json_object_check
  CHECK (content_json IS NULL OR jsonb_typeof(content_json) = 'object');

-- Backfill existing rows deterministically to the seeded 'sermons' segment
UPDATE public.sermons
SET segment_id = (
  SELECT id FROM public.word_segments WHERE slug = 'sermons' LIMIT 1
)
WHERE segment_id IS NULL;

-- Enforce NOT NULL after backfill
ALTER TABLE public.sermons
  ALTER COLUMN segment_id SET NOT NULL;

-- Backward-compatible BEFORE INSERT trigger defaulting omitted segment_id to 'sermons'
CREATE OR REPLACE FUNCTION public.set_default_sermon_segment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF NEW.segment_id IS NULL THEN
    SELECT id INTO NEW.segment_id
    FROM public.word_segments
    WHERE slug = 'sermons'
    LIMIT 1;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.set_default_sermon_segment() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_sermons_default_segment ON public.sermons;
CREATE TRIGGER trg_sermons_default_segment
  BEFORE INSERT ON public.sermons
  FOR EACH ROW
  EXECUTE FUNCTION public.set_default_sermon_segment();

-- Covering composite index (also serves as FK index on segment_id)
CREATE INDEX IF NOT EXISTS idx_sermons_segment_published_date
  ON public.sermons (segment_id, is_published, sermon_date DESC);

-- ---------------------------------------------------------------------------
-- 4. Mandatory Explicit REVOKE & Least-Privilege GRANT (ADR-0002)
-- ---------------------------------------------------------------------------
REVOKE ALL ON TABLE public.word_segments FROM PUBLIC, anon, authenticated;

GRANT SELECT ON TABLE public.word_segments TO anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.word_segments TO authenticated;

-- ---------------------------------------------------------------------------
-- 5. Role-Scoped Row-Level Security (RLS) on public.word_segments
-- ---------------------------------------------------------------------------
ALTER TABLE public.word_segments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS word_segments_anon_select ON public.word_segments;
CREATE POLICY word_segments_anon_select
  ON public.word_segments
  FOR SELECT
  TO anon
  USING (is_active = true);

DROP POLICY IF EXISTS word_segments_admin_select ON public.word_segments;
CREATE POLICY word_segments_admin_select
  ON public.word_segments
  FOR SELECT
  TO authenticated
  USING ((SELECT public.is_active_admin()));

DROP POLICY IF EXISTS word_segments_admin_insert ON public.word_segments;
CREATE POLICY word_segments_admin_insert
  ON public.word_segments
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT public.is_active_admin())
    AND is_system = false
  );

DROP POLICY IF EXISTS word_segments_admin_update ON public.word_segments;
CREATE POLICY word_segments_admin_update
  ON public.word_segments
  FOR UPDATE
  TO authenticated
  USING ((SELECT public.is_active_admin()))
  WITH CHECK ((SELECT public.is_active_admin()));

DROP POLICY IF EXISTS word_segments_admin_delete ON public.word_segments;
CREATE POLICY word_segments_admin_delete
  ON public.word_segments
  FOR DELETE
  TO authenticated
  USING (
    (SELECT public.is_active_admin())
    AND is_system = false
  );
