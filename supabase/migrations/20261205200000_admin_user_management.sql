-- Restricted admin directory and teacher authorization controls.
-- Apply manually only after reviewing this migration; it is not executed here.

BEGIN;

DO $preflight$
DECLARE
  postgres_can_bypass boolean;
BEGIN
  IF to_regclass('public.profiles') IS NULL
     OR to_regclass('public.classes') IS NULL
     OR to_regclass('public.courses') IS NULL
     OR to_regprocedure('auth.uid()') IS NULL
     OR NOT EXISTS (
       SELECT 1
       FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'profiles'
         AND column_name IN ('id', 'first_name', 'last_name', 'role', 'created_at')
       GROUP BY table_schema, table_name
       HAVING count(DISTINCT column_name) = 5
     ) THEN
    RAISE EXCEPTION 'Admin migration preflight failed: expected profile schema or auth.uid() is missing';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'classes' AND column_name = 'teacher_id'
  ) OR NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'courses' AND column_name = 'id'
  ) THEN
    RAISE EXCEPTION 'Admin migration preflight failed: expected class/course schema is missing';
  END IF;

  IF to_regprocedure('public.get_admin_user_directory()') IS NOT NULL
     OR to_regprocedure('public.get_admin_platform_summary()') IS NOT NULL
     OR to_regprocedure('public.admin_set_profile_role(uuid,text)') IS NOT NULL THEN
    RAISE EXCEPTION 'Admin migration preflight failed: an admin RPC already exists';
  END IF;

  SELECT coalesce(bool_or(rolsuper OR rolbypassrls), false)
  INTO postgres_can_bypass
  FROM pg_roles WHERE rolname = 'postgres';
  IF NOT postgres_can_bypass THEN
    RAISE EXCEPTION 'Admin migration preflight failed: postgres must bypass RLS for the narrowly scoped SECURITY DEFINER functions';
  END IF;
END;
$preflight$;

CREATE FUNCTION public.get_admin_user_directory()
RETURNS TABLE (
  user_id uuid,
  first_name text,
  last_name text,
  role text,
  created_at timestamptz,
  has_owned_classes boolean
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT target.id, target.first_name, target.last_name, target.role, target.created_at,
         EXISTS (SELECT 1 FROM public.classes AS owned WHERE owned.teacher_id = target.id)
  FROM public.profiles AS target
  WHERE EXISTS (
    SELECT 1 FROM public.profiles AS actor
    WHERE actor.id = (SELECT auth.uid()) AND actor.role = 'admin'
  )
  ORDER BY target.role, target.last_name, target.first_name, target.created_at;
$function$;

CREATE FUNCTION public.get_admin_platform_summary()
RETURNS TABLE (account_count bigint, class_count bigint, course_count bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT
    (SELECT count(*) FROM public.profiles),
    (SELECT count(*) FROM public.classes),
    (SELECT count(*) FROM public.courses)
  WHERE EXISTS (
    SELECT 1 FROM public.profiles AS actor
    WHERE actor.id = (SELECT auth.uid()) AND actor.role = 'admin'
  );
$function$;

CREATE FUNCTION public.admin_set_profile_role(target_user_id uuid, target_role text)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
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
       SELECT 1 FROM public.profiles AS actor
       WHERE actor.id = (SELECT auth.uid()) AND actor.role = 'admin'
     ) THEN
    RAISE EXCEPTION 'Not authorized to change this account role';
  END IF;

  IF target_role = 'student'
     AND EXISTS (SELECT 1 FROM public.classes AS owned WHERE owned.teacher_id = target_user_id) THEN
    RAISE EXCEPTION 'Transfer or close owned classes before removing teacher authorization';
  END IF;

  UPDATE public.profiles AS target
  SET role = target_role
  WHERE target.id = target_user_id
    AND target.role IN ('student', 'teacher');

  GET DIAGNOSTICS changed_rows = ROW_COUNT;
  IF changed_rows <> 1 THEN
    RAISE EXCEPTION 'The account was not found or its role cannot be changed';
  END IF;
  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_admin_user_directory() FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.get_admin_platform_summary() FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.admin_set_profile_role(uuid, text) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.get_admin_user_directory() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_admin_platform_summary() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_profile_role(uuid, text) TO authenticated;
ALTER FUNCTION public.get_admin_user_directory() OWNER TO postgres;
ALTER FUNCTION public.get_admin_platform_summary() OWNER TO postgres;
ALTER FUNCTION public.admin_set_profile_role(uuid, text) OWNER TO postgres;

COMMIT;

-- Read-only post-deployment verification (no profile rows):
-- SELECT p.oid::regprocedure, owner.rolname AS function_owner, p.prosecdef,
--        p.proconfig,
--        has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_can_execute,
--        has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_can_execute,
--        has_function_privilege('service_role', p.oid, 'EXECUTE') AS service_role_can_execute
-- FROM pg_proc AS p
-- JOIN pg_roles AS owner ON owner.oid = p.proowner
-- WHERE p.oid IN (
--   to_regprocedure('public.get_admin_user_directory()'),
--   to_regprocedure('public.get_admin_platform_summary()'),
--   to_regprocedure('public.admin_set_profile_role(uuid,text)')
-- );
