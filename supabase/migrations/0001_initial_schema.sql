-- RCCG Mount Zion Parish (rccgmzp.com)
-- Migration: 0001_initial_schema
-- Target Supabase Project: rccg-mzp (pealdguwxukufodoupbp)

-- ---------------------------------------------------------------------------
-- 1. Private Schema & Zero-Cost Rate-Limit Store
-- ---------------------------------------------------------------------------
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;

CREATE TABLE private.rate_limits (
  bucket text NOT NULL,
  ip_hash text NOT NULL,
  window_start timestamptz NOT NULL,
  request_count integer NOT NULL DEFAULT 1,
  PRIMARY KEY (bucket, ip_hash, window_start)
);

CREATE INDEX idx_private_rate_limits_window_start
  ON private.rate_limits (window_start);

REVOKE ALL ON TABLE private.rate_limits FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Public Tables
-- ---------------------------------------------------------------------------
CREATE TABLE public.admin_profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  full_name text NOT NULL,
  role text NOT NULL CHECK (role IN ('super_admin', 'editor')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.sermons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  preacher text NOT NULL,
  scripture_reference text NOT NULL,
  sermon_date date NOT NULL,
  devotional_text text NOT NULL,
  youtube_url text,
  cover_image_url text,
  audio_mp3_url text,
  is_published boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES public.admin_profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  theme text,
  description text NOT NULL,
  start_at timestamptz NOT NULL,
  end_at timestamptz,
  location text NOT NULL,
  flyer_image_url text,
  is_featured boolean NOT NULL DEFAULT false,
  is_published boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES public.admin_profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.gallery_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  caption text,
  category text NOT NULL DEFAULT 'Worship',
  image_url text NOT NULL,
  display_order integer NOT NULL DEFAULT 0,
  is_published boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.admin_profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.testimonies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_name text NOT NULL,
  author_email text,
  author_phone text,
  category text NOT NULL CHECK (
    category IN (
      'Healing',
      'Provision',
      'Deliverance',
      'Career & Academics',
      'Family & Marriage',
      'Salvation',
      'Thanksgiving'
    )
  ),
  title text NOT NULL,
  body text NOT NULL,
  is_anonymous boolean NOT NULL DEFAULT false,
  consent_read_in_service boolean NOT NULL DEFAULT false,
  consent_publish_online boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'archived')),
  is_read_in_service boolean NOT NULL DEFAULT false,
  read_in_service_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.prayer_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_name text,
  requester_email text,
  requester_phone text,
  is_anonymous boolean NOT NULL DEFAULT false,
  request_body text NOT NULL,
  is_confidential boolean NOT NULL DEFAULT true,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'prayed_for', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.contact_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_name text NOT NULL,
  sender_email text NOT NULL,
  sender_phone text,
  subject text NOT NULL,
  message_body text NOT NULL,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'replied', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- 3. Indexes (Query Paths + Foreign Keys)
-- ---------------------------------------------------------------------------
CREATE INDEX idx_sermons_published_date
  ON public.sermons (is_published, sermon_date DESC);

CREATE INDEX idx_sermons_created_by
  ON public.sermons (created_by);

CREATE INDEX idx_events_published_start
  ON public.events (is_published, start_at);

CREATE INDEX idx_events_created_by
  ON public.events (created_by);

CREATE INDEX idx_gallery_items_published_order
  ON public.gallery_items (is_published, display_order, created_at DESC);

CREATE INDEX idx_gallery_items_created_by
  ON public.gallery_items (created_by);

CREATE INDEX idx_testimonies_public_feed
  ON public.testimonies (status, consent_publish_online, created_at DESC);

CREATE INDEX idx_testimonies_service_queue
  ON public.testimonies (status, consent_read_in_service, is_read_in_service, created_at DESC);

CREATE INDEX idx_prayer_requests_status_created
  ON public.prayer_requests (status, created_at DESC);

CREATE INDEX idx_contact_messages_status_created
  ON public.contact_messages (status, created_at DESC);

-- ---------------------------------------------------------------------------
-- 4. Triggers & Functions (Explicit search_path = '')
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC;

CREATE TRIGGER trg_admin_profiles_updated_at
  BEFORE UPDATE ON public.admin_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_sermons_updated_at
  BEFORE UPDATE ON public.sermons
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_events_updated_at
  BEFORE UPDATE ON public.events
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_testimonies_updated_at
  BEFORE UPDATE ON public.testimonies
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.is_active_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.admin_profiles
    WHERE id = (SELECT auth.uid())
      AND is_active = true
  );
$$;

REVOKE ALL ON FUNCTION public.is_active_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_active_admin() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.admin_profiles
    WHERE id = (SELECT auth.uid())
      AND role = 'super_admin'
      AND is_active = true
  );
$$;

REVOKE ALL ON FUNCTION public.is_super_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_super_admin() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_public_testimonies(
  p_limit integer DEFAULT 50,
  p_offset integer DEFAULT 0
)
RETURNS TABLE (
  id uuid,
  display_name text,
  category text,
  title text,
  body text,
  created_at timestamptz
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
    t.created_at
  FROM public.testimonies AS t
  WHERE t.status = 'approved'
    AND t.consent_publish_online = true
  ORDER BY t.created_at DESC
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 50), 1), 100)
  OFFSET GREATEST(COALESCE(p_offset, 0), 0);
$$;

REVOKE ALL ON FUNCTION public.get_public_testimonies(integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_testimonies(integer, integer) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.check_rate_limit(
  p_bucket text,
  p_ip_hash text,
  p_limit integer DEFAULT 5,
  p_window_seconds integer DEFAULT 900
)
RETURNS boolean
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_window_sec integer;
  v_now timestamptz;
  v_window_start timestamptz;
  v_count integer;
BEGIN
  v_window_sec := GREATEST(COALESCE(p_window_seconds, 900), 1);
  v_now := now();
  v_window_start := to_timestamp(
    floor(extract(epoch FROM v_now) / v_window_sec) * v_window_sec
  );

  DELETE FROM private.rate_limits
  WHERE window_start < v_now - make_interval(secs => v_window_sec * 2);

  INSERT INTO private.rate_limits (bucket, ip_hash, window_start, request_count)
  VALUES (p_bucket, p_ip_hash, v_window_start, 1)
  ON CONFLICT (bucket, ip_hash, window_start)
  DO UPDATE SET request_count = private.rate_limits.request_count + 1
  RETURNING request_count INTO v_count;

  RETURN v_count <= GREATEST(COALESCE(p_limit, 5), 1);
END;
$$;

REVOKE ALL ON FUNCTION public.check_rate_limit(text, text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_rate_limit(text, text, integer, integer) TO service_role;

-- ---------------------------------------------------------------------------
-- 5. Mandatory Explicit REVOKE & Least-Privilege GRANT Statements
-- ---------------------------------------------------------------------------
REVOKE ALL ON TABLE
  public.admin_profiles,
  public.sermons,
  public.events,
  public.gallery_items,
  public.testimonies,
  public.prayer_requests,
  public.contact_messages
FROM PUBLIC, anon, authenticated;

GRANT SELECT ON TABLE
  public.sermons,
  public.events,
  public.gallery_items
TO anon;

GRANT INSERT ON TABLE
  public.testimonies,
  public.prayer_requests,
  public.contact_messages
TO anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.admin_profiles,
  public.sermons,
  public.events,
  public.gallery_items,
  public.testimonies,
  public.prayer_requests,
  public.contact_messages
TO authenticated;

-- ---------------------------------------------------------------------------
-- 6. Role-Scoped Row-Level Security (RLS)
-- ---------------------------------------------------------------------------
ALTER TABLE public.admin_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sermons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gallery_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.testimonies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.prayer_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;

-- sermons
CREATE POLICY sermons_anon_select
  ON public.sermons
  FOR SELECT
  TO anon
  USING (is_published = true);

CREATE POLICY sermons_admin_select
  ON public.sermons
  FOR SELECT
  TO authenticated
  USING ((SELECT public.is_active_admin()));

CREATE POLICY sermons_admin_insert
  ON public.sermons
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT public.is_active_admin()));

CREATE POLICY sermons_admin_update
  ON public.sermons
  FOR UPDATE
  TO authenticated
  USING ((SELECT public.is_active_admin()))
  WITH CHECK ((SELECT public.is_active_admin()));

CREATE POLICY sermons_admin_delete
  ON public.sermons
  FOR DELETE
  TO authenticated
  USING ((SELECT public.is_active_admin()));

-- events
CREATE POLICY events_anon_select
  ON public.events
  FOR SELECT
  TO anon
  USING (is_published = true);

CREATE POLICY events_admin_select
  ON public.events
  FOR SELECT
  TO authenticated
  USING ((SELECT public.is_active_admin()));

CREATE POLICY events_admin_insert
  ON public.events
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT public.is_active_admin()));

CREATE POLICY events_admin_update
  ON public.events
  FOR UPDATE
  TO authenticated
  USING ((SELECT public.is_active_admin()))
  WITH CHECK ((SELECT public.is_active_admin()));

CREATE POLICY events_admin_delete
  ON public.events
  FOR DELETE
  TO authenticated
  USING ((SELECT public.is_active_admin()));

-- gallery_items
CREATE POLICY gallery_items_anon_select
  ON public.gallery_items
  FOR SELECT
  TO anon
  USING (is_published = true);

CREATE POLICY gallery_items_admin_select
  ON public.gallery_items
  FOR SELECT
  TO authenticated
  USING ((SELECT public.is_active_admin()));

CREATE POLICY gallery_items_admin_insert
  ON public.gallery_items
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT public.is_active_admin()));

CREATE POLICY gallery_items_admin_update
  ON public.gallery_items
  FOR UPDATE
  TO authenticated
  USING ((SELECT public.is_active_admin()))
  WITH CHECK ((SELECT public.is_active_admin()));

CREATE POLICY gallery_items_admin_delete
  ON public.gallery_items
  FOR DELETE
  TO authenticated
  USING ((SELECT public.is_active_admin()));

-- testimonies
CREATE POLICY testimonies_anon_insert
  ON public.testimonies
  FOR INSERT
  TO anon
  WITH CHECK (
    status = 'pending'
    AND is_read_in_service = false
    AND read_in_service_at IS NULL
  );

CREATE POLICY testimonies_admin_select
  ON public.testimonies
  FOR SELECT
  TO authenticated
  USING ((SELECT public.is_active_admin()));

CREATE POLICY testimonies_admin_insert
  ON public.testimonies
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT public.is_active_admin()));

CREATE POLICY testimonies_admin_update
  ON public.testimonies
  FOR UPDATE
  TO authenticated
  USING ((SELECT public.is_active_admin()))
  WITH CHECK ((SELECT public.is_active_admin()));

CREATE POLICY testimonies_admin_delete
  ON public.testimonies
  FOR DELETE
  TO authenticated
  USING ((SELECT public.is_active_admin()));

-- prayer_requests
CREATE POLICY prayer_requests_anon_insert
  ON public.prayer_requests
  FOR INSERT
  TO anon
  WITH CHECK (
    status = 'new'
    AND is_confidential = true
  );

CREATE POLICY prayer_requests_admin_select
  ON public.prayer_requests
  FOR SELECT
  TO authenticated
  USING ((SELECT public.is_active_admin()));

CREATE POLICY prayer_requests_admin_insert
  ON public.prayer_requests
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT public.is_active_admin()));

CREATE POLICY prayer_requests_admin_update
  ON public.prayer_requests
  FOR UPDATE
  TO authenticated
  USING ((SELECT public.is_active_admin()))
  WITH CHECK ((SELECT public.is_active_admin()));

CREATE POLICY prayer_requests_admin_delete
  ON public.prayer_requests
  FOR DELETE
  TO authenticated
  USING ((SELECT public.is_active_admin()));

-- contact_messages
CREATE POLICY contact_messages_anon_insert
  ON public.contact_messages
  FOR INSERT
  TO anon
  WITH CHECK (status = 'new');

CREATE POLICY contact_messages_admin_select
  ON public.contact_messages
  FOR SELECT
  TO authenticated
  USING ((SELECT public.is_active_admin()));

CREATE POLICY contact_messages_admin_insert
  ON public.contact_messages
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT public.is_active_admin()));

CREATE POLICY contact_messages_admin_update
  ON public.contact_messages
  FOR UPDATE
  TO authenticated
  USING ((SELECT public.is_active_admin()))
  WITH CHECK ((SELECT public.is_active_admin()));

CREATE POLICY contact_messages_admin_delete
  ON public.contact_messages
  FOR DELETE
  TO authenticated
  USING ((SELECT public.is_active_admin()));

-- admin_profiles (zero anon policies)
CREATE POLICY admin_profiles_authenticated_select
  ON public.admin_profiles
  FOR SELECT
  TO authenticated
  USING (
    id = (SELECT auth.uid())
    OR (SELECT public.is_super_admin())
  );

CREATE POLICY admin_profiles_super_admin_insert
  ON public.admin_profiles
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT public.is_super_admin()));

CREATE POLICY admin_profiles_super_admin_update
  ON public.admin_profiles
  FOR UPDATE
  TO authenticated
  USING ((SELECT public.is_super_admin()))
  WITH CHECK ((SELECT public.is_super_admin()));

CREATE POLICY admin_profiles_super_admin_delete
  ON public.admin_profiles
  FOR DELETE
  TO authenticated
  USING ((SELECT public.is_super_admin()));

-- ---------------------------------------------------------------------------
-- 7. Storage Buckets & Role-Scoped Object Policies
-- ---------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('sermon-covers', 'sermon-covers', true, 524288, ARRAY['image/webp', 'image/jpeg']),
  ('event-flyers', 'event-flyers', true, 524288, ARRAY['image/webp', 'image/jpeg']),
  ('gallery-media', 'gallery-media', true, 524288, ARRAY['image/webp', 'image/jpeg']),
  ('sermon-audio', 'sermon-audio', true, 26214400, ARRAY['audio/mpeg'])
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY rccg_storage_anon_select
  ON storage.objects
  FOR SELECT
  TO anon
  USING (bucket_id IN ('sermon-covers', 'event-flyers', 'gallery-media', 'sermon-audio'));

CREATE POLICY rccg_storage_auth_select
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (bucket_id IN ('sermon-covers', 'event-flyers', 'gallery-media', 'sermon-audio'));

CREATE POLICY rccg_storage_admin_insert
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id IN ('sermon-covers', 'event-flyers', 'gallery-media', 'sermon-audio')
    AND (SELECT public.is_active_admin())
  );

CREATE POLICY rccg_storage_admin_update
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id IN ('sermon-covers', 'event-flyers', 'gallery-media', 'sermon-audio')
    AND (SELECT public.is_active_admin())
  )
  WITH CHECK (
    bucket_id IN ('sermon-covers', 'event-flyers', 'gallery-media', 'sermon-audio')
    AND (SELECT public.is_active_admin())
  );

CREATE POLICY rccg_storage_admin_delete
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id IN ('sermon-covers', 'event-flyers', 'gallery-media', 'sermon-audio')
    AND (SELECT public.is_active_admin())
  );
