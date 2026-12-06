-- Private student Massar codes.
-- Apply manually after review. This does not return or log any Massar code.
-- The column is readable only when an existing profiles SELECT policy is limited
-- to the caller's own row. A broader SELECT policy aborts this migration.

BEGIN;

DO $preflight$
DECLARE
  postgres_can_bypass boolean;
BEGIN
  IF to_regclass('public.profiles') IS NULL
     OR to_regprocedure('auth.uid()') IS NULL THEN
    RAISE EXCEPTION 'Massar preflight failed: profiles or auth.uid() is missing';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'massar_code'
  ) OR to_regprocedure('public.set_own_massar_code(text)') IS NOT NULL
     OR to_regprocedure('public.get_own_massar_code()') IS NOT NULL THEN
    RAISE EXCEPTION 'Massar preflight failed: the private Massar column or RPC already exists';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_class
    WHERE oid = to_regclass('public.profiles') AND relrowsecurity
  ) THEN
    RAISE EXCEPTION 'Massar preflight failed: RLS must stay enabled on profiles';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'profiles' AND cmd = 'SELECT'
      AND (
        qual IS NULL
        OR (
          qual !~* 'id[[:space:]]*=[[:space:]]*\(?[[:space:]]*SELECT[[:space:]]+auth\.uid'
          AND qual !~* 'id[[:space:]]*=[[:space:]]*auth\.uid'
        )
      )
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'profiles' AND cmd = 'SELECT'
  ) THEN
    RAISE EXCEPTION 'Massar preflight failed: every profiles SELECT policy must be limited to the caller''s own row';
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'profiles' AND cmd = 'UPDATE'
      AND (
        qual IS NULL
        OR with_check IS NULL
        OR (
          qual !~* 'auth\.uid' OR with_check !~* 'auth\.uid'
        )
      )
  ) THEN
    RAISE EXCEPTION 'Massar preflight failed: profiles UPDATE policies must stay limited to the caller';
  END IF;

  SELECT coalesce(bool_or(rolsuper OR rolbypassrls), false)
  INTO postgres_can_bypass
  FROM pg_roles WHERE rolname = 'postgres';
  IF NOT postgres_can_bypass THEN
    RAISE EXCEPTION 'Massar preflight failed: postgres must bypass RLS for the owner-only RPC';
  END IF;
END;
$preflight$;

ALTER TABLE public.profiles
  ADD COLUMN massar_code text
  CHECK (massar_code IS NULL OR massar_code ~ '^[A-Z0-9]{5,16}$');

CREATE UNIQUE INDEX profiles_massar_code_unique
  ON public.profiles (massar_code)
  WHERE massar_code IS NOT NULL;

CREATE FUNCTION public.protect_own_massar_code()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF NEW.massar_code IS NOT DISTINCT FROM OLD.massar_code THEN
    RETURN NEW;
  END IF;

  IF (SELECT auth.uid()) IS DISTINCT FROM NEW.id
     OR NOT EXISTS (
       SELECT 1 FROM public.profiles AS owner
       WHERE owner.id = NEW.id AND owner.role = 'student'
     ) THEN
    RAISE EXCEPTION 'Massar code cannot be changed for this account';
  END IF;

  IF NEW.massar_code IS NOT NULL AND NEW.massar_code !~ '^[A-Z0-9]{5,16}$' THEN
    RAISE EXCEPTION 'Invalid Massar code';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER profiles_protect_massar_code
BEFORE UPDATE OF massar_code ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.protect_own_massar_code();

CREATE FUNCTION public.set_own_massar_code(target_code text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  normalized text;
BEGIN
  IF (SELECT auth.uid()) IS NULL OR target_code IS NULL THEN
    RAISE EXCEPTION 'Invalid Massar code';
  END IF;

  normalized := upper(btrim(target_code));
  IF normalized !~ '^[A-Z0-9]{5,16}$' THEN
    RAISE EXCEPTION 'Invalid Massar code';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.profiles AS student
    WHERE student.id = (SELECT auth.uid()) AND student.role = 'student'
  ) THEN
    RAISE EXCEPTION 'Only a student can save a Massar code';
  END IF;

  UPDATE public.profiles
  SET massar_code = normalized
  WHERE id = (SELECT auth.uid());

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile was not found';
  END IF;
  RETURN true;
EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'This Massar code is already in use';
END;
$function$;

CREATE FUNCTION public.get_own_massar_code()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT student.massar_code
  FROM public.profiles AS student
  WHERE student.id = (SELECT auth.uid())
    AND student.role = 'student';
$function$;

REVOKE ALL ON FUNCTION public.protect_own_massar_code() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.set_own_massar_code(text) FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.get_own_massar_code() FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.set_own_massar_code(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_own_massar_code() TO authenticated;
ALTER FUNCTION public.protect_own_massar_code() OWNER TO postgres;
ALTER FUNCTION public.set_own_massar_code(text) OWNER TO postgres;
ALTER FUNCTION public.get_own_massar_code() OWNER TO postgres;

COMMIT;

-- Read-only verification (does not return Massar codes):
-- SELECT column_name FROM information_schema.columns
-- WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'massar_code';
-- SELECT p.oid::regprocedure, r.rolname, p.prosecdef, p.proconfig
-- FROM pg_proc AS p JOIN pg_roles AS r ON r.oid = p.proowner
-- WHERE p.oid IN (
--   to_regprocedure('public.set_own_massar_code(text)'),
--   to_regprocedure('public.get_own_massar_code()')
-- );
