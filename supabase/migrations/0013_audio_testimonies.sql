-- RCCG Mount Zion Parish (rccgmzp.com)
-- Migration: 0013_audio_testimonies
-- Target Supabase Project: rccg-mzp (pealdguwxukufodoupbp)

-- ---------------------------------------------------------------------------
-- 1. Extend public.testimonies for Audio Testimonies & Pulpit Summaries
-- ---------------------------------------------------------------------------
ALTER TABLE public.testimonies
  ALTER COLUMN body DROP NOT NULL;

ALTER TABLE public.testimonies
  ADD COLUMN IF NOT EXISTS submission_type text NOT NULL DEFAULT 'written',
  ADD COLUMN IF NOT EXISTS audio_storage_path text,
  ADD COLUMN IF NOT EXISTS audio_mime_type text,
  ADD COLUMN IF NOT EXISTS audio_duration_seconds integer,
  ADD COLUMN IF NOT EXISTS audio_size_bytes integer,
  ADD COLUMN IF NOT EXISTS audio_public_consent boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS pulpit_summary text;

COMMENT ON COLUMN public.testimonies.submission_type IS
  'Submission format: written, audio (voice only), or both (voice + written note).';
COMMENT ON COLUMN public.testimonies.audio_storage_path IS
  'Immutable object path inside private bucket testimony-audio (audio/<uuid>.<ext>).';
COMMENT ON COLUMN public.testimonies.audio_mime_type IS
  'Normalized base audio MIME type (codec parameters stripped).';
COMMENT ON COLUMN public.testimonies.audio_duration_seconds IS
  'Verified audio recording duration in seconds (1..185; 5s encoder buffer above 3 min).';
COMMENT ON COLUMN public.testimonies.audio_size_bytes IS
  'Server-verified object byte size in testimony-audio (1..3145728; 3 MB cap).';
COMMENT ON COLUMN public.testimonies.audio_public_consent IS
  'Explicit opt-in allowing approved voice playback on public website/app; false = pastoral/pulpit only.';
COMMENT ON COLUMN public.testimonies.pulpit_summary IS
  'Admin-editable summary/transcript (max 1500 chars) for A4 Sunday Pulpit PDF and accessible public display.';

-- Drop & recreate CHECK constraints idempotently
ALTER TABLE public.testimonies
  DROP CONSTRAINT IF EXISTS testimonies_submission_type_check,
  DROP CONSTRAINT IF EXISTS testimonies_audio_storage_path_check,
  DROP CONSTRAINT IF EXISTS testimonies_audio_mime_type_check,
  DROP CONSTRAINT IF EXISTS testimonies_audio_duration_seconds_check,
  DROP CONSTRAINT IF EXISTS testimonies_audio_size_bytes_check,
  DROP CONSTRAINT IF EXISTS testimonies_pulpit_summary_check,
  DROP CONSTRAINT IF EXISTS testimonies_body_length_check,
  DROP CONSTRAINT IF EXISTS testimonies_audio_metadata_consistency_check,
  DROP CONSTRAINT IF EXISTS testimonies_content_consistency_check,
  DROP CONSTRAINT IF EXISTS testimonies_audio_public_consent_check;

ALTER TABLE public.testimonies
  ADD CONSTRAINT testimonies_submission_type_check
    CHECK (submission_type IN ('written', 'audio', 'both')),
  ADD CONSTRAINT testimonies_audio_storage_path_check
    CHECK (
      audio_storage_path IS NULL
      OR audio_storage_path ~ '^audio/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webm|m4a|mp4|mp3|ogg|wav|aac)$'
    ),
  ADD CONSTRAINT testimonies_audio_mime_type_check
    CHECK (
      audio_mime_type IS NULL
      OR audio_mime_type IN (
        'audio/webm',
        'audio/mp4',
        'audio/mpeg',
        'audio/ogg',
        'audio/x-m4a',
        'audio/aac',
        'audio/wav'
      )
    ),
  ADD CONSTRAINT testimonies_audio_duration_seconds_check
    CHECK (
      audio_duration_seconds IS NULL
      OR (audio_duration_seconds BETWEEN 1 AND 185)
    ),
  ADD CONSTRAINT testimonies_audio_size_bytes_check
    CHECK (
      audio_size_bytes IS NULL
      OR (audio_size_bytes BETWEEN 1 AND 3145728)
    ),
  ADD CONSTRAINT testimonies_pulpit_summary_check
    CHECK (
      pulpit_summary IS NULL
      OR char_length(pulpit_summary) <= 1500
    ),
  ADD CONSTRAINT testimonies_body_length_check
    CHECK (
      body IS NULL
      OR char_length(body) <= 4000
    ),
  ADD CONSTRAINT testimonies_audio_metadata_consistency_check
    CHECK (
      (
        submission_type = 'written'
        AND audio_storage_path IS NULL
        AND audio_mime_type IS NULL
        AND audio_duration_seconds IS NULL
        AND audio_size_bytes IS NULL
        AND audio_public_consent = false
      )
      OR (
        submission_type IN ('audio', 'both')
        AND audio_storage_path IS NOT NULL
        AND audio_mime_type IS NOT NULL
        AND audio_duration_seconds IS NOT NULL
        AND audio_size_bytes IS NOT NULL
      )
    ),
  ADD CONSTRAINT testimonies_content_consistency_check
    CHECK (
      (
        submission_type = 'written'
        AND (
          (body IS NOT NULL AND char_length(btrim(body)) >= 1)
          OR (pulpit_summary IS NOT NULL AND char_length(btrim(pulpit_summary)) >= 1)
        )
      )
      OR (
        submission_type = 'audio'
        AND body IS NULL
      )
      OR (
        submission_type = 'both'
        AND body IS NOT NULL
        AND char_length(btrim(body)) >= 1
      )
    ),
  ADD CONSTRAINT testimonies_audio_public_consent_check
    CHECK (
      audio_public_consent = false
      OR (
        submission_type IN ('audio', 'both')
        AND consent_publish_online = true
      )
    );

-- Prevent duplicate/replayed storage path references & speed up orphan cross-checks
CREATE UNIQUE INDEX IF NOT EXISTS idx_testimonies_audio_storage_path_unique
  ON public.testimonies (audio_storage_path)
  WHERE audio_storage_path IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 2. Harden Role-Scoped anon INSERT Policy on public.testimonies (ADR-0002)
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS testimonies_anon_insert ON public.testimonies;
CREATE POLICY testimonies_anon_insert
  ON public.testimonies
  FOR INSERT
  TO anon
  WITH CHECK (
    status = 'pending'
    AND is_read_in_service = false
    AND read_in_service_at IS NULL
    AND pulpit_summary IS NULL
    AND (consent_read_in_service = true OR consent_publish_online = true)
    AND (
      submission_type <> 'written'
      OR (body IS NOT NULL AND char_length(btrim(body)) >= 20)
    )
  );

-- Re-affirm explicit least-privilege table grants
REVOKE ALL ON TABLE public.testimonies FROM PUBLIC, anon, authenticated;
GRANT INSERT ON TABLE public.testimonies TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.testimonies TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.testimonies TO service_role;

-- ---------------------------------------------------------------------------
-- 3. Update public.get_public_testimonies() Safely (Zero PII / Zero Path Leak)
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.get_public_testimonies(integer, integer);

CREATE FUNCTION public.get_public_testimonies(
  p_limit integer DEFAULT 50,
  p_offset integer DEFAULT 0
)
RETURNS TABLE (
  id uuid,
  display_name text,
  category text,
  title text,
  body text,
  created_at timestamptz,
  submission_type text,
  audio_duration_seconds integer,
  pulpit_summary text,
  has_public_audio boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    t.id,
    CASE
      WHEN t.is_anonymous THEN 'Anonymous Member'
      ELSE t.author_name
    END AS display_name,
    t.category,
    t.title,
    t.body,
    t.created_at,
    t.submission_type,
    CASE
      WHEN t.audio_storage_path IS NOT NULL AND t.audio_public_consent = true
        THEN t.audio_duration_seconds
      ELSE NULL
    END AS audio_duration_seconds,
    t.pulpit_summary,
    (t.audio_storage_path IS NOT NULL AND t.audio_public_consent = true) AS has_public_audio
  FROM public.testimonies AS t
  WHERE t.status = 'approved'
    AND t.consent_publish_online = true
  ORDER BY t.created_at DESC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 50), 1), 100)
  OFFSET GREATEST(COALESCE(p_offset, 0), 0);
$$;

REVOKE ALL ON FUNCTION public.get_public_testimonies(integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_testimonies(integer, integer)
  TO anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4. Provision Private Storage Bucket: testimony-audio (3 MB Ceiling)
-- ---------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'testimony-audio',
  'testimony-audio',
  false,
  3145728,
  ARRAY[
    'audio/webm',
    'audio/mp4',
    'audio/mpeg',
    'audio/ogg',
    'audio/x-m4a',
    'audio/aac',
    'audio/wav',
    'audio/wave',
    'audio/x-wav'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- ---------------------------------------------------------------------------
-- 5. Strict Role-Scoped Storage RLS on testimony-audio
--    - ZERO anon policies (all public uploads go via rate-limited server-signed URLs)
--    - Active admins get SELECT (for list/info/createSignedUrls/remove) & DELETE only
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS rccg_testimony_audio_anon_select ON storage.objects;
DROP POLICY IF EXISTS rccg_testimony_audio_anon_insert ON storage.objects;
DROP POLICY IF EXISTS rccg_testimony_audio_admin_select ON storage.objects;
DROP POLICY IF EXISTS rccg_testimony_audio_admin_delete ON storage.objects;

CREATE POLICY rccg_testimony_audio_admin_select
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'testimony-audio'
    AND (SELECT public.is_active_admin())
  );

CREATE POLICY rccg_testimony_audio_admin_delete
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'testimony-audio'
    AND (SELECT public.is_active_admin())
  );
