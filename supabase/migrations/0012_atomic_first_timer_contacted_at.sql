-- RCCG Mount Zion Parish (rccgmzp.com)
-- Migration: 0012_atomic_first_timer_contacted_at
-- Target Supabase Project: rccg-mzp (pealdguwxukufodoupbp)
-- Purpose: Atomically preserve the first contacted_at timestamp via a BEFORE UPDATE
--          trigger using COALESCE(OLD.contacted_at, NEW.contacted_at, now()) so status
--          transitions never lose or overwrite the initial contact timestamp under races.

CREATE OR REPLACE FUNCTION public.preserve_first_timer_contacted_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF NEW.follow_up_status <> 'new' THEN
    NEW.contacted_at := COALESCE(OLD.contacted_at, NEW.contacted_at, now());
  ELSE
    NEW.contacted_at := OLD.contacted_at;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.preserve_first_timer_contacted_at() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_first_timers_contacted_at ON public.first_timers;
CREATE TRIGGER trg_first_timers_contacted_at
  BEFORE UPDATE ON public.first_timers
  FOR EACH ROW
  EXECUTE FUNCTION public.preserve_first_timer_contacted_at();
