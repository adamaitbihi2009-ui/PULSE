
-- =====================================================
-- PULSE: SECURE MEETING HOST SYSTEM
-- Corrected migration
-- =====================================================

BEGIN;

-- 1. PRE-FLIGHT CHECKS
DO $preflight$
BEGIN
  IF to_regclass('public.class_meetings') IS NULL
     OR to_regclass('public.class_members') IS NULL
     OR to_regclass('public.profiles') IS NULL
     OR to_regprocedure('auth.uid()') IS NULL
     OR to_regprocedure('pulse_private.can_manage_class(uuid)') IS NULL
     OR to_regprocedure('pulse_private.can_join_meeting(uuid)') IS NULL
  THEN
    RAISE EXCEPTION 'Meeting Host migration failed: required tables or functions are missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'class_meetings'
      AND column_name = 'id'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'class_meetings'
      AND column_name = 'class_id'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'class_meetings'
      AND column_name = 'teacher_id'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'class_meetings'
      AND column_name = 'room_name'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'class_members'
      AND column_name = 'student_id'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'class_members'
      AND column_name = 'class_id'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'profiles'
      AND column_name = 'role'
  )
  THEN
    RAISE EXCEPTION 'Meeting Host migration failed: required columns are missing';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.class_meetings
    WHERE teacher_id IS NULL
  ) THEN
    RAISE EXCEPTION 'Meeting Host migration failed: a meeting has no creator';
  END IF;
END;
$preflight$;


-- 2. ADD HOST COLUMN
ALTER TABLE public.class_meetings
ADD COLUMN IF NOT EXISTS host_user_id uuid
REFERENCES auth.users(id)
ON DELETE RESTRICT;

-- Existing meeting creators become the initial Hosts.
UPDATE public.class_meetings
SET host_user_id = teacher_id
WHERE host_user_id IS NULL;

ALTER TABLE public.class_meetings
ALTER COLUMN host_user_id SET NOT NULL;


-- 3. SECURE HOST VALIDATION TRIGGER
CREATE OR REPLACE FUNCTION public.validate_meeting_host()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  current_user_id uuid;
BEGIN
  current_user_id := (SELECT auth.uid());

  IF TG_OP = 'INSERT' THEN

    IF current_user_id IS NULL
       OR NEW.teacher_id IS DISTINCT FROM current_user_id THEN
      RAISE EXCEPTION 'Invalid meeting creator';
    END IF;

    IF NOT pulse_private.can_manage_class(NEW.class_id) THEN
      RAISE EXCEPTION 'Not allowed to create meeting';
    END IF;

    IF NEW.host_user_id IS NULL THEN
      NEW.host_user_id := current_user_id;
    END IF;

  ELSIF TG_OP = 'UPDATE' THEN

    -- Meeting ownership and class cannot be transferred.
    IF NEW.class_id IS DISTINCT FROM OLD.class_id
       OR NEW.teacher_id IS DISTINCT FROM OLD.teacher_id THEN
      RAISE EXCEPTION 'Meeting class and creator cannot be changed';
    END IF;

    -- Only an authorized class manager can change Host.
    IF NEW.host_user_id IS DISTINCT FROM OLD.host_user_id
       AND NOT pulse_private.can_manage_class(OLD.class_id) THEN
      RAISE EXCEPTION 'Not allowed to change meeting host';
    END IF;

  END IF;

  -- Validate on INSERT.
  IF TG_OP = 'INSERT' THEN

    IF NEW.host_user_id IS NULL THEN
      RAISE EXCEPTION 'Host cannot be empty';
    END IF;

    IF NEW.host_user_id IS DISTINCT FROM NEW.teacher_id
       AND NOT EXISTS (
         SELECT 1
         FROM public.class_members AS membership
         JOIN public.profiles AS student
           ON student.id = membership.student_id
         WHERE membership.class_id = NEW.class_id
           AND membership.student_id = NEW.host_user_id
           AND student.role = 'student'
       )
    THEN
      RAISE EXCEPTION 'Host must be the meeting creator or a student in this class';
    END IF;

  -- Validate when Host changes on UPDATE.
  ELSIF TG_OP = 'UPDATE'
        AND NEW.host_user_id IS DISTINCT FROM OLD.host_user_id THEN

    IF NEW.host_user_id IS NULL THEN
      RAISE EXCEPTION 'Host cannot be empty';
    END IF;

    IF NEW.host_user_id IS DISTINCT FROM NEW.teacher_id
       AND NOT EXISTS (
         SELECT 1
         FROM public.class_members AS membership
         JOIN public.profiles AS student
           ON student.id = membership.student_id
         WHERE membership.class_id = NEW.class_id
           AND membership.student_id = NEW.host_user_id
           AND student.role = 'student'
       )
    THEN
      RAISE EXCEPTION 'Host must be the meeting creator or a student in this class';
    END IF;

  END IF;

  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.validate_meeting_host()
FROM PUBLIC, anon, authenticated, service_role;

ALTER FUNCTION public.validate_meeting_host() OWNER TO postgres;

DROP TRIGGER IF EXISTS validate_meeting_host_trigger
ON public.class_meetings;

CREATE TRIGGER validate_meeting_host_trigger
BEFORE INSERT OR UPDATE OF host_user_id, class_id, teacher_id
ON public.class_meetings
FOR EACH ROW
EXECUTE FUNCTION public.validate_meeting_host();


-- 4. SECURE HOST TRANSFER RPC
CREATE OR REPLACE FUNCTION public.set_meeting_host(
  target_meeting_id uuid,
  target_host_user_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  target_class_id uuid;
  creator_id uuid;
BEGIN
  IF (SELECT auth.uid()) IS NULL
     OR target_meeting_id IS NULL
     OR target_host_user_id IS NULL THEN
    RETURN false;
  END IF;

  -- Lock the meeting row while changing Host.
  SELECT meeting.class_id, meeting.teacher_id
  INTO target_class_id, creator_id
  FROM public.class_meetings AS meeting
  WHERE meeting.id = target_meeting_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  -- Admin can manage all classes.
  -- Teacher can manage only their own class.
  IF NOT pulse_private.can_manage_class(target_class_id) THEN
    RETURN false;
  END IF;

  -- Host must be the creator or a student in this class.
  IF target_host_user_id IS DISTINCT FROM creator_id
     AND NOT EXISTS (
       SELECT 1
       FROM public.class_members AS membership
       JOIN public.profiles AS student
         ON student.id = membership.student_id
       WHERE membership.class_id = target_class_id
         AND membership.student_id = target_host_user_id
         AND student.role = 'student'
     )
  THEN
    RETURN false;
  END IF;

  UPDATE public.class_meetings
  SET host_user_id = target_host_user_id
  WHERE id = target_meeting_id;

  RETURN FOUND;
END;
$function$;

REVOKE ALL ON FUNCTION public.set_meeting_host(uuid, uuid)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.set_meeting_host(uuid, uuid)
TO authenticated;

ALTER FUNCTION public.set_meeting_host(uuid, uuid) OWNER TO postgres;


-- 5. RETURN REAL HOST IDENTITY WHEN JOINING
-- The old function returns only two columns.
DROP FUNCTION IF EXISTS public.get_meeting_media_context(uuid);

CREATE FUNCTION public.get_meeting_media_context(
  target_meeting_id uuid
)
RETURNS TABLE (
  room_name text,
  is_teacher boolean,
  is_host boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT
    meeting.room_name,
    actor.role IN ('teacher', 'admin'),
    meeting.host_user_id = actor.id
  FROM public.class_meetings AS meeting
  JOIN public.profiles AS actor
    ON actor.id = (SELECT auth.uid())
  WHERE meeting.id = target_meeting_id
    AND pulse_private.can_join_meeting(target_meeting_id);
$function$;

REVOKE ALL ON FUNCTION public.get_meeting_media_context(uuid)
FROM PUBLIC, anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.get_meeting_media_context(uuid)
TO authenticated;

ALTER FUNCTION public.get_meeting_media_context(uuid) OWNER TO postgres;


COMMIT;

