-- PULSE: student-only classmate names for a class the caller has joined.
-- Apply manually after review. This migration does not change any RLS policies.

BEGIN;

DO $preflight$
DECLARE
  postgres_can_bypass_rls boolean;
BEGIN
  IF to_regclass('public.profiles') IS NULL
     OR to_regclass('public.classes') IS NULL
     OR to_regclass('public.class_members') IS NULL THEN
    RAISE EXCEPTION 'Classmates preflight failed: a required public table is missing';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM (
      VALUES
        ('profiles', 'id'),
        ('profiles', 'first_name'),
        ('profiles', 'last_name'),
        ('profiles', 'role'),
        ('classes', 'id'),
        ('class_members', 'class_id'),
        ('class_members', 'student_id')
    ) AS required(table_name, column_name)
    WHERE NOT EXISTS (
      SELECT 1
      FROM information_schema.columns AS col
      WHERE col.table_schema = 'public'
        AND col.table_name = required.table_name
        AND col.column_name = required.column_name
    )
  ) THEN
    RAISE EXCEPTION 'Classmates preflight failed: required columns are missing';
  END IF;

  IF to_regprocedure('auth.uid()') IS NULL THEN
    RAISE EXCEPTION 'Classmates preflight failed: auth.uid() is unavailable';
  END IF;

  IF to_regprocedure('public.get_classmates(uuid)') IS NOT NULL THEN
    RAISE EXCEPTION
      'Classmates preflight failed: public.get_classmates(uuid) already exists; review it before proceeding';
  END IF;

  IF to_regprocedure('public.get_class_roster(uuid)') IS NULL THEN
    RAISE EXCEPTION
      'Classmates preflight failed: the existing teacher roster RPC is missing';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'postgres')
     OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated')
     OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    RAISE EXCEPTION 'Classmates preflight failed: an expected database role is missing';
  END IF;

  IF pg_has_role('anon', 'authenticated', 'MEMBER')
     OR pg_has_role('service_role', 'authenticated', 'MEMBER') THEN
    RAISE EXCEPTION
      'Classmates preflight failed: anon or service_role inherits authenticated privileges';
  END IF;

  SELECT coalesce(bool_or(rolsuper OR rolbypassrls), false)
  INTO postgres_can_bypass_rls
  FROM pg_roles
  WHERE rolname = 'postgres';

  IF NOT postgres_can_bypass_rls THEN
    RAISE EXCEPTION
      'Classmates preflight failed: postgres must bypass RLS for the narrowly scoped definer function';
  END IF;

  IF NOT has_table_privilege('postgres', 'public.profiles', 'SELECT')
     OR NOT has_table_privilege('postgres', 'public.classes', 'SELECT')
     OR NOT has_table_privilege('postgres', 'public.class_members', 'SELECT') THEN
    RAISE EXCEPTION
      'Classmates preflight failed: postgres lacks SELECT on a required table';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_class AS rel
    WHERE rel.oid IN (
      to_regclass('public.profiles'),
      to_regclass('public.classes'),
      to_regclass('public.class_members')
    )
      AND NOT rel.relrowsecurity
  ) THEN
    RAISE EXCEPTION
      'Classmates preflight failed: RLS must remain enabled on all source tables';
  END IF;
END;
$preflight$;

CREATE FUNCTION public.get_classmates(target_class_id uuid)
RETURNS TABLE (
  first_name text,
  last_name text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT
    classmate.first_name,
    classmate.last_name
  FROM public.class_members AS classmate_membership
  JOIN public.profiles AS classmate
    ON classmate.id = classmate_membership.student_id
  WHERE classmate_membership.class_id = target_class_id
    AND classmate.role = 'student'
    AND classmate_membership.student_id <> (SELECT auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.profiles AS caller_profile
      WHERE caller_profile.id = (SELECT auth.uid())
        AND caller_profile.role = 'student'
    )
    AND EXISTS (
      SELECT 1
      FROM public.class_members AS caller_membership
      WHERE caller_membership.class_id = target_class_id
        AND caller_membership.student_id = (SELECT auth.uid())
    )
  ORDER BY classmate.last_name, classmate.first_name;
$function$;

ALTER FUNCTION public.get_classmates(uuid) OWNER TO postgres;

REVOKE EXECUTE
ON FUNCTION public.get_classmates(uuid)
FROM PUBLIC, anon, service_role;

GRANT EXECUTE
ON FUNCTION public.get_classmates(uuid)
TO authenticated;

COMMIT;

-- Read-only post-deployment verification (does not return classmate records):
-- SELECT p.oid::regprocedure AS signature,
--        r.rolname AS owner,
--        p.prosecdef AS security_definer,
--        p.proconfig AS function_settings,
--        pg_get_function_result(p.oid) AS result_type
-- FROM pg_proc AS p
-- JOIN pg_roles AS r ON r.oid = p.proowner
-- WHERE p.oid = to_regprocedure('public.get_classmates(uuid)');
--
-- SELECT CASE WHEN acl.grantee = 0 THEN 'PUBLIC'
--             ELSE pg_get_userbyid(acl.grantee) END AS grantee,
--        acl.privilege_type,
--        acl.is_grantable
-- FROM pg_proc AS p
-- CROSS JOIN LATERAL aclexplode(
--   coalesce(p.proacl, acldefault('f', p.proowner))
-- ) AS acl
-- WHERE p.oid = to_regprocedure('public.get_classmates(uuid)')
-- ORDER BY grantee, acl.privilege_type;
--
-- Optional rollback, only after confirming no application depends on this RPC:
-- DROP FUNCTION IF EXISTS public.get_classmates(uuid);
