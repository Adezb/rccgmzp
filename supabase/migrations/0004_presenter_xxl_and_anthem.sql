-- RCCG Mount Zion Parish (rccgmzp.com)
-- Migration: 0004_presenter_xxl_and_anthem
-- Target Supabase Project: rccg-mzp (pealdguwxukufodoupbp)
-- Purpose: Add 'anthem' slide_type (reusing stanza_index 0..8) and 'xxlarge' font_scale.

ALTER TABLE public.live_projection_state
  DROP CONSTRAINT IF EXISTS live_projection_state_slide_type_check;

ALTER TABLE public.live_projection_state
  ADD CONSTRAINT live_projection_state_slide_type_check
  CHECK (
    slide_type IN (
      'title',
      'stanza',
      'chorus',
      'notice',
      'custom',
      'video',
      'anthem'
    )
  );

ALTER TABLE public.live_projection_state
  DROP CONSTRAINT IF EXISTS live_projection_state_font_scale_check;

ALTER TABLE public.live_projection_state
  ADD CONSTRAINT live_projection_state_font_scale_check
  CHECK (
    font_scale IN (
      'normal',
      'large',
      'xlarge',
      'xxlarge'
    )
  );

COMMENT ON COLUMN public.live_projection_state.slide_type IS
  'Active projection slide kind: title, stanza, chorus, notice, custom, video, or anthem (stanza_index 0..8).';

COMMENT ON COLUMN public.live_projection_state.font_scale IS
  'Sanctuary projection typography scale: normal, large, xlarge, or xxlarge.';

-- Existing table-level GRANTs (anon SELECT; authenticated SELECT, UPDATE) and
-- role-scoped RLS policies from 0002 remain unchanged and intact.
