-- RCCG Mount Zion Parish (rccgmzp.com)
-- Migration: 0007_harden_reorder_word_segments_rpc
-- Target Supabase Project: rccg-mzp (pealdguwxukufodoupbp)
-- Purpose: Reject NULL p_direction and lock word_segments rows in stable id order.

CREATE OR REPLACE FUNCTION public.reorder_word_segment(
  p_segment_id uuid,
  p_direction text
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_ids uuid[];
  v_index integer;
  v_swap_index integer;
  v_len integer;
  v_tmp uuid;
  v_i integer;
BEGIN
  IF p_direction IS NULL OR p_direction NOT IN ('up', 'down') THEN
    RAISE EXCEPTION 'Invalid reorder direction: %', p_direction
      USING ERRCODE = '22023';
  END IF;

  -- Acquire row locks in deterministic primary-key order to avoid lock-order cycles
  PERFORM 1
  FROM public.word_segments
  ORDER BY id ASC
  FOR UPDATE;

  -- Read current ordering separately for swap resolution
  SELECT array_agg(id ORDER BY sort_order ASC, name ASC, id ASC)
  INTO v_ids
  FROM public.word_segments;

  v_len := COALESCE(array_length(v_ids, 1), 0);
  IF v_len = 0 THEN
    RAISE EXCEPTION 'Segment not found'
      USING ERRCODE = 'P0002';
  END IF;

  v_index := array_position(v_ids, p_segment_id);
  IF v_index IS NULL THEN
    RAISE EXCEPTION 'Segment not found'
      USING ERRCODE = 'P0002';
  END IF;

  v_swap_index := CASE WHEN p_direction = 'up' THEN v_index - 1 ELSE v_index + 1 END;
  IF v_swap_index < 1 OR v_swap_index > v_len THEN
    RETURN;
  END IF;

  v_tmp := v_ids[v_index];
  v_ids[v_index] := v_ids[v_swap_index];
  v_ids[v_swap_index] := v_tmp;

  FOR v_i IN 1..v_len LOOP
    UPDATE public.word_segments
    SET sort_order = v_i
    WHERE id = v_ids[v_i]
      AND sort_order IS DISTINCT FROM v_i;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.reorder_word_segment(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reorder_word_segment(uuid, text) TO authenticated, service_role;
