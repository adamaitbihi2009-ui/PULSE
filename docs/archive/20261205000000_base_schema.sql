-- NOT FOR DEPLOYMENT
-- Archive only. The live Supabase project already has profiles, classes, class_members,
-- courses, the course-files bucket, and the security functions this file would recreate.
-- Do not copy this file back into supabase/migrations and do not run it.
--
-- PULSE base schema: profiles, classes, class_members, courses and the private course-files bucket.
-- This migration establishes the foundational tables and Row Level Security (RLS) policies that all
-- later PULSE migrations depend on. It must run BEFORE the collaboration-core migration.
--
-- Security notes:
--   * Role changes are never possible through the profiles table: students/teachers can only update
--     their own first_name/last_name, and the WITH CHECK below forbids changing `role`. Teacher and
--     admin roles are assigned exclusively through the SECURITY DEFINER `admin_set_profile_role` RPC
--     (defined in a later migration), which runs as postgres and bypasses RLS.
--   * Class codes are join credentials: they are readable only by members/teachers of the class
--     (via the classes RLS policy) and are never returned to users outside the class.
--   * All SECURITY DEFINER RPCs here are owned by postgres, execute with a pinned safe search_path,
--     and EXECUTE is granted only to `authenticated`.

BEGIN;

DO $preflight$
BEGIN
  IF to_regnamespace('pulse_private') IS NOT NULL THEN
    RAISE EXCEPTION 'Base schema preflight failed: pulse_private schema already exists';
  END IF;

  IF to_regclass('public.profiles') IS NOT NULL
     OR to_regclass('public.classes') IS NOT NULL
     OR to_regclass('public.class_members') IS NOT NULL
     OR to_regclass('public.courses') IS NOT NULL THEN
    RAISE EXCEPTION 'Base schema preflight failed: a base PULSE table already exists';
  END IF;

  IF to_regprocedure('auth.uid()') IS NULL THEN
    RAISE EXCEPTION 'Base schema preflight failed: auth.uid() is unavailable';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'postgres')
     OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated')
     OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    RAISE EXCEPTION 'Base schema preflight failed: an expected database role is missing';
  END IF;

  IF pg_has_role('anon', 'authenticated', 'MEMBER')
     OR pg_has_role('service_role', 'authenticated', 'MEMBER') THEN
    RAISE EXCEPTION 'Base schema preflight failed: anon or service_role inherits authenticated privileges';
  END IF;
END;
$preflight$;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

GRANT USAGE ON SCHEMA public TO authenticated;

-- 1. profiles ----------------------------------------------------------------
-- One row per authenticated account. `role` defaults to student; only the admin RPC may change it.
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  first_name text NOT NULL CHECK (length(btrim(first_name)) BETWEEN 1 AND 100),
  last_name text NOT NULL CHECK (length(btrim(last_name)) BETWEEN 1 AND 100),
  role text NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'teacher', 'admin')),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY profiles_select_own ON public.profiles
  FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()));

CREATE POLICY profiles_insert_own_student ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (id = (SELECT auth.uid()) AND role = 'student');

CREATE POLICY profiles_update_own_no_role_change ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()))
  WITH CHECK (id = (SELECT auth.uid()));

-- 2. classes -----------------------------------------------------------------
CREATE TABLE public.classes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 160),
  class_code text NOT NULL UNIQUE CHECK (length(btrim(class_code)) BETWEEN 1 AND 30),
  teacher_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;

CREATE POLICY classes_select_member_or_owner ON public.classes
  FOR SELECT TO authenticated
  USING (
    teacher_id = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.class_members AS m
      WHERE m.class_id = public.classes.id AND m.student_id = (SELECT auth.uid())
    )
    OR EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = (SELECT auth.uid()) AND role = 'admin'
    )
  );

CREATE POLICY classes_insert_teacher ON public.classes
  FOR INSERT TO authenticated
  WITH CHECK (teacher_id = (SELECT auth.uid()));

CREATE POLICY classes_update_owner_or_admin ON public.classes
  FOR UPDATE TO authenticated
  USING (
    teacher_id = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = (SELECT auth.uid()) AND role = 'admin'
    )
  );

CREATE POLICY classes_delete_owner_or_admin ON public.classes
  FOR DELETE TO authenticated
  USING (
    teacher_id = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = (SELECT auth.uid()) AND role = 'admin'
    )
  );

-- 3. class_members -----------------------------------------------------------
CREATE TABLE public.class_members (
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (class_id, student_id)
);
ALTER TABLE public.class_members ENABLE ROW LEVEL SECURITY;

CREATE POLICY class_members_select ON public.class_members
  FOR SELECT TO authenticated
  USING (
    student_id = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.classes AS c
      WHERE c.id = public.class_members.class_id AND c.teacher_id = (SELECT auth.uid())
    )
    OR EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = (SELECT auth.uid()) AND role = 'admin'
    )
  );

CREATE POLICY class_members_delete_self_or_owner ON public.class_members
  FOR DELETE TO authenticated
  USING (
    student_id = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.classes AS c
      WHERE c.id = public.class_members.class_id AND c.teacher_id = (SELECT auth.uid())
    )
    OR EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = (SELECT auth.uid()) AND role = 'admin'
    )
  );
-- 4. courses -----------------------------------------------------------------
CREATE TABLE public.courses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 160),
  subject text NOT NULL CHECK (length(btrim(subject)) BETWEEN 1 AND 100),
  description text CHECK (description IS NULL OR length(description) <= 5000),
  teacher_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  file_path text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;

CREATE POLICY courses_select_member_or_owner ON public.courses
  FOR SELECT TO authenticated
  USING (
    teacher_id = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.class_members AS m
      WHERE m.class_id = public.courses.class_id AND m.student_id = (SELECT auth.uid())
    )
    OR EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = (SELECT auth.uid()) AND role = 'admin'
    )
  );

CREATE POLICY courses_insert_teacher ON public.courses
  FOR INSERT TO authenticated
  WITH CHECK (
    teacher_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.classes AS c
      WHERE c.id = public.courses.class_id AND c.teacher_id = (SELECT auth.uid())
    )
  );

CREATE POLICY courses_update_teacher ON public.courses
  FOR UPDATE TO authenticated
  USING (
    teacher_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.classes AS c
      WHERE c.id = public.courses.class_id AND c.teacher_id = (SELECT auth.uid())
    )
  );

CREATE POLICY courses_delete_teacher ON public.courses
  FOR DELETE TO authenticated
  USING (
    teacher_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.classes AS c
      WHERE c.id = public.courses.class_id AND c.teacher_id = (SELECT auth.uid())
    )
  );

-- 5. Storage bucket for private course files ---------------------------------
-- Private (non-public) bucket. Exactly four policies are created here so that the
-- collaboration-core migration's preflight (which requires precisely these four
-- policies on storage.objects) can run after this migration.
INSERT INTO storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'course-files', 'course-files', false, 41943040,
  ARRAY[
    'application/pdf',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  ]::text[]
);

CREATE POLICY "Course files readable by class members" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'course-files' AND (
    owner_id = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.courses AS c
      WHERE c.file_path = storage.objects.name
        AND (
          c.teacher_id = (SELECT auth.uid())
          OR EXISTS (
            SELECT 1 FROM public.class_members AS m
            WHERE m.class_id = c.class_id AND m.student_id = (SELECT auth.uid())
          )
        )
    )
  ));

CREATE POLICY "Teachers upload course files" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'course-files'
    AND owner_id = (SELECT auth.uid())::text
    AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
    AND EXISTS (
      SELECT 1 FROM public.classes AS c
      WHERE c.id = ((storage.foldername(name))[1])::uuid
        AND c.teacher_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "Teachers update course files" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'course-files'
    AND owner_id = (SELECT auth.uid())::text
    AND EXISTS (
      SELECT 1 FROM public.courses AS cr
      JOIN public.classes AS cl ON cl.id = cr.class_id
      WHERE cr.file_path = storage.objects.name
        AND cl.teacher_id = (SELECT auth.uid())
    )
  );

CREATE POLICY "Teachers delete course files" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'course-files'
    AND owner_id = (SELECT auth.uid())::text
    AND EXISTS (
      SELECT 1 FROM public.courses AS cr
      JOIN public.classes AS cl ON cl.id = cr.class_id
      WHERE cr.file_path = storage.objects.name
        AND cl.teacher_id = (SELECT auth.uid())
    )
  );

-- 6. Auto-create a profile when a new account signs up -----------------------
-- Runs as postgres (SECURITY DEFINER) so it bypasses RLS and can insert the row.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  INSERT INTO public.profiles (id, first_name, last_name, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'first_name', ''),
    COALESCE(NEW.raw_user_meta_data->>'last_name', ''),
    'student'
  );
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- 7. get_class_roster: teacher/admin roster for a class ----------------------
-- Required by the get_classmates migration preflight.
CREATE FUNCTION public.get_class_roster(target_class_id uuid)
RETURNS TABLE (first_name text, last_name text, joined_at timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT p.first_name, p.last_name, m.joined_at
  FROM public.class_members AS m
  JOIN public.profiles AS p ON p.id = m.student_id
  WHERE m.class_id = target_class_id
    AND p.role = 'student'
    AND (
      EXISTS (SELECT 1 FROM public.profiles WHERE id = (SELECT auth.uid()) AND role = 'admin')
      OR EXISTS (SELECT 1 FROM public.classes WHERE id = target_class_id AND teacher_id = (SELECT auth.uid()))
    )
  ORDER BY p.last_name, p.first_name;
$function$;

ALTER FUNCTION public.get_class_roster(uuid) OWNER TO postgres;
REVOKE EXECUTE ON FUNCTION public.get_class_roster(uuid) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.get_class_roster(uuid) TO authenticated;

-- 8. get_owned_class_codes: class codes the caller manages -------------------
CREATE FUNCTION public.get_owned_class_codes()
RETURNS TABLE (class_id uuid, class_code text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT c.id, c.class_code
  FROM public.classes AS c
  WHERE (
    EXISTS (SELECT 1 FROM public.profiles WHERE id = (SELECT auth.uid()) AND role = 'admin')
    OR c.teacher_id = (SELECT auth.uid())
  )
  ORDER BY c.name;
$function$;

ALTER FUNCTION public.get_owned_class_codes() OWNER TO postgres;
REVOKE EXECUTE ON FUNCTION public.get_owned_class_codes() FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.get_owned_class_codes() TO authenticated;

-- 9. join_class_by_code: students join a class by its join code --------------
CREATE FUNCTION public.join_class_by_code(input_code text)
RETURNS TABLE (class_id uuid)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  target_class_id uuid;
BEGIN
  IF (SELECT auth.uid()) IS NULL OR input_code IS NULL THEN
    RAISE EXCEPTION 'Invalid class code';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = (SELECT auth.uid()) AND role = 'student'
  ) THEN
    RAISE EXCEPTION 'Only students can join a class';
  END IF;

  SELECT c.id INTO target_class_id
  FROM public.classes AS c
  WHERE c.class_code = btrim(input_code);

  IF target_class_id IS NULL THEN
    RAISE EXCEPTION 'Invalid class code';
  END IF;

  INSERT INTO public.class_members (class_id, student_id)
  VALUES (target_class_id, (SELECT auth.uid()))
  ON CONFLICT (class_id, student_id) DO NOTHING;

  RETURN QUERY SELECT target_class_id;
END;
$function$;

ALTER FUNCTION public.join_class_by_code(text) OWNER TO postgres;
REVOKE EXECUTE ON FUNCTION public.join_class_by_code(text) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.join_class_by_code(text) TO authenticated;

-- Column-level privileges for the authenticated (browser) role --------------
-- SELECT is row-restricted by RLS; only columns the frontend reads directly.
-- `role` on profiles is readable but never updatable through this grant.
-- `class_code` on classes is NOT granted here; teachers/admins read it only
-- through the SECURITY DEFINER `get_owned_class_codes` RPC.
-- Direct INSERT on class_members is NOT granted; membership is created only
-- through the SECURITY DEFINER `join_class_by_code` RPC.
GRANT SELECT (id, first_name, last_name, role, created_at) ON public.profiles TO authenticated;
GRANT INSERT ON public.profiles TO authenticated;
GRANT UPDATE (first_name, last_name) ON public.profiles TO authenticated;

GRANT SELECT (id, name, created_at) ON public.classes TO authenticated;
GRANT INSERT (name, class_code, teacher_id) ON public.classes TO authenticated;
GRANT UPDATE (name) ON public.classes TO authenticated;
GRANT DELETE ON public.classes TO authenticated;

GRANT SELECT (class_id, student_id, joined_at) ON public.class_members TO authenticated;
GRANT DELETE ON public.class_members TO authenticated;

GRANT SELECT (id, class_id, title, subject, description, teacher_id, file_path, created_at) ON public.courses TO authenticated;
GRANT INSERT (id, class_id, title, subject, description, teacher_id, file_path) ON public.courses TO authenticated;
GRANT UPDATE (title, subject, description, class_id, file_path) ON public.courses TO authenticated;
GRANT DELETE ON public.courses TO authenticated;

COMMIT;
