
BEGIN;

-- =========================================================
-- PREFLIGHT
-- =========================================================

DO $preflight$
BEGIN
  IF to_regclass('public.profiles') IS NULL
     OR to_regclass('public.classes') IS NULL
     OR to_regclass('public.courses') IS NULL
     OR to_regclass('public.class_meetings') IS NULL
     OR to_regclass('public.class_members') IS NULL
     OR to_regclass('auth.users') IS NULL
     OR to_regprocedure('auth.uid()') IS NULL
     OR to_regprocedure('public.set_meeting_host(uuid,uuid)') IS NULL
  THEN
    RAISE EXCEPTION
      'Preflight failed: required tables or Meeting Host RPC are missing';
  END IF;

  IF to_regclass('public.pulse_feedback') IS NOT NULL
     OR to_regprocedure('public.get_admin_user_directory()') IS NOT NULL
     OR to_regprocedure('public.get_admin_platform_summary()') IS NOT NULL
     OR to_regprocedure('public.admin_set_profile_role(uuid,text)') IS NOT NULL
     OR to_regprocedure('public.admin_authorize_teacher_by_email(text)') IS NOT NULL
     OR to_regprocedure('public.admin_set_meeting_host_by_email(uuid,text)') IS NOT NULL
     OR to_regprocedure('public.get_admin_meeting_directory()') IS NOT NULL
     OR to_regprocedure('public.get_admin_feedback_directory()') IS NOT NULL
     OR to_regprocedure('public.admin_update_feedback_status(uuid,text,text)') IS NOT NULL
  THEN
    RAISE EXCEPTION
      'Preflight failed: one or more objects already exist';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'profiles'
      AND column_name IN (
        'id', 'first_name', 'last_name', 'role', 'created_at'
      )
    GROUP BY table_schema, table_name
    HAVING count(DISTINCT column_name) = 5
  ) THEN
    RAISE EXCEPTION 'Preflight failed: profile columns are missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'auth'
      AND table_name = 'users'
      AND column_name = 'email'
  ) THEN
    RAISE EXCEPTION 'Preflight failed: auth.users.email is missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'classes'
      AND column_name IN ('id', 'name', 'teacher_id')
    GROUP BY table_schema, table_name
    HAVING count(DISTINCT column_name) = 3
  ) THEN
    RAISE EXCEPTION 'Preflight failed: class columns are missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'class_meetings'
      AND column_name IN (
        'id', 'class_id', 'title', 'starts_at',
        'ends_at', 'status', 'host_user_id'
      )
    GROUP BY table_schema, table_name
    HAVING count(DISTINCT column_name) = 7
  ) THEN
    RAISE EXCEPTION 'Preflight failed: meeting columns are missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_roles
    WHERE rolname = 'postgres'
      AND (rolsuper OR rolbypassrls)
  ) THEN
    RAISE EXCEPTION 'Preflight failed: postgres must bypass RLS';
  END IF;
END;
$preflight$;

-- =========================================================
-- 1. ADMIN USER DIRECTORY
-- =========================================================

CREATE FUNCTION public.get_admin_user_directory()
RETURNS TABLE (
  user_id uuid,
  first_name text,
  last_name text,
  role text,
  created_at timestamptz,
  has_owned_classes boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT
    target.id,
    target.first_name,
    target.last_name,
    target.role,
    target.created_at,
    EXISTS (
      SELECT 1
      FROM public.classes AS owned
      WHERE owned.teacher_id = target.id
    )
  FROM public.profiles AS target
  WHERE EXISTS (
    SELECT 1
    FROM public.profiles AS actor
    WHERE actor.id = (SELECT auth.uid())
      AND actor.role = 'admin'
  )
  ORDER BY
    target.role,
    target.last_name,
    target.first_name,
    target.created_at;
$function$;

-- =========================================================
-- 2. ADMIN PLATFORM SUMMARY
-- =========================================================

CREATE FUNCTION public.get_admin_platform_summary()
RETURNS TABLE (
  account_count bigint,
  class_count bigint,
  course_count bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT
    (SELECT count(*) FROM public.profiles),
    (SELECT count(*) FROM public.classes),
    (SELECT count(*) FROM public.courses)
  WHERE EXISTS (
    SELECT 1
    FROM public.profiles AS actor
    WHERE actor.id = (SELECT auth.uid())
      AND actor.role = 'admin'
  );
$function$;

-- =========================================================
-- 3. CHANGE PROFILE ROLE
-- =========================================================

CREATE FUNCTION public.admin_set_profile_role(
  target_user_id uuid,
  target_role text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  changed_rows integer;
BEGIN
  IF (SELECT auth.uid()) IS NULL
     OR target_user_id IS NULL
     OR target_user_id = (SELECT auth.uid())
     OR target_role IS NULL
     OR target_role NOT IN ('student', 'teacher')
     OR NOT EXISTS (
       SELECT 1
       FROM public.profiles AS actor
       WHERE actor.id = (SELECT auth.uid())
         AND actor.role = 'admin'
     )
  THEN
    RAISE EXCEPTION 'Not authorized to change this account role';
  END IF;

  IF target_role = 'student'
     AND EXISTS (
       SELECT 1
       FROM public.classes AS owned
       WHERE owned.teacher_id = target_user_id
     )
  THEN
    RAISE EXCEPTION
      'Transfer or close owned classes before removing teacher authorization';
  END IF;

  UPDATE public.profiles AS target
  SET role = target_role
  WHERE target.id = target_user_id
    AND target.role IN ('student', 'teacher');

  GET DIAGNOSTICS changed_rows = ROW_COUNT;

  IF changed_rows <> 1 THEN
    RAISE EXCEPTION
      'The account was not found or its role cannot be changed';
  END IF;

  RETURN true;
END;
$function$;

-- =========================================================
-- 4. AUTHORIZE TEACHER BY EMAIL
-- =========================================================

CREATE FUNCTION public.admin_authorize_teacher_by_email(
  target_email text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  resolved_user_id uuid;
BEGIN
  IF (SELECT auth.uid()) IS NULL
     OR target_email IS NULL
     OR length(btrim(target_email)) = 0
     OR length(btrim(target_email)) > 320
     OR NOT EXISTS (
       SELECT 1
       FROM public.profiles AS actor
       WHERE actor.id = (SELECT auth.uid())
         AND actor.role = 'admin'
     )
  THEN
    RAISE EXCEPTION 'Not authorized to authorize this account';
  END IF;

  SELECT account.id
  INTO resolved_user_id
  FROM auth.users AS account
  WHERE lower(account.email) = lower(btrim(target_email));

  IF resolved_user_id IS NULL THEN
    RAISE EXCEPTION 'No account was found for this email';
  END IF;

  PERFORM public.admin_set_profile_role(
    resolved_user_id,
    'teacher'
  );

  RETURN true;
END;
$function$;

-- =========================================================
-- 5. ASSIGN MEETING HOST BY EMAIL
-- =========================================================

CREATE FUNCTION public.admin_set_meeting_host_by_email(
  target_meeting_id uuid,
  target_email text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  resolved_user_id uuid;
BEGIN
  IF (SELECT auth.uid()) IS NULL
     OR target_meeting_id IS NULL
     OR target_email IS NULL
     OR length(btrim(target_email)) = 0
     OR length(btrim(target_email)) > 320
     OR NOT EXISTS (
       SELECT 1
       FROM public.profiles AS actor
       WHERE actor.id = (SELECT auth.uid())
         AND actor.role = 'admin'
     )
  THEN
    RAISE EXCEPTION 'Not authorized to assign this meeting host';
  END IF;

  SELECT account.id
  INTO resolved_user_id
  FROM auth.users AS account
  WHERE lower(account.email) = lower(btrim(target_email));

  IF resolved_user_id IS NULL THEN
    RAISE EXCEPTION 'No account was found for this email';
  END IF;

  PERFORM public.set_meeting_host(
    target_meeting_id,
    resolved_user_id
  );

  RETURN true;
END;
$function$;

-- =========================================================
-- 6. ADMIN MEETING DIRECTORY
-- =========================================================

CREATE FUNCTION public.get_admin_meeting_directory()
RETURNS TABLE (
  meeting_id uuid,
  class_id uuid,
  class_name text,
  meeting_title text,
  starts_at timestamptz,
  ends_at timestamptz,
  meeting_status text,
  host_user_id uuid,
  host_first_name text,
  host_last_name text,
  host_email text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT
    meeting.id,
    meeting.class_id,
    class_record.name,
    meeting.title,
    meeting.starts_at,
    meeting.ends_at,
    meeting.status,
    meeting.host_user_id,
    host.first_name,
    host.last_name,
    account.email
  FROM public.class_meetings AS meeting
  JOIN public.classes AS class_record
    ON class_record.id = meeting.class_id
  LEFT JOIN public.profiles AS host
    ON host.id = meeting.host_user_id
  LEFT JOIN auth.users AS account
    ON account.id = meeting.host_user_id
  WHERE EXISTS (
    SELECT 1
    FROM public.profiles AS actor
    WHERE actor.id = (SELECT auth.uid())
      AND actor.role = 'admin'
  )
  ORDER BY meeting.starts_at DESC;
$function$;

-- =========================================================
-- 7. FEEDBACK TABLE
-- =========================================================

CREATE TABLE public.pulse_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  user_id uuid NOT NULL
    REFERENCES auth.users(id) ON DELETE CASCADE,

  message text NOT NULL,

  category text NOT NULL DEFAULT 'general'
    CHECK (
      category IN ('general', 'bug', 'suggestion', 'other')
    ),

  status text NOT NULL DEFAULT 'new'
    CHECK (
      status IN ('new', 'in_review', 'resolved')
    ),

  admin_note text,

  submitted_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT pulse_feedback_message_length
    CHECK (
      char_length(btrim(message)) BETWEEN 5 AND 2000
    )
);

ALTER TABLE public.pulse_feedback ENABLE ROW LEVEL SECURITY;

CREATE POLICY pulse_feedback_insert_own
ON public.pulse_feedback
FOR INSERT
TO authenticated
WITH CHECK (
  user_id = (SELECT auth.uid())
);

CREATE POLICY pulse_feedback_select_own_or_admin
ON public.pulse_feedback
FOR SELECT
TO authenticated
USING (
  user_id = (SELECT auth.uid())
  OR EXISTS (
    SELECT 1
    FROM public.profiles AS actor
    WHERE actor.id = (SELECT auth.uid())
      AND actor.role = 'admin'
  )
);

REVOKE ALL ON TABLE public.pulse_feedback
FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT ON TABLE public.pulse_feedback
TO authenticated;

GRANT INSERT (user_id, message, category)
ON TABLE public.pulse_feedback
TO authenticated;

-- =========================================================
-- 8. ADMIN FEEDBACK DIRECTORY
-- =========================================================

CREATE FUNCTION public.get_admin_feedback_directory()
RETURNS TABLE (
  feedback_id uuid,
  user_id uuid,
  first_name text,
  last_name text,
  message text,
  category text,
  feedback_status text,
  admin_note text,
  submitted_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT
    feedback.id,
    feedback.user_id,
    profile.first_name,
    profile.last_name,
    feedback.message,
    feedback.category,
    feedback.status,
    feedback.admin_note,
    feedback.submitted_at
  FROM public.pulse_feedback AS feedback
  LEFT JOIN public.profiles AS profile
    ON profile.id = feedback.user_id
  WHERE EXISTS (
    SELECT 1
    FROM public.profiles AS actor
    WHERE actor.id = (SELECT auth.uid())
      AND actor.role = 'admin'
  )
  ORDER BY feedback.submitted_at DESC;
$function$;

-- =========================================================
-- 9. ADMIN UPDATE FEEDBACK
-- =========================================================

CREATE FUNCTION public.admin_update_feedback_status(
  target_feedback_id uuid,
  target_status text,
  target_admin_note text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  changed_id uuid;
BEGIN
  IF (SELECT auth.uid()) IS NULL
     OR target_feedback_id IS NULL
     OR target_status IS NULL
     OR target_status NOT IN ('new', 'in_review', 'resolved')
     OR (
       target_admin_note IS NOT NULL
       AND char_length(target_admin_note) > 2000
     )
     OR NOT EXISTS (
       SELECT 1
       FROM public.profiles AS actor
       WHERE actor.id = (SELECT auth.uid())
         AND actor.role = 'admin'
     )
  THEN
    RAISE EXCEPTION 'Not authorized to update this feedback';
  END IF;

  UPDATE public.pulse_feedback AS feedback
  SET
    status = target_status,
    admin_note = nullif(btrim(target_admin_note), '')
  WHERE feedback.id = target_feedback_id
  RETURNING feedback.id INTO changed_id;

  IF changed_id IS NULL THEN
    RAISE EXCEPTION 'Feedback entry was not found';
  END IF;

  RETURN true;
END;
$function$;

-- =========================================================
-- PERMISSIONS
-- =========================================================

REVOKE ALL ON FUNCTION
  public.get_admin_user_directory()
FROM PUBLIC, anon, service_role;

REVOKE ALL ON FUNCTION
  public.get_admin_platform_summary()
FROM PUBLIC, anon, service_role;

REVOKE ALL ON FUNCTION
  public.admin_set_profile_role(uuid, text)
FROM PUBLIC, anon, service_role;

REVOKE ALL ON FUNCTION
  public.admin_authorize_teacher_by_email(text)
FROM PUBLIC, anon, service_role;

REVOKE ALL ON FUNCTION
  public.admin_set_meeting_host_by_email(uuid, text)
FROM PUBLIC, anon, service_role;

REVOKE ALL ON FUNCTION
  public.get_admin_meeting_directory()
FROM PUBLIC, anon, service_role;

REVOKE ALL ON FUNCTION
  public.get_admin_feedback_directory()
FROM PUBLIC, anon, service_role;

REVOKE ALL ON FUNCTION
  public.admin_update_feedback_status(uuid, text, text)
FROM PUBLIC, anon, service_role;

GRANT EXECUTE ON FUNCTION
  public.get_admin_user_directory()
TO authenticated;

GRANT EXECUTE ON FUNCTION
  public.get_admin_platform_summary()
TO authenticated;

GRANT EXECUTE ON FUNCTION
  public.admin_set_profile_role(uuid, text)
TO authenticated;

GRANT EXECUTE ON FUNCTION
  public.admin_authorize_teacher_by_email(text)
TO authenticated;

GRANT EXECUTE ON FUNCTION
  public.admin_set_meeting_host_by_email(uuid, text)
TO authenticated;

GRANT EXECUTE ON FUNCTION
  public.get_admin_meeting_directory()
TO authenticated;

GRANT EXECUTE ON FUNCTION
  public.get_admin_feedback_directory()
TO authenticated;

GRANT EXECUTE ON FUNCTION
  public.admin_update_feedback_status(uuid, text, text)
TO authenticated;

ALTER FUNCTION public.get_admin_user_directory()
OWNER TO postgres;

ALTER FUNCTION public.get_admin_platform_summary()
OWNER TO postgres;

ALTER FUNCTION public.admin_set_profile_role(uuid, text)
OWNER TO postgres;

ALTER FUNCTION public.admin_authorize_teacher_by_email(text)
OWNER TO postgres;

ALTER FUNCTION public.admin_set_meeting_host_by_email(uuid, text)
OWNER TO postgres;

ALTER FUNCTION public.get_admin_meeting_directory()
OWNER TO postgres;

ALTER FUNCTION public.get_admin_feedback_directory()
OWNER TO postgres;

ALTER FUNCTION public.admin_update_feedback_status(uuid, text, text)
OWNER TO postgres;

COMMIT;
