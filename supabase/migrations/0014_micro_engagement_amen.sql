-- RCCG Mount Zion Parish (rccgmzp.com)
-- Migration: 0014_micro_engagement_amen
-- Target Supabase Project: rccg-mzp (pealdguwxukufodoupbp)
-- Purpose: Anonymous, concurrency-safe "Amen / Rejoice" micro-engagement counters,
--          private deduplication ledger, cascade cleanup triggers, and atomic toggle RPC.

-- ---------------------------------------------------------------------------
-- 1. Cached Reaction Counters on public.sermons & public.testimonies
-- ---------------------------------------------------------------------------
ALTER TABLE public.sermons
  ADD COLUMN IF NOT EXISTS amen_count integer NOT NULL DEFAULT 0;

ALTER TABLE public.sermons
  DROP CONSTRAINT IF EXISTS sermons_amen_count_nonnegative,
  ADD CONSTRAINT sermons_amen_count_nonnegative CHECK (amen_count >= 0);

COMMENT ON COLUMN public.sermons.amen_count IS
  'Cached non-negative count of anonymous Amen reactions maintained atomically by public.toggle_amen_reaction().';

ALTER TABLE public.testimonies
  ADD COLUMN IF NOT EXISTS amen_count integer NOT NULL DEFAULT 0;

ALTER TABLE public.testimonies
  DROP CONSTRAINT IF EXISTS testimonies_amen_count_nonnegative,
  ADD CONSTRAINT testimonies_amen_count_nonnegative CHECK (amen_count >= 0);

COMMENT ON COLUMN public.testimonies.amen_count IS
  'Cached non-negative count of anonymous Amen/Rejoice reactions maintained atomically by public.toggle_amen_reaction().';

-- Harden anon INSERT on public.testimonies so unauthenticated callers cannot forge amen_count > 0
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
    AND amen_count = 0
    AND (consent_read_in_service = true OR consent_publish_online = true)
    AND (
      submission_type <> 'written'
      OR (body IS NOT NULL AND char_length(btrim(body)) >= 20)
    )
  );

-- Re-affirm least-privilege grants (anon retains ZERO UPDATE privileges on sermons & testimonies)
REVOKE ALL ON TABLE public.sermons FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.sermons TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.sermons TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.sermons TO service_role;

REVOKE ALL ON TABLE public.testimonies FROM PUBLIC, anon, authenticated;
GRANT INSERT ON TABLE public.testimonies TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.testimonies TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.testimonies TO service_role;

-- ---------------------------------------------------------------------------
-- 2. Extend public.get_public_testimonies() with amen_count (Single Transaction)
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
  has_public_audio boolean,
  amen_count integer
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
    (t.audio_storage_path IS NOT NULL AND t.audio_public_consent = true) AS has_public_audio,
    t.amen_count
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
-- 3. Private Deduplication Ledger: public.amen_reactions (Zero Anon/Auth Access)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.amen_reactions (
  target_type text NOT NULL,
  target_id uuid NOT NULL,
  voter_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT amen_reactions_pkey PRIMARY KEY (target_type, target_id, voter_hash),
  CONSTRAINT amen_reactions_target_type_check CHECK (target_type IN ('sermon', 'testimony')),
  CONSTRAINT amen_reactions_voter_hash_check CHECK (
    char_length(voter_hash) = 64
    AND voter_hash ~ '^[0-9a-f]{64}$'
  )
);

COMMENT ON TABLE public.amen_reactions IS
  'Private salted-HMAC voter deduplication ledger for Amen reactions. Strictly zero anon/authenticated access; mutated only via public.toggle_amen_reaction() and cleanup triggers.';

-- PK leading columns (target_type, target_id) index target-scoped lookups/deletes with zero redundant indexes.
REVOKE ALL ON TABLE public.amen_reactions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE public.amen_reactions TO service_role;

ALTER TABLE public.amen_reactions ENABLE ROW LEVEL SECURITY;
-- Intentionally ZERO RLS policies for anon or authenticated (service_role / SECURITY DEFINER RPC only).

-- ---------------------------------------------------------------------------
-- 4. Orphan Cleanup AFTER DELETE Triggers on sermons & testimonies
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.cleanup_amen_reactions_on_delete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  DELETE FROM public.amen_reactions
   WHERE target_type = TG_ARGV[0]
     AND target_id = OLD.id;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.cleanup_amen_reactions_on_delete()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_sermons_cleanup_amen_reactions ON public.sermons;
CREATE TRIGGER trg_sermons_cleanup_amen_reactions
  AFTER DELETE ON public.sermons
  FOR EACH ROW
  EXECUTE FUNCTION public.cleanup_amen_reactions_on_delete('sermon');

DROP TRIGGER IF EXISTS trg_testimonies_cleanup_amen_reactions ON public.testimonies;
CREATE TRIGGER trg_testimonies_cleanup_amen_reactions
  AFTER DELETE ON public.testimonies
  FOR EACH ROW
  EXECUTE FUNCTION public.cleanup_amen_reactions_on_delete('testimony');

-- ---------------------------------------------------------------------------
-- 5. Concurrency-Safe Atomic Toggle RPC: public.toggle_amen_reaction()
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.toggle_amen_reaction(
  p_target_type text,
  p_target_id uuid,
  p_voter_hash text
)
RETURNS TABLE (
  found boolean,
  reacted boolean,
  amen_count integer
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_current_count integer;
  v_inserted integer;
  v_next_count integer;
BEGIN
  IF p_target_type IS NULL OR p_target_type NOT IN ('sermon', 'testimony') THEN
    RAISE EXCEPTION 'Invalid target_type' USING ERRCODE = '22023';
  END IF;

  IF p_target_id IS NULL THEN
    RAISE EXCEPTION 'target_id is required' USING ERRCODE = '22023';
  END IF;

  IF p_voter_hash IS NULL
     OR char_length(p_voter_hash) <> 64
     OR p_voter_hash !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'Invalid voter_hash format' USING ERRCODE = '22023';
  END IF;

  -- Lock the publicly visible target row FOR UPDATE to serialize concurrent toggles
  -- and prevent probing draft sermons or pending/non-online testimonies.
  IF p_target_type = 'sermon' THEN
    SELECT s.amen_count
      INTO v_current_count
      FROM public.sermons AS s
     WHERE s.id = p_target_id
       AND s.is_published = true
     FOR UPDATE;
  ELSE
    SELECT t.amen_count
      INTO v_current_count
      FROM public.testimonies AS t
     WHERE t.id = p_target_id
       AND t.status = 'approved'
       AND t.consent_publish_online = true
     FOR UPDATE;
  END IF;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, false, 0;
    RETURN;
  END IF;

  -- Attempt atomic insert; ON CONFLICT indicates an existing reaction to toggle off.
  INSERT INTO public.amen_reactions (target_type, target_id, voter_hash)
  VALUES (p_target_type, p_target_id, p_voter_hash)
  ON CONFLICT (target_type, target_id, voter_hash) DO NOTHING
  RETURNING 1 INTO v_inserted;

  IF v_inserted = 1 THEN
    IF p_target_type = 'sermon' THEN
      UPDATE public.sermons AS s
         SET amen_count = s.amen_count + 1
       WHERE s.id = p_target_id
       RETURNING s.amen_count INTO v_next_count;
    ELSE
      UPDATE public.testimonies AS t
         SET amen_count = t.amen_count + 1
       WHERE t.id = p_target_id
       RETURNING t.amen_count INTO v_next_count;
    END IF;

    RETURN QUERY SELECT true, true, v_next_count;
    RETURN;
  ELSE
    DELETE FROM public.amen_reactions AS ar
     WHERE ar.target_type = p_target_type
       AND ar.target_id = p_target_id
       AND ar.voter_hash = p_voter_hash;

    IF FOUND THEN
      IF p_target_type = 'sermon' THEN
        UPDATE public.sermons AS s
           SET amen_count = GREATEST(s.amen_count - 1, 0)
         WHERE s.id = p_target_id
         RETURNING s.amen_count INTO v_next_count;
      ELSE
        UPDATE public.testimonies AS t
           SET amen_count = GREATEST(t.amen_count - 1, 0)
         WHERE t.id = p_target_id
         RETURNING t.amen_count INTO v_next_count;
      END IF;
    ELSE
      v_next_count := v_current_count;
    END IF;

    RETURN QUERY SELECT true, false, v_next_count;
    RETURN;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.toggle_amen_reaction(text, uuid, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.toggle_amen_reaction(text, uuid, text)
  TO service_role;
