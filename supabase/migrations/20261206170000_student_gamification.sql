
-- PULSE Gamification: secure XP ledger
-- XP is awarded by database triggers, never by the client.

BEGIN;

CREATE TABLE IF NOT EXISTS public.student_xp_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  event_type text NOT NULL CHECK (
    event_type IN (
      'poll_vote',
      'peer_assessment',
      'meeting_attendance',
      'evaluation_performance'
    )
  ),

  source_key text NOT NULL UNIQUE,
  points integer NOT NULL CHECK (points > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS student_xp_class_created_idx
ON public.student_xp_transactions (class_id, created_at DESC);

CREATE INDEX IF NOT EXISTS student_xp_student_class_idx
ON public.student_xp_transactions (student_id, class_id);

ALTER TABLE public.student_xp_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS student_xp_select_own
ON public.student_xp_transactions;

CREATE POLICY student_xp_select_own
ON public.student_xp_transactions
FOR SELECT TO authenticated
USING (student_id = (SELECT auth.uid()));

REVOKE ALL ON public.student_xp_transactions FROM anon;
REVOKE INSERT, UPDATE, DELETE
ON public.student_xp_transactions FROM authenticated;

GRANT SELECT ON public.student_xp_transactions TO authenticated;


-- 1. Award XP when a student votes in a poll.

CREATE OR REPLACE FUNCTION pulse_private.award_xp_for_poll_vote()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pulse_private
AS $$
DECLARE
  v_class_id uuid;
BEGIN
  SELECT p.class_id
  INTO v_class_id
  FROM public.class_polls p
  WHERE p.id = NEW.poll_id;

  IF v_class_id IS NULL THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.student_xp_transactions (
    class_id, student_id, event_type, source_key, points
  )
  VALUES (
    v_class_id,
    NEW.student_id,
    'poll_vote',
    'poll_vote:' || NEW.id::text,
    5
  )
  ON CONFLICT (source_key) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS award_xp_after_poll_vote
ON public.poll_votes;

CREATE TRIGGER award_xp_after_poll_vote
AFTER INSERT ON public.poll_votes
FOR EACH ROW
EXECUTE FUNCTION pulse_private.award_xp_for_poll_vote();


-- 2. Award XP once per peer assessment submission
-- for each evaluator, evaluation and assessed student.
-- Multiple criteria do not generate duplicate XP.

CREATE OR REPLACE FUNCTION pulse_private.award_xp_for_peer_assessment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pulse_private
AS $$
DECLARE
  v_class_id uuid;
BEGIN
  IF NEW.evaluator_id = NEW.assessed_student_id THEN
    RETURN NEW;
  END IF;

  SELECT e.class_id
  INTO v_class_id
  FROM public.class_evaluations e
  WHERE e.id = NEW.evaluation_id;

  IF v_class_id IS NULL THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.student_xp_transactions (
    class_id, student_id, event_type, source_key, points
  )
  VALUES (
    v_class_id,
    NEW.evaluator_id,
    'peer_assessment',
    'peer_assessment:' ||
      NEW.evaluation_id::text || ':' ||
      NEW.evaluator_id::text || ':' ||
      NEW.assessed_student_id::text,
    5
  )
  ON CONFLICT (source_key) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS award_xp_after_peer_assessment
ON public.student_assessments;

CREATE TRIGGER award_xp_after_peer_assessment
AFTER INSERT ON public.student_assessments
FOR EACH ROW
EXECUTE FUNCTION pulse_private.award_xp_for_peer_assessment();


-- 3. Award performance XP when a grade is released.
-- A grade can award XP only once.

CREATE OR REPLACE FUNCTION pulse_private.award_xp_for_released_grade()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pulse_private
AS $$
DECLARE
  v_percentage numeric;
  v_points integer := 0;
BEGIN
  IF NEW.released_at IS NULL
     OR NEW.score IS NULL
     OR NEW.max_score IS NULL
     OR NEW.max_score <= 0 THEN
    RETURN NEW;
  END IF;

  v_percentage := (NEW.score / NEW.max_score) * 100;

  v_points := CASE
    WHEN v_percentage >= 90 THEN 20
    WHEN v_percentage >= 75 THEN 15
    WHEN v_percentage >= 60 THEN 10
    ELSE 0
  END;

  IF v_points <= 0 THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.student_xp_transactions (
    class_id, student_id, event_type, source_key, points
  )
  VALUES (
    NEW.class_id,
    NEW.student_id,
    'evaluation_performance',
    'grade_release:' || NEW.id::text,
    v_points
  )
  ON CONFLICT (source_key) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS award_xp_after_grade_release
ON public.student_grades;

CREATE TRIGGER award_xp_after_grade_release
AFTER INSERT OR UPDATE OF released_at, score, max_score
ON public.student_grades
FOR EACH ROW
EXECUTE FUNCTION pulse_private.award_xp_for_released_grade();


COMMIT;
