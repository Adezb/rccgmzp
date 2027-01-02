-- RCCG Mount Zion Parish (rccgmzp.com)
-- Migration: 0015_sermon_linked_hymn
-- Target Supabase Project: rccg-mzp (pealdguwxukufodoupbp)

ALTER TABLE public.sermons
  ADD COLUMN IF NOT EXISTS linked_hymn_number integer
    REFERENCES public.hymns(hymn_number)
    ON UPDATE CASCADE
    ON DELETE SET NULL;

ALTER TABLE public.sermons
  DROP CONSTRAINT IF EXISTS sermons_linked_hymn_number_range_check;

ALTER TABLE public.sermons
  ADD CONSTRAINT sermons_linked_hymn_number_range_check
  CHECK (linked_hymn_number IS NULL OR (linked_hymn_number > 0 AND linked_hymn_number <= 9999));

COMMENT ON COLUMN public.sermons.linked_hymn_number IS
  'Optional RCCG hymn number linked to this sermon or devotional (references public.hymns.hymn_number).';

CREATE INDEX IF NOT EXISTS idx_sermons_linked_hymn_number
  ON public.sermons (linked_hymn_number)
  WHERE linked_hymn_number IS NOT NULL;
