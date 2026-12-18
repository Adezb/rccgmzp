-- RCCG Mount Zion Parish (rccgmzp.com)
-- Migration: 0003_presenter_custom_slides_and_media
-- Target Supabase Project: rccg-mzp (pealdguwxukufodoupbp)

-- ---------------------------------------------------------------------------
-- 1. Extend public.live_projection_state for Service Slides & Video News
-- ---------------------------------------------------------------------------
ALTER TABLE public.live_projection_state
  DROP CONSTRAINT IF EXISTS live_projection_state_slide_type_check;

ALTER TABLE public.live_projection_state
  ADD CONSTRAINT live_projection_state_slide_type_check
  CHECK (slide_type IN ('title', 'stanza', 'chorus', 'notice', 'custom', 'video'));

ALTER TABLE public.live_projection_state
  ADD COLUMN IF NOT EXISTS custom_slides jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS active_custom_slide_id text,
  ADD COLUMN IF NOT EXISTS video_announcement jsonb;

ALTER TABLE public.live_projection_state
  DROP CONSTRAINT IF EXISTS live_projection_state_custom_slides_check;

ALTER TABLE public.live_projection_state
  ADD CONSTRAINT live_projection_state_custom_slides_check
  CHECK (jsonb_typeof(custom_slides) = 'array');

ALTER TABLE public.live_projection_state
  DROP CONSTRAINT IF EXISTS live_projection_state_video_announcement_check;

ALTER TABLE public.live_projection_state
  ADD CONSTRAINT live_projection_state_video_announcement_check
  CHECK (
    video_announcement IS NULL
    OR jsonb_typeof(video_announcement) = 'object'
  );

COMMENT ON COLUMN public.live_projection_state.custom_slides IS
  'Ordered JSONB deck of Order-of-Service custom slides with optional chrome, presets, and uploaded backgrounds.';

COMMENT ON COLUMN public.live_projection_state.active_custom_slide_id IS
  'Active slide ID within custom_slides when slide_type = ''custom''.';

COMMENT ON COLUMN public.live_projection_state.video_announcement IS
  'Single-slot video announcement metadata and remote playback state (url, storage_path, title, size_bytes, uploaded_at, playback_status, seek_time, command_seq, muted).';

-- Existing table-level GRANTs (anon SELECT; authenticated SELECT, UPDATE) and
-- role-scoped RLS policies from 0002 remain intact and cover these new columns.

-- ---------------------------------------------------------------------------
-- 2. Dedicated Storage Bucket: projection-media (45 MB ceiling)
-- ---------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'projection-media',
  'projection-media',
  true,
  47185920,
  ARRAY[
    'image/jpeg',
    'image/png',
    'image/webp',
    'video/mp4',
    'video/webm'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- ---------------------------------------------------------------------------
-- 3. Role-Scoped Storage RLS Policies for projection-media (ADR-0002)
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS rccg_projection_media_anon_select ON storage.objects;
CREATE POLICY rccg_projection_media_anon_select
  ON storage.objects
  FOR SELECT
  TO anon
  USING (bucket_id = 'projection-media');

DROP POLICY IF EXISTS rccg_projection_media_auth_select ON storage.objects;
CREATE POLICY rccg_projection_media_auth_select
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (bucket_id = 'projection-media');

DROP POLICY IF EXISTS rccg_projection_media_admin_insert ON storage.objects;
CREATE POLICY rccg_projection_media_admin_insert
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'projection-media'
    AND (SELECT public.is_active_admin())
  );

DROP POLICY IF EXISTS rccg_projection_media_admin_update ON storage.objects;
CREATE POLICY rccg_projection_media_admin_update
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'projection-media'
    AND (SELECT public.is_active_admin())
  )
  WITH CHECK (
    bucket_id = 'projection-media'
    AND (SELECT public.is_active_admin())
  );

DROP POLICY IF EXISTS rccg_projection_media_admin_delete ON storage.objects;
CREATE POLICY rccg_projection_media_admin_delete
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'projection-media'
    AND (SELECT public.is_active_admin())
  );
