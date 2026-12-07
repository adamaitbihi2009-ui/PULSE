-- PULSE core collaboration tables: polls, assessments, meetings, activity, notifications.
-- Apply manually after reviewing this migration. It does not alter existing RLS policies.

BEGIN;

DO $preflight$
DECLARE
  postgres_can_bypass_rls boolean;
BEGIN
  IF to_regclass('public.profiles') IS NULL
     OR to_regclass('public.classes') IS NULL
     OR to_regclass('public.class_members') IS NULL
     OR to_regclass('public.courses') IS NULL THEN
    RAISE EXCEPTION 'PULSE core preflight failed: an existing PULSE table is missing';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM (
      VALUES
        ('profiles', 'id'), ('profiles', 'role'),
        ('classes', 'id'), ('classes', 'teacher_id'),
        ('class_members', 'class_id'), ('class_members', 'student_id'),
        ('courses', 'id'), ('courses', 'class_id'), ('courses', 'title'), ('courses', 'teacher_id')
    ) AS required(table_name, column_name)
    WHERE NOT EXISTS (
      SELECT 1
      FROM information_schema.columns AS col
      WHERE col.table_schema = 'public'
        AND col.table_name = required.table_name
        AND col.column_name = required.column_name
    )
  ) THEN
    RAISE EXCEPTION 'PULSE core preflight failed: required existing columns are missing';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM pg_class AS rel
    WHERE rel.oid IN (
      to_regclass('public.profiles'),
      to_regclass('public.classes'),
      to_regclass('public.class_members'),
      to_regclass('public.courses')
    )
      AND NOT rel.relrowsecurity
  ) THEN
    RAISE EXCEPTION 'PULSE core preflight failed: RLS must be enabled on existing PULSE tables';
  END IF;

  IF to_regprocedure('auth.uid()') IS NULL THEN
    RAISE EXCEPTION 'PULSE core preflight failed: auth.uid() is unavailable';
  END IF;

  IF to_regclass('storage.buckets') IS NULL
     OR to_regclass('storage.objects') IS NULL
     OR to_regprocedure('storage.foldername(text)') IS NULL
     OR NOT EXISTS (
       SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'storage' AND table_name = 'objects' AND column_name = 'owner_id'
     ) THEN
    RAISE EXCEPTION 'PULSE core preflight failed: required private Storage metadata is unavailable';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_class AS relation
    WHERE relation.oid = to_regclass('storage.objects') AND relation.relrowsecurity
  ) OR (SELECT count(*) FROM pg_policies
        WHERE schemaname = 'storage' AND tablename = 'objects') <> 4
     OR EXISTS (
       SELECT 1
       FROM (
         VALUES
           ('Course files readable by class members', 'SELECT'),
           ('Teachers delete course files', 'DELETE'),
           ('Teachers update course files', 'UPDATE'),
           ('Teachers upload course files', 'INSERT')
       ) AS expected(policy_name, policy_command)
       WHERE NOT EXISTS (
         SELECT 1 FROM pg_policies AS policy
         WHERE policy.schemaname = 'storage'
           AND policy.tablename = 'objects'
           AND policy.policyname::text = expected.policy_name
           AND policy.cmd = expected.policy_command
           AND policy.permissive = 'PERMISSIVE'
           AND policy.roles::text = '{authenticated}'
           AND (coalesce(policy.qual, '') || coalesce(policy.with_check, '')) ILIKE '%bucket_id%'
           AND (coalesce(policy.qual, '') || coalesce(policy.with_check, '')) ILIKE '%course-files%'
       )
     ) THEN
    RAISE EXCEPTION 'PULSE core preflight failed: existing Storage policies must remain RLS-enabled and bucket-scoped to course-files';
  END IF;

  IF EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'meeting-chat-files')
     OR EXISTS (
       SELECT 1 FROM pg_policies
       WHERE schemaname = 'storage'
         AND policyname IN ('pulse_meeting_chat_files_select', 'pulse_meeting_chat_files_insert', 'pulse_meeting_chat_files_delete_orphan')
     ) THEN
    RAISE EXCEPTION 'PULSE core preflight failed: the meeting chat bucket or policy names already exist';
  END IF;

  IF to_regclass('public.class_polls') IS NOT NULL
     OR to_regclass('public.poll_options') IS NOT NULL
     OR to_regclass('public.poll_votes') IS NOT NULL
     OR to_regclass('public.poll_results') IS NOT NULL
     OR to_regclass('public.class_evaluations') IS NOT NULL
     OR to_regclass('public.evaluation_criteria') IS NOT NULL
     OR to_regclass('public.student_assessments') IS NOT NULL
     OR to_regclass('public.student_grades') IS NOT NULL
     OR to_regclass('public.teacher_grade_notes') IS NOT NULL
     OR to_regclass('public.class_meetings') IS NOT NULL
     OR to_regclass('public.meeting_attendance') IS NOT NULL
     OR to_regclass('public.meeting_attendance_sessions') IS NOT NULL
     OR to_regclass('public.meeting_chat_messages') IS NOT NULL
     OR to_regclass('public.meeting_chat_authors') IS NOT NULL
     OR to_regclass('public.meeting_chat_reports') IS NOT NULL
     OR to_regclass('public.notifications') IS NOT NULL
     OR to_regclass('public.activity_events') IS NOT NULL THEN
    RAISE EXCEPTION 'PULSE core preflight failed: a new-module table already exists; review before proceeding';
  END IF;

  IF to_regprocedure('public.create_class_poll(uuid,text,text,text,boolean,text[])') IS NOT NULL
     OR to_regprocedure('public.create_class_evaluation(uuid,text,text,boolean,text[],numeric[],numeric[])') IS NOT NULL
     OR to_regprocedure('public.get_evaluation_peers(uuid)') IS NOT NULL
     OR to_regprocedure('public.get_grade_targets(uuid)') IS NOT NULL
     OR to_regprocedure('public.create_student_grade(uuid,uuid,uuid,text,numeric,numeric,text,boolean)') IS NOT NULL
     OR to_regprocedure('public.get_poll_results(uuid)') IS NOT NULL
     OR to_regprocedure('public.record_meeting_join(uuid)') IS NOT NULL
     OR to_regprocedure('public.record_meeting_leave(uuid)') IS NOT NULL
     OR to_regprocedure('public.is_meeting_attending(uuid)') IS NOT NULL
     OR to_regprocedure('public.get_meeting_attendance(uuid)') IS NOT NULL
     OR to_regprocedure('public.get_meeting_chat(uuid)') IS NOT NULL
     OR to_regprocedure('public.send_meeting_chat_message(uuid,text)') IS NOT NULL
     OR to_regprocedure('public.send_meeting_chat_attachment(uuid,text,text,text,integer)') IS NOT NULL
     OR to_regprocedure('public.get_meeting_media_context(uuid)') IS NOT NULL
     OR to_regprocedure('public.set_meeting_status(uuid,text)') IS NOT NULL
     OR to_regprocedure('public.report_meeting_chat_message(uuid,text)') IS NOT NULL THEN
    RAISE EXCEPTION 'PULSE core preflight failed: a new-module function already exists; review before proceeding';
  END IF;

  IF to_regnamespace('pulse_private') IS NOT NULL THEN
    RAISE EXCEPTION 'PULSE core preflight failed: pulse_private already exists; review it before proceeding';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'postgres')
     OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
     OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated')
     OR NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    RAISE EXCEPTION 'PULSE core preflight failed: an expected database role is missing';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    RAISE EXCEPTION 'PULSE core preflight failed: supabase_realtime publication is missing';
  END IF;

  IF pg_has_role('anon', 'authenticated', 'MEMBER')
     OR pg_has_role('service_role', 'authenticated', 'MEMBER') THEN
    RAISE EXCEPTION 'PULSE core preflight failed: anon or service_role inherits authenticated privileges';
  END IF;

  SELECT coalesce(bool_or(rolsuper OR rolbypassrls), false)
  INTO postgres_can_bypass_rls
  FROM pg_roles
  WHERE rolname = 'postgres';

  IF NOT postgres_can_bypass_rls
     OR NOT has_table_privilege('postgres', 'public.profiles', 'SELECT')
     OR NOT has_table_privilege('postgres', 'public.classes', 'SELECT')
     OR NOT has_table_privilege('postgres', 'public.class_members', 'SELECT')
     OR NOT has_table_privilege('postgres', 'public.courses', 'SELECT') THEN
    RAISE EXCEPTION 'PULSE core preflight failed: postgres must be able to read source tables and bypass RLS';
  END IF;
END;
$preflight$;

CREATE SCHEMA pulse_private AUTHORIZATION postgres;
REVOKE ALL ON SCHEMA pulse_private FROM PUBLIC, anon, service_role;
GRANT USAGE ON SCHEMA pulse_private TO authenticated;

INSERT INTO storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'meeting-chat-files', 'meeting-chat-files', false, 10485760,
  ARRAY[
    'application/pdf',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  ]::text[]
);

CREATE TABLE public.class_polls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 160),
  question text NOT NULL CHECK (length(btrim(question)) BETWEEN 1 AND 2000),
  description text CHECK (description IS NULL OR length(description) <= 5000),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'open', 'closed')),
  hide_results_until_closed boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  closed_at timestamptz,
  UNIQUE (id, class_id),
  CHECK (closed_at IS NULL OR started_at IS NOT NULL)
);

CREATE TABLE public.poll_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id uuid NOT NULL REFERENCES public.class_polls(id) ON DELETE CASCADE,
  label text NOT NULL CHECK (length(btrim(label)) BETWEEN 1 AND 500),
  position integer NOT NULL CHECK (position >= 0),
  UNIQUE (poll_id, id),
  UNIQUE (poll_id, position)
);

CREATE TABLE public.poll_votes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  poll_id uuid NOT NULL,
  option_id uuid NOT NULL,
  student_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (poll_id, student_id),
  FOREIGN KEY (poll_id) REFERENCES public.class_polls(id) ON DELETE CASCADE,
  FOREIGN KEY (poll_id, option_id) REFERENCES public.poll_options(poll_id, id) ON DELETE CASCADE
);

CREATE TABLE public.poll_results (
  poll_id uuid NOT NULL,
  option_id uuid NOT NULL,
  vote_count bigint NOT NULL DEFAULT 0 CHECK (vote_count >= 0),
  PRIMARY KEY (poll_id, option_id),
  FOREIGN KEY (poll_id, option_id) REFERENCES public.poll_options(poll_id, id) ON DELETE CASCADE
);

CREATE TABLE public.class_evaluations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 160),
  description text CHECK (description IS NULL OR length(description) <= 5000),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'open', 'closed')),
  allow_peer_assessment boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  opened_at timestamptz,
  closed_at timestamptz,
  UNIQUE (id, class_id),
  CHECK (closed_at IS NULL OR opened_at IS NOT NULL)
);

CREATE TABLE public.evaluation_criteria (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  evaluation_id uuid NOT NULL REFERENCES public.class_evaluations(id) ON DELETE CASCADE,
  label text NOT NULL CHECK (length(btrim(label)) BETWEEN 1 AND 300),
  max_score numeric(7,2) NOT NULL CHECK (max_score > 0 AND max_score <= 10000),
  weight numeric(7,2) NOT NULL DEFAULT 1 CHECK (weight > 0 AND weight <= 10000),
  position integer NOT NULL CHECK (position >= 0),
  UNIQUE (evaluation_id, id),
  UNIQUE (evaluation_id, position)
);

CREATE TABLE public.student_assessments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  evaluation_id uuid NOT NULL,
  criterion_id uuid NOT NULL,
  assessed_student_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  evaluator_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  score numeric(7,2) NOT NULL CHECK (score >= 0),
  comment text CHECK (comment IS NULL OR length(comment) <= 3000),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (evaluation_id, criterion_id, assessed_student_id, evaluator_id),
  FOREIGN KEY (evaluation_id, criterion_id) REFERENCES public.evaluation_criteria(evaluation_id, id) ON DELETE CASCADE,
  CHECK (assessed_student_id <> evaluator_id)
);

CREATE TABLE public.student_grades (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  evaluation_id uuid REFERENCES public.class_evaluations(id) ON DELETE SET NULL,
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 200),
  score numeric(7,2) NOT NULL CHECK (score >= 0),
  max_score numeric(7,2) NOT NULL CHECK (max_score > 0 AND max_score <= 10000),
  graded_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  released_at timestamptz,
  CHECK (score <= max_score)
);

CREATE TABLE public.teacher_grade_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  grade_id uuid NOT NULL UNIQUE REFERENCES public.student_grades(id) ON DELETE CASCADE,
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  teacher_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  note text NOT NULL CHECK (length(note) <= 5000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.class_meetings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  teacher_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 160),
  description text CHECK (description IS NULL OR length(description) <= 5000),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'live', 'ended', 'cancelled')),
  room_name text NOT NULL UNIQUE DEFAULT gen_random_uuid()::text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at)
);

CREATE TABLE public.meeting_attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id uuid NOT NULL REFERENCES public.class_meetings(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  left_at timestamptz,
  UNIQUE (meeting_id, user_id),
  CHECK (left_at IS NULL OR left_at >= joined_at)
);

-- Preserve each join/leave interval; meeting_attendance remains the current-state lookup.
CREATE TABLE public.meeting_attendance_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id uuid NOT NULL REFERENCES public.class_meetings(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  left_at timestamptz,
  CHECK (left_at IS NULL OR left_at >= joined_at)
);

CREATE TABLE public.meeting_chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id uuid NOT NULL REFERENCES public.class_meetings(id) ON DELETE CASCADE,
  message text NOT NULL CHECK (length(btrim(message)) BETWEEN 1 AND 2000),
  attachment_path text UNIQUE,
  attachment_name text CHECK (attachment_name IS NULL OR length(attachment_name) BETWEEN 1 AND 255),
  attachment_mime_type text CHECK (attachment_mime_type IS NULL OR attachment_mime_type IN ('application/pdf', 'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation')),
  attachment_size integer CHECK (attachment_size IS NULL OR attachment_size BETWEEN 1 AND 10485760),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((attachment_path IS NULL AND attachment_name IS NULL AND attachment_mime_type IS NULL AND attachment_size IS NULL)
      OR (attachment_path IS NOT NULL AND attachment_name IS NOT NULL AND attachment_mime_type IS NOT NULL AND attachment_size IS NOT NULL)),
  UNIQUE (meeting_id, id)
);

CREATE TABLE public.meeting_chat_authors (
  message_id uuid PRIMARY KEY,
  meeting_id uuid NOT NULL,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  FOREIGN KEY (meeting_id, message_id) REFERENCES public.meeting_chat_messages(meeting_id, id) ON DELETE CASCADE
);

CREATE TABLE public.meeting_chat_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid NOT NULL,
  meeting_id uuid NOT NULL,
  reporter_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 1 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  UNIQUE (message_id, reporter_id),
  FOREIGN KEY (meeting_id, message_id) REFERENCES public.meeting_chat_messages(meeting_id, id) ON DELETE CASCADE
);

CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_type text NOT NULL CHECK (event_type IN ('course_created', 'poll_opened', 'vote_cast', 'evaluation_opened', 'peer_assessment_submitted', 'meeting_scheduled', 'grade_released')),
  title text NOT NULL CHECK (length(title) <= 200),
  body text NOT NULL CHECK (length(body) <= 1000),
  href text NOT NULL CHECK (href LIKE '/%'),
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz
);

CREATE TABLE public.activity_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  event_type text NOT NULL CHECK (event_type IN ('course_created', 'poll_opened', 'vote_cast', 'evaluation_opened', 'peer_assessment_submitted', 'meeting_scheduled', 'grade_released')),
  title text NOT NULL CHECK (length(title) <= 200),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX class_polls_class_created_idx ON public.class_polls(class_id, created_at DESC);
CREATE INDEX class_polls_created_by_idx ON public.class_polls(created_by);
CREATE INDEX poll_votes_option_poll_idx ON public.poll_votes(poll_id, option_id);
CREATE INDEX poll_votes_student_idx ON public.poll_votes(student_id);
CREATE INDEX class_evaluations_class_created_idx ON public.class_evaluations(class_id, created_at DESC);
CREATE INDEX class_evaluations_created_by_idx ON public.class_evaluations(created_by);
CREATE INDEX student_assessments_evaluator_idx ON public.student_assessments(evaluator_id, created_at DESC);
CREATE INDEX student_assessments_assessed_idx ON public.student_assessments(assessed_student_id, evaluation_id);
CREATE INDEX student_grades_student_release_idx ON public.student_grades(student_id, released_at, created_at DESC);
CREATE INDEX student_grades_class_created_idx ON public.student_grades(class_id, created_at DESC);
CREATE INDEX student_grades_evaluation_idx ON public.student_grades(evaluation_id) WHERE evaluation_id IS NOT NULL;
CREATE INDEX teacher_grade_notes_class_idx ON public.teacher_grade_notes(class_id, created_at DESC);
CREATE INDEX teacher_grade_notes_teacher_idx ON public.teacher_grade_notes(teacher_id);
CREATE INDEX class_meetings_class_starts_idx ON public.class_meetings(class_id, starts_at);
CREATE INDEX class_meetings_teacher_idx ON public.class_meetings(teacher_id);
CREATE INDEX meeting_attendance_user_idx ON public.meeting_attendance(user_id, joined_at DESC);
CREATE INDEX meeting_attendance_sessions_meeting_joined_idx ON public.meeting_attendance_sessions(meeting_id, joined_at DESC);
CREATE INDEX meeting_attendance_sessions_user_idx ON public.meeting_attendance_sessions(user_id, joined_at DESC);
CREATE UNIQUE INDEX meeting_attendance_sessions_one_open_idx ON public.meeting_attendance_sessions(meeting_id, user_id) WHERE left_at IS NULL;
CREATE INDEX meeting_chat_messages_room_created_idx ON public.meeting_chat_messages(meeting_id, created_at);
CREATE INDEX meeting_chat_authors_room_message_idx ON public.meeting_chat_authors(meeting_id, message_id);
CREATE INDEX meeting_chat_authors_user_room_message_idx ON public.meeting_chat_authors(user_id, meeting_id, message_id);
CREATE INDEX meeting_chat_reports_room_created_idx ON public.meeting_chat_reports(meeting_id, created_at DESC);
CREATE INDEX meeting_chat_reports_room_message_idx ON public.meeting_chat_reports(meeting_id, message_id);
CREATE INDEX meeting_chat_reports_reporter_idx ON public.meeting_chat_reports(reporter_id);
CREATE INDEX notifications_user_created_idx ON public.notifications(user_id, created_at DESC);
CREATE INDEX activity_events_class_created_idx ON public.activity_events(class_id, created_at DESC);
CREATE INDEX activity_events_actor_idx ON public.activity_events(actor_id) WHERE actor_id IS NOT NULL;

ALTER TABLE public.class_polls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.poll_options ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.poll_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.poll_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evaluation_criteria ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_grades ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teacher_grade_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_meetings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meeting_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meeting_attendance_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meeting_chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meeting_chat_authors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meeting_chat_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_events ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION pulse_private.can_view_class(target_class_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles AS actor
    WHERE actor.id = (SELECT auth.uid())
      AND (
        actor.role = 'admin'
        OR (actor.role = 'teacher' AND EXISTS (
          SELECT 1 FROM public.classes AS class
          WHERE class.id = target_class_id AND class.teacher_id = (SELECT auth.uid())
        ))
        OR (actor.role = 'student' AND EXISTS (
          SELECT 1 FROM public.class_members AS membership
          WHERE membership.class_id = target_class_id
            AND membership.student_id = (SELECT auth.uid())
        ))
      )
  );
$function$;

 CREATE FUNCTION pulse_private.can_manage_class(target_class_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles AS actor
    WHERE actor.id = (SELECT auth.uid())
      AND (
        actor.role = 'admin'
        OR (actor.role = 'teacher' AND EXISTS (
          SELECT 1 FROM public.classes AS class
          WHERE class.id = target_class_id AND class.teacher_id = (SELECT auth.uid())
        ))
      )
  );
$function$;

CREATE FUNCTION public.create_class_poll(
  target_class_id uuid,
  target_title text,
  target_question text,
  target_description text,
  target_hide_results boolean,
  target_option_labels text[]
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  new_poll_id uuid;
BEGIN
  IF (SELECT auth.uid()) IS NULL
     OR NOT pulse_private.can_manage_class(target_class_id) THEN
    RAISE EXCEPTION 'Not authorized to create a poll for this class';
  END IF;

  IF target_option_labels IS NULL
     OR cardinality(target_option_labels) < 2
     OR cardinality(target_option_labels) > 12
     OR EXISTS (
       SELECT 1 FROM unnest(target_option_labels) AS labels(option_label)
       WHERE length(btrim(option_label)) NOT BETWEEN 1 AND 500
     ) THEN
    RAISE EXCEPTION 'A poll must have between two and twelve valid options';
  END IF;

  INSERT INTO public.class_polls (
    class_id, created_by, title, question, description, status, hide_results_until_closed
  ) VALUES (
    target_class_id, (SELECT auth.uid()), target_title, target_question,
    nullif(btrim(target_description), ''), 'draft', target_hide_results
  ) RETURNING id INTO new_poll_id;

  INSERT INTO public.poll_options (poll_id, label, position)
  SELECT new_poll_id, btrim(option_label), ordinal::integer - 1
  FROM unnest(target_option_labels) WITH ORDINALITY AS options(option_label, ordinal);

  RETURN new_poll_id;
END;
$function$;

CREATE FUNCTION public.create_class_evaluation(
  target_class_id uuid,
  target_title text,
  target_description text,
  target_allow_peer_assessment boolean,
  target_criteria_labels text[],
  target_max_scores numeric[],
  target_weights numeric[]
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  new_evaluation_id uuid;
BEGIN
  IF (SELECT auth.uid()) IS NULL
     OR NOT pulse_private.can_manage_class(target_class_id) THEN
    RAISE EXCEPTION 'Not authorized to create an evaluation for this class';
  END IF;

  IF target_criteria_labels IS NULL OR target_max_scores IS NULL OR target_weights IS NULL
     OR cardinality(target_criteria_labels) < 1
     OR cardinality(target_criteria_labels) > 20
     OR cardinality(target_criteria_labels) <> cardinality(target_max_scores)
     OR cardinality(target_criteria_labels) <> cardinality(target_weights)
     OR EXISTS (
       SELECT 1
       FROM unnest(target_criteria_labels, target_max_scores, target_weights)
         AS rubric(label, max_score, weight)
       WHERE length(btrim(rubric.label)) NOT BETWEEN 1 AND 300
          OR rubric.max_score <= 0 OR rubric.max_score > 10000
          OR rubric.weight <= 0 OR rubric.weight > 10000
     ) THEN
    RAISE EXCEPTION 'Evaluation criteria are invalid';
  END IF;

  INSERT INTO public.class_evaluations (
    class_id, created_by, title, description, allow_peer_assessment, status
  ) VALUES (
    target_class_id, (SELECT auth.uid()), target_title,
    nullif(btrim(target_description), ''), target_allow_peer_assessment, 'draft'
  ) RETURNING id INTO new_evaluation_id;

  INSERT INTO public.evaluation_criteria (evaluation_id, label, max_score, weight, position)
  SELECT new_evaluation_id, btrim(rubric.label), rubric.max_score, rubric.weight,
         rubric.ordinality::integer - 1
  FROM unnest(target_criteria_labels, target_max_scores, target_weights)
    WITH ORDINALITY AS rubric(label, max_score, weight, ordinality);

  RETURN new_evaluation_id;
END;
$function$;

CREATE FUNCTION public.get_evaluation_peers(target_evaluation_id uuid)
RETURNS TABLE (student_id uuid, first_name text, last_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT peer.id, peer.first_name, peer.last_name
  FROM public.class_evaluations AS evaluation
  JOIN public.profiles AS caller
    ON caller.id = (SELECT auth.uid()) AND caller.role = 'student'
  JOIN public.class_members AS caller_membership
    ON caller_membership.class_id = evaluation.class_id
   AND caller_membership.student_id = caller.id
  JOIN public.class_members AS peer_membership
    ON peer_membership.class_id = evaluation.class_id
  JOIN public.profiles AS peer
    ON peer.id = peer_membership.student_id AND peer.role = 'student'
  WHERE evaluation.id = target_evaluation_id
    AND evaluation.status = 'open'
    AND evaluation.allow_peer_assessment
    AND peer.id <> caller.id
  ORDER BY peer.last_name, peer.first_name;
$function$;

CREATE FUNCTION public.get_grade_targets(target_class_id uuid)
RETURNS TABLE (student_id uuid, first_name text, last_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT student.id, student.first_name, student.last_name
  FROM public.class_members AS membership
  JOIN public.profiles AS student
    ON student.id = membership.student_id AND student.role = 'student'
  WHERE membership.class_id = target_class_id
    AND pulse_private.can_manage_class(target_class_id)
  ORDER BY student.last_name, student.first_name;
$function$;

CREATE FUNCTION public.create_student_grade(
  target_class_id uuid,
  target_student_id uuid,
  target_evaluation_id uuid,
  target_title text,
  target_score numeric,
  target_max_score numeric,
  target_teacher_note text,
  target_release boolean
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  new_grade_id uuid;
BEGIN
  IF (SELECT auth.uid()) IS NULL
     OR NOT pulse_private.can_grade_student(target_class_id, target_student_id, target_evaluation_id) THEN
    RAISE EXCEPTION 'Not authorized to grade this student';
  END IF;

  INSERT INTO public.student_grades (
    class_id, student_id, evaluation_id, title, score, max_score, graded_by, released_at
  ) VALUES (
    target_class_id, target_student_id, target_evaluation_id, target_title,
    target_score, target_max_score, (SELECT auth.uid()),
    CASE WHEN target_release THEN now() ELSE NULL END
  ) RETURNING id INTO new_grade_id;

  IF nullif(btrim(target_teacher_note), '') IS NOT NULL THEN
    INSERT INTO public.teacher_grade_notes(grade_id, class_id, teacher_id, note)
    VALUES (new_grade_id, target_class_id, (SELECT auth.uid()), target_teacher_note);
  END IF;
  RETURN new_grade_id;
END;
$function$;

CREATE FUNCTION pulse_private.can_view_poll(target_poll_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.class_polls AS poll
    WHERE poll.id = target_poll_id
      AND (
        pulse_private.can_manage_class(poll.class_id)
        OR (poll.status <> 'draft' AND pulse_private.can_view_class(poll.class_id))
      )
  );
$function$;

CREATE FUNCTION pulse_private.can_manage_poll(target_poll_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.class_polls AS poll
    WHERE poll.id = target_poll_id AND pulse_private.can_manage_class(poll.class_id)
  );
$function$;

CREATE FUNCTION pulse_private.can_edit_poll(target_poll_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.class_polls AS poll
    WHERE poll.id = target_poll_id AND poll.status = 'draft'
      AND pulse_private.can_manage_class(poll.class_id)
  );
$function$;

CREATE FUNCTION pulse_private.can_view_poll_results(target_poll_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.class_polls AS poll
    WHERE poll.id = target_poll_id
      AND (
        pulse_private.can_manage_class(poll.class_id)
        OR (
          pulse_private.can_view_class(poll.class_id)
          AND poll.status <> 'draft'
          AND (poll.status = 'closed' OR NOT poll.hide_results_until_closed)
        )
      )
  );
$function$;

CREATE FUNCTION pulse_private.can_cast_poll_vote(target_poll_id uuid, target_option_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.class_polls AS poll
    JOIN public.profiles AS actor ON actor.id = (SELECT auth.uid())
    JOIN public.class_members AS membership
      ON membership.class_id = poll.class_id
     AND membership.student_id = actor.id
    JOIN public.poll_options AS option_row
      ON option_row.poll_id = poll.id AND option_row.id = target_option_id
    WHERE poll.id = target_poll_id
      AND poll.status = 'open'
      AND actor.role = 'student'
  );
$function$;

CREATE FUNCTION pulse_private.can_view_evaluation(target_evaluation_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.class_evaluations AS evaluation
    WHERE evaluation.id = target_evaluation_id
      AND (
        pulse_private.can_manage_class(evaluation.class_id)
        OR (evaluation.status <> 'draft' AND pulse_private.can_view_class(evaluation.class_id))
      )
  );
$function$;

CREATE FUNCTION pulse_private.can_manage_evaluation(target_evaluation_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.class_evaluations AS evaluation
    WHERE evaluation.id = target_evaluation_id
      AND pulse_private.can_manage_class(evaluation.class_id)
  );
$function$;

CREATE FUNCTION pulse_private.can_edit_evaluation(target_evaluation_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.class_evaluations AS evaluation
    WHERE evaluation.id = target_evaluation_id
      AND evaluation.status = 'draft'
      AND pulse_private.can_manage_class(evaluation.class_id)
  );
$function$;

CREATE FUNCTION pulse_private.can_submit_peer_assessment(
  target_evaluation_id uuid,
  target_criterion_id uuid,
  target_student_id uuid,
  target_score numeric
)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.class_evaluations AS evaluation
    JOIN public.profiles AS evaluator ON evaluator.id = (SELECT auth.uid())
    JOIN public.class_members AS evaluator_membership
      ON evaluator_membership.class_id = evaluation.class_id
     AND evaluator_membership.student_id = evaluator.id
    JOIN public.class_members AS target_membership
      ON target_membership.class_id = evaluation.class_id
     AND target_membership.student_id = target_student_id
    JOIN public.profiles AS target_student
      ON target_student.id = target_student_id
     AND target_student.role = 'student'
    JOIN public.evaluation_criteria AS criterion
      ON criterion.evaluation_id = evaluation.id AND criterion.id = target_criterion_id
    WHERE evaluation.id = target_evaluation_id
      AND evaluation.status = 'open'
      AND evaluation.allow_peer_assessment
      AND evaluator.role = 'student'
      AND target_student_id <> evaluator.id
      AND target_score BETWEEN 0 AND criterion.max_score
  );
$function$;

CREATE FUNCTION pulse_private.can_manage_meeting(target_meeting_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.class_meetings AS meeting
    WHERE meeting.id = target_meeting_id
      AND pulse_private.can_manage_class(meeting.class_id)
  );
$function$;

CREATE FUNCTION pulse_private.can_grade_student(
  target_class_id uuid,
  target_student_id uuid,
  target_evaluation_id uuid
)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT pulse_private.can_manage_class(target_class_id)
    AND EXISTS (
      SELECT 1
      FROM public.profiles AS student
      JOIN public.class_members AS membership
        ON membership.student_id = student.id
       AND membership.class_id = target_class_id
      WHERE student.id = target_student_id
        AND student.role = 'student'
    )
    AND (
      target_evaluation_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.class_evaluations AS evaluation
        WHERE evaluation.id = target_evaluation_id
          AND evaluation.class_id = target_class_id
      )
    );
$function$;

CREATE FUNCTION pulse_private.can_manage_grade_note(target_grade_id uuid, target_class_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT pulse_private.can_manage_class(target_class_id)
    AND EXISTS (
      SELECT 1 FROM public.student_grades AS grade
      WHERE grade.id = target_grade_id AND grade.class_id = target_class_id
    );
$function$;

CREATE FUNCTION pulse_private.validate_grade_relationship()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
BEGIN
  IF NOT pulse_private.can_grade_student(NEW.class_id, NEW.student_id, NEW.evaluation_id) THEN
    RAISE EXCEPTION 'Grade must belong to a student in the class and its evaluation';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE FUNCTION pulse_private.can_join_meeting(target_meeting_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM public.class_meetings AS meeting
    JOIN public.profiles AS actor ON actor.id = (SELECT auth.uid())
    WHERE meeting.id = target_meeting_id
      AND meeting.status IN ('scheduled', 'live')
      AND now() BETWEEN meeting.starts_at - interval '20 minutes'
                    AND meeting.ends_at + interval '30 minutes'
      AND (
        (actor.role IN ('teacher', 'admin') AND pulse_private.can_manage_class(meeting.class_id))
        OR (actor.role = 'student' AND EXISTS (
          SELECT 1 FROM public.class_members AS membership
          WHERE membership.class_id = meeting.class_id
            AND membership.student_id = actor.id
        ))
      )
  );
$function$;

-- Return only the opaque LiveKit room name after the authenticated caller has
-- passed the same database authorization gate used for meeting attendance.
CREATE FUNCTION public.get_meeting_media_context(target_meeting_id uuid)
RETURNS TABLE (room_name text, is_teacher boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT meeting.room_name, actor.role IN ('teacher', 'admin')
  FROM public.class_meetings AS meeting
  JOIN public.profiles AS actor ON actor.id = (SELECT auth.uid())
  WHERE meeting.id = target_meeting_id
    AND pulse_private.can_join_meeting(target_meeting_id);
$function$;

CREATE FUNCTION public.set_meeting_status(target_meeting_id uuid, target_status text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  current_status text;
  target_class_id uuid;
  target_room_name text;
  target_starts_at timestamptz;
  target_ends_at timestamptz;
BEGIN
  IF (SELECT auth.uid()) IS NULL OR target_status IS NULL OR target_status NOT IN ('live', 'ended', 'cancelled') THEN
    RAISE EXCEPTION 'Invalid meeting status request';
  END IF;

  SELECT meeting.status, meeting.class_id, meeting.room_name, meeting.starts_at, meeting.ends_at
  INTO current_status, target_class_id, target_room_name, target_starts_at, target_ends_at
  FROM public.class_meetings AS meeting
  WHERE meeting.id = target_meeting_id;

  IF target_class_id IS NULL OR NOT pulse_private.can_manage_class(target_class_id) THEN
    RAISE EXCEPTION 'Not authorized to manage this meeting';
  END IF;

  IF target_status = 'live'
     AND now() NOT BETWEEN target_starts_at - interval '20 minutes' AND target_ends_at + interval '30 minutes' THEN
    RAISE EXCEPTION 'The meeting is outside its scheduled start window';
  END IF;

  IF current_status <> target_status THEN
    UPDATE public.class_meetings
    SET status = target_status
    WHERE id = target_meeting_id;
  END IF;
  RETURN target_room_name;
END;
$function$;

CREATE FUNCTION pulse_private.can_view_meeting_chat(target_meeting_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.class_meetings AS meeting
    WHERE meeting.id = target_meeting_id
      AND pulse_private.can_view_class(meeting.class_id)
  );
$function$;

CREATE FUNCTION public.get_meeting_chat(target_meeting_id uuid)
RETURNS TABLE (
  message_id uuid,
  first_name text,
  last_name text,
  message text,
  attachment_path text,
  attachment_name text,
  attachment_mime_type text,
  attachment_size integer,
  created_at timestamptz,
  is_own boolean
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT latest.id, sender.first_name, sender.last_name, latest.message,
         latest.attachment_path, latest.attachment_name, latest.attachment_mime_type,
         latest.attachment_size, latest.created_at,
         author.user_id = (SELECT auth.uid())
  FROM (
    SELECT chat.id, chat.meeting_id, chat.message, chat.attachment_path,
           chat.attachment_name, chat.attachment_mime_type, chat.attachment_size, chat.created_at
    FROM public.meeting_chat_messages AS chat
    WHERE chat.meeting_id = target_meeting_id
    ORDER BY chat.created_at DESC
    LIMIT 200
  ) AS latest
  JOIN public.meeting_chat_authors AS author
    ON author.message_id = latest.id AND author.meeting_id = latest.meeting_id
  JOIN public.profiles AS sender ON sender.id = author.user_id
  WHERE pulse_private.can_view_meeting_chat(target_meeting_id)
  ORDER BY latest.created_at ASC;
$function$;

CREATE FUNCTION public.send_meeting_chat_message(target_meeting_id uuid, target_message text)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  new_message_id uuid;
  last_message_at timestamptz;
BEGIN
  IF (SELECT auth.uid()) IS NULL
     OR NOT pulse_private.can_join_meeting(target_meeting_id) THEN
    RAISE EXCEPTION 'Not authorized to send a message in this meeting';
  END IF;

  IF length(btrim(target_message)) NOT BETWEEN 1 AND 2000 THEN
    RAISE EXCEPTION 'Message length must be between 1 and 2000 characters';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext(target_meeting_id::text),
    pg_catalog.hashtext((SELECT auth.uid())::text)
  );

  SELECT chat.created_at INTO last_message_at
  FROM public.meeting_chat_messages AS chat
  JOIN public.meeting_chat_authors AS author
    ON author.message_id = chat.id AND author.meeting_id = chat.meeting_id
  WHERE chat.meeting_id = target_meeting_id
    AND author.user_id = (SELECT auth.uid())
  ORDER BY chat.created_at DESC
  LIMIT 1;

  IF last_message_at > clock_timestamp() - interval '2 seconds' THEN
    RAISE EXCEPTION 'Please wait before sending another message';
  END IF;

  INSERT INTO public.meeting_chat_messages(meeting_id, message)
  VALUES (target_meeting_id, btrim(target_message))
  RETURNING id INTO new_message_id;

  INSERT INTO public.meeting_chat_authors(message_id, meeting_id, user_id)
  VALUES (new_message_id, target_meeting_id, (SELECT auth.uid()));
  RETURN new_message_id;
END;
$function$;

CREATE FUNCTION public.send_meeting_chat_attachment(
  target_meeting_id uuid,
  target_path text,
  target_file_name text,
  target_mime_type text,
  target_size integer
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  new_message_id uuid;
BEGIN
  IF (SELECT auth.uid()) IS NULL
     OR NOT pulse_private.can_join_meeting(target_meeting_id) THEN
    RAISE EXCEPTION 'Not authorized to share a file in this meeting';
  END IF;

  IF target_file_name IS NULL
     OR length(target_file_name) NOT BETWEEN 1 AND 255
     OR position('/' IN target_file_name) > 0
     OR strpos(target_file_name, pg_catalog.chr(92)) > 0
     OR target_mime_type NOT IN (
       'application/pdf',
       'application/vnd.ms-powerpoint',
       'application/vnd.openxmlformats-officedocument.presentationml.presentation'
     )
     OR target_size NOT BETWEEN 1 AND 10485760
     OR target_path !~* ('^' || target_meeting_id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-[A-Za-z0-9._-]{1,120}$') THEN
    RAISE EXCEPTION 'Invalid meeting attachment';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM storage.objects AS object
    WHERE object.bucket_id = 'meeting-chat-files'
      AND object.name = target_path
      AND object.owner_id = (SELECT auth.uid())::text
  ) THEN
    RAISE EXCEPTION 'The uploaded file is not owned by this account';
  END IF;

  INSERT INTO public.meeting_chat_messages(
    meeting_id, message, attachment_path, attachment_name, attachment_mime_type, attachment_size
  ) VALUES (
    target_meeting_id, target_file_name, target_path, target_file_name, target_mime_type, target_size
  ) RETURNING id INTO new_message_id;

  INSERT INTO public.meeting_chat_authors(message_id, meeting_id, user_id)
  VALUES (new_message_id, target_meeting_id, (SELECT auth.uid()));
  RETURN new_message_id;
END;
$function$;

CREATE FUNCTION public.report_meeting_chat_message(target_message_id uuid, target_reason text)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  target_room_id uuid;
  new_report_id uuid;
BEGIN
  IF (SELECT auth.uid()) IS NULL
     OR length(btrim(target_reason)) NOT BETWEEN 1 AND 1000 THEN
    RAISE EXCEPTION 'A valid report reason is required';
  END IF;

  SELECT chat.meeting_id INTO target_room_id
  FROM public.meeting_chat_messages AS chat
  JOIN public.meeting_chat_authors AS author
    ON author.message_id = chat.id AND author.meeting_id = chat.meeting_id
  WHERE chat.id = target_message_id
    AND pulse_private.can_view_meeting_chat(chat.meeting_id)
    AND author.user_id <> (SELECT auth.uid());

  IF target_room_id IS NULL THEN
    RAISE EXCEPTION 'This message cannot be reported';
  END IF;

  INSERT INTO public.meeting_chat_reports(message_id, meeting_id, reporter_id, reason)
  VALUES (target_message_id, target_room_id, (SELECT auth.uid()), btrim(target_reason))
  RETURNING id INTO new_report_id;
  RETURN new_report_id;
END;
$function$;

CREATE FUNCTION pulse_private.enforce_poll_state_transition()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF OLD.status = 'draft' AND NEW.status = 'open' THEN
      NEW.started_at := now();
      NEW.closed_at := NULL;
    ELSIF OLD.status = 'open' AND NEW.status = 'closed' THEN
      NEW.closed_at := now();
    ELSE
      RAISE EXCEPTION 'Invalid poll state transition';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE FUNCTION pulse_private.protect_poll_definition()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
BEGIN
  IF OLD.status <> 'draft' AND (
    NEW.title IS DISTINCT FROM OLD.title
    OR NEW.question IS DISTINCT FROM OLD.question
    OR NEW.description IS DISTINCT FROM OLD.description
    OR NEW.hide_results_until_closed IS DISTINCT FROM OLD.hide_results_until_closed
  ) THEN
    RAISE EXCEPTION 'A published poll definition cannot be changed';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE FUNCTION pulse_private.enforce_evaluation_state_transition()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF OLD.status = 'draft' AND NEW.status = 'open' THEN
      NEW.opened_at := now();
      NEW.closed_at := NULL;
    ELSIF OLD.status = 'open' AND NEW.status = 'closed' THEN
      NEW.closed_at := now();
    ELSE
      RAISE EXCEPTION 'Invalid evaluation state transition';
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE FUNCTION pulse_private.protect_evaluation_definition()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
BEGIN
  IF OLD.status <> 'draft' AND (
    NEW.title IS DISTINCT FROM OLD.title
    OR NEW.description IS DISTINCT FROM OLD.description
    OR NEW.allow_peer_assessment IS DISTINCT FROM OLD.allow_peer_assessment
  ) THEN
    RAISE EXCEPTION 'A published evaluation definition cannot be changed';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE FUNCTION pulse_private.enforce_meeting_state_transition()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
    (OLD.status = 'scheduled' AND NEW.status IN ('live', 'cancelled'))
    OR (OLD.status = 'live' AND NEW.status = 'ended')
  ) THEN
    RAISE EXCEPTION 'Invalid meeting state transition';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE FUNCTION pulse_private.protect_released_grade()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
BEGIN
  IF OLD.released_at IS NOT NULL THEN
    RAISE EXCEPTION 'A released grade is immutable';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE FUNCTION pulse_private.seed_poll_result()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
BEGIN
  INSERT INTO public.poll_results(poll_id, option_id, vote_count)
  VALUES (NEW.poll_id, NEW.id, 0)
  ON CONFLICT (poll_id, option_id) DO NOTHING;
  RETURN NEW;
END;
$function$;

CREATE FUNCTION pulse_private.increment_poll_result()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
BEGIN
  UPDATE public.poll_results
  SET vote_count = vote_count + 1
  WHERE poll_id = NEW.poll_id AND option_id = NEW.option_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Poll result row is missing';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE FUNCTION pulse_private.notify_class_course_created()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
BEGIN
  INSERT INTO public.activity_events(class_id, actor_id, event_type, title)
  VALUES (NEW.class_id, NEW.teacher_id, 'course_created', NEW.title);

  INSERT INTO public.notifications(user_id, event_type, title, body, href)
  SELECT membership.student_id, 'course_created', 'New course', NEW.title, '/courses'
  FROM public.class_members AS membership
  JOIN public.profiles AS student
    ON student.id = membership.student_id AND student.role = 'student'
  WHERE membership.class_id = NEW.class_id
    AND membership.student_id <> NEW.teacher_id;
  RETURN NEW;
END;
$function$;

CREATE FUNCTION pulse_private.notify_poll_opened()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
BEGIN
  IF OLD.status <> 'open' AND NEW.status = 'open' THEN
    INSERT INTO public.activity_events(class_id, actor_id, event_type, title)
    VALUES (NEW.class_id, NEW.created_by, 'poll_opened', NEW.title);

    INSERT INTO public.notifications(user_id, event_type, title, body, href)
    SELECT membership.student_id, 'poll_opened', 'A class poll is open', NEW.title, '/votes'
    FROM public.class_members AS membership
    JOIN public.profiles AS student
      ON student.id = membership.student_id AND student.role = 'student'
    WHERE membership.class_id = NEW.class_id;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE FUNCTION pulse_private.notify_evaluation_opened()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
BEGIN
  IF OLD.status <> 'open' AND NEW.status = 'open' THEN
    INSERT INTO public.activity_events(class_id, actor_id, event_type, title)
    VALUES (NEW.class_id, NEW.created_by, 'evaluation_opened', NEW.title);

    INSERT INTO public.notifications(user_id, event_type, title, body, href)
    SELECT membership.student_id, 'evaluation_opened', 'An evaluation is open', NEW.title, '/evaluations'
    FROM public.class_members AS membership
    JOIN public.profiles AS student
      ON student.id = membership.student_id AND student.role = 'student'
    WHERE membership.class_id = NEW.class_id;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE FUNCTION pulse_private.notify_meeting_scheduled()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
BEGIN
  INSERT INTO public.activity_events(class_id, actor_id, event_type, title)
  VALUES (NEW.class_id, NEW.teacher_id, 'meeting_scheduled', NEW.title);

  INSERT INTO public.notifications(user_id, event_type, title, body, href)
  SELECT membership.student_id, 'meeting_scheduled', 'A class meeting is scheduled', NEW.title, '/meetings'
  FROM public.class_members AS membership
  JOIN public.profiles AS student
    ON student.id = membership.student_id AND student.role = 'student'
  WHERE membership.class_id = NEW.class_id;
  RETURN NEW;
END;
$function$;

CREATE FUNCTION pulse_private.notify_grade_released()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
BEGIN
  IF NEW.released_at IS NOT NULL
     AND (
       TG_OP = 'INSERT'
       OR OLD.released_at IS NULL
     )
  THEN
    INSERT INTO public.notifications(user_id, event_type, title, body, href)
    VALUES (
      NEW.student_id,
      'grade_released',
      'A grade is available',
      NEW.title,
      '/evaluations'
    );

    INSERT INTO public.activity_events(class_id, actor_id, event_type, title)
    VALUES (
      NEW.class_id,
      NEW.graded_by,
      'grade_released',
      NEW.title
    );
  END IF;

  RETURN NEW;
END;
$function$;

CREATE FUNCTION pulse_private.record_vote_activity()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
BEGIN
  INSERT INTO public.activity_events(class_id, actor_id, event_type, title)
  SELECT poll.class_id, NEW.student_id, 'vote_cast', poll.title
  FROM public.class_polls AS poll
  WHERE poll.id = NEW.poll_id;
  RETURN NEW;
END;
$function$;

CREATE FUNCTION pulse_private.record_peer_assessment_activity()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.student_assessments AS prior
    WHERE prior.id <> NEW.id
      AND prior.evaluation_id = NEW.evaluation_id
      AND prior.evaluator_id = NEW.evaluator_id
      AND prior.assessed_student_id = NEW.assessed_student_id
  ) THEN
    INSERT INTO public.activity_events(class_id, actor_id, event_type, title)
    SELECT evaluation.class_id, NEW.evaluator_id, 'peer_assessment_submitted', evaluation.title
    FROM public.class_evaluations AS evaluation
    WHERE evaluation.id = NEW.evaluation_id;
  END IF;
  RETURN NEW;
END;
$function$;

CREATE FUNCTION public.get_poll_results(target_poll_id uuid)
RETURNS TABLE (option_id uuid, option_label text, vote_count bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT option_row.id, option_row.label, result.vote_count
  FROM public.poll_results AS result
  JOIN public.poll_options AS option_row
    ON option_row.poll_id = result.poll_id AND option_row.id = result.option_id
  WHERE result.poll_id = target_poll_id
    AND pulse_private.can_view_poll_results(target_poll_id)
  ORDER BY option_row.position;
$function$;

CREATE FUNCTION public.record_meeting_join(target_meeting_id uuid)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
BEGIN
  IF NOT pulse_private.can_join_meeting(target_meeting_id) THEN
    RETURN false;
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext(target_meeting_id::text),
    pg_catalog.hashtext((SELECT auth.uid())::text)
  );

  UPDATE public.meeting_attendance_sessions
  SET left_at = now()
  WHERE meeting_id = target_meeting_id
    AND user_id = (SELECT auth.uid())
    AND left_at IS NULL;

  INSERT INTO public.meeting_attendance_sessions(meeting_id, user_id, joined_at, left_at)
  VALUES (target_meeting_id, (SELECT auth.uid()), now(), NULL);

  INSERT INTO public.meeting_attendance(meeting_id, user_id, joined_at, left_at)
  VALUES (target_meeting_id, (SELECT auth.uid()), now(), NULL)
  ON CONFLICT (meeting_id, user_id)
  DO UPDATE SET joined_at = now(), left_at = NULL;
  RETURN true;
END;
$function$;

CREATE FUNCTION public.record_meeting_leave(target_meeting_id uuid)
RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  changed_rows integer;
BEGIN
  UPDATE public.meeting_attendance
  SET left_at = now()
  WHERE meeting_id = target_meeting_id
    AND user_id = (SELECT auth.uid())
    AND left_at IS NULL;
  GET DIAGNOSTICS changed_rows = ROW_COUNT;

  UPDATE public.meeting_attendance_sessions
  SET left_at = now()
  WHERE meeting_id = target_meeting_id
    AND user_id = (SELECT auth.uid())
    AND left_at IS NULL;
  RETURN changed_rows > 0;
END;
$function$;

CREATE FUNCTION public.is_meeting_attending(target_meeting_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.meeting_attendance AS attendance
    WHERE attendance.meeting_id = target_meeting_id
      AND attendance.user_id = (SELECT auth.uid())
      AND attendance.left_at IS NULL
  );
$function$;

CREATE FUNCTION public.get_meeting_attendance(target_meeting_id uuid)
RETURNS TABLE (first_name text, last_name text, joined_at timestamptz, left_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT profile.first_name, profile.last_name, session.joined_at, session.left_at
  FROM public.meeting_attendance_sessions AS session
  JOIN public.class_meetings AS meeting ON meeting.id = session.meeting_id
  JOIN public.profiles AS profile ON profile.id = session.user_id
  WHERE session.meeting_id = target_meeting_id
    AND pulse_private.can_manage_class(meeting.class_id)
  ORDER BY session.joined_at DESC;
$function$;

CREATE TRIGGER class_polls_state_transition
BEFORE UPDATE OF status ON public.class_polls
FOR EACH ROW EXECUTE FUNCTION pulse_private.enforce_poll_state_transition();
CREATE TRIGGER class_polls_definition_lock
BEFORE UPDATE ON public.class_polls
FOR EACH ROW EXECUTE FUNCTION pulse_private.protect_poll_definition();
CREATE TRIGGER class_evaluations_state_transition
BEFORE UPDATE OF status ON public.class_evaluations
FOR EACH ROW EXECUTE FUNCTION pulse_private.enforce_evaluation_state_transition();
CREATE TRIGGER class_evaluations_definition_lock
BEFORE UPDATE ON public.class_evaluations
FOR EACH ROW EXECUTE FUNCTION pulse_private.protect_evaluation_definition();
CREATE TRIGGER class_meetings_state_transition
BEFORE UPDATE OF status ON public.class_meetings
FOR EACH ROW EXECUTE FUNCTION pulse_private.enforce_meeting_state_transition();
CREATE TRIGGER poll_options_seed_results
AFTER INSERT ON public.poll_options
FOR EACH ROW EXECUTE FUNCTION pulse_private.seed_poll_result();
CREATE TRIGGER poll_votes_increment_results
AFTER INSERT ON public.poll_votes
FOR EACH ROW EXECUTE FUNCTION pulse_private.increment_poll_result();
CREATE TRIGGER courses_create_activity
AFTER INSERT ON public.courses
FOR EACH ROW EXECUTE FUNCTION pulse_private.notify_class_course_created();
CREATE TRIGGER polls_create_activity
AFTER UPDATE OF status ON public.class_polls
FOR EACH ROW EXECUTE FUNCTION pulse_private.notify_poll_opened();
CREATE TRIGGER evaluations_create_activity
AFTER UPDATE OF status ON public.class_evaluations
FOR EACH ROW EXECUTE FUNCTION pulse_private.notify_evaluation_opened();
CREATE TRIGGER meetings_create_activity
AFTER INSERT ON public.class_meetings
FOR EACH ROW EXECUTE FUNCTION pulse_private.notify_meeting_scheduled();
CREATE TRIGGER grades_create_notification_insert
AFTER INSERT ON public.student_grades
FOR EACH ROW EXECUTE FUNCTION pulse_private.notify_grade_released();
CREATE TRIGGER grades_create_notification_release
AFTER UPDATE OF released_at ON public.student_grades
FOR EACH ROW EXECUTE FUNCTION pulse_private.notify_grade_released();
CREATE TRIGGER grades_validate_relationship_insert
BEFORE INSERT ON public.student_grades
FOR EACH ROW EXECUTE FUNCTION pulse_private.validate_grade_relationship();
CREATE TRIGGER grades_validate_relationship_update
BEFORE UPDATE OF class_id, student_id, evaluation_id ON public.student_grades
FOR EACH ROW EXECUTE FUNCTION pulse_private.validate_grade_relationship();
CREATE TRIGGER grades_released_immutable
BEFORE UPDATE ON public.student_grades
FOR EACH ROW EXECUTE FUNCTION pulse_private.protect_released_grade();
CREATE TRIGGER poll_votes_create_activity
AFTER INSERT ON public.poll_votes
FOR EACH ROW EXECUTE FUNCTION pulse_private.record_vote_activity();
CREATE TRIGGER peer_assessments_create_activity
AFTER INSERT ON public.student_assessments
FOR EACH ROW EXECUTE FUNCTION pulse_private.record_peer_assessment_activity();

CREATE POLICY class_polls_select ON public.class_polls
FOR SELECT TO authenticated USING (
  pulse_private.can_manage_class(class_id)
  OR (status <> 'draft' AND pulse_private.can_view_class(class_id))
);
CREATE POLICY class_polls_insert ON public.class_polls
FOR INSERT TO authenticated WITH CHECK (
  created_by = (SELECT auth.uid())
  AND status = 'draft'
  AND pulse_private.can_manage_class(class_id)
);
CREATE POLICY class_polls_update ON public.class_polls
FOR UPDATE TO authenticated
USING (pulse_private.can_manage_class(class_id))
WITH CHECK (pulse_private.can_manage_class(class_id));
CREATE POLICY class_polls_delete ON public.class_polls
FOR DELETE TO authenticated USING (pulse_private.can_edit_poll(id));

CREATE POLICY poll_options_select ON public.poll_options
FOR SELECT TO authenticated USING (pulse_private.can_view_poll(poll_id));
CREATE POLICY poll_options_insert ON public.poll_options
FOR INSERT TO authenticated WITH CHECK (pulse_private.can_edit_poll(poll_id));
CREATE POLICY poll_options_update ON public.poll_options
FOR UPDATE TO authenticated USING (pulse_private.can_edit_poll(poll_id))
WITH CHECK (pulse_private.can_edit_poll(poll_id));
CREATE POLICY poll_options_delete ON public.poll_options
FOR DELETE TO authenticated USING (pulse_private.can_edit_poll(poll_id));

CREATE POLICY poll_votes_select ON public.poll_votes
FOR SELECT TO authenticated USING (student_id = (SELECT auth.uid()));
CREATE POLICY poll_votes_insert ON public.poll_votes
FOR INSERT TO authenticated WITH CHECK (
  student_id = (SELECT auth.uid())
  AND pulse_private.can_cast_poll_vote(poll_id, option_id)
);

CREATE POLICY poll_results_select ON public.poll_results
FOR SELECT TO authenticated USING (pulse_private.can_view_poll_results(poll_id));

CREATE POLICY class_evaluations_select ON public.class_evaluations
FOR SELECT TO authenticated USING (
  pulse_private.can_manage_class(class_id)
  OR (status <> 'draft' AND pulse_private.can_view_class(class_id))
);
CREATE POLICY class_evaluations_insert ON public.class_evaluations
FOR INSERT TO authenticated WITH CHECK (
  created_by = (SELECT auth.uid())
  AND status = 'draft'
  AND pulse_private.can_manage_class(class_id)
);
CREATE POLICY class_evaluations_update ON public.class_evaluations
FOR UPDATE TO authenticated USING (pulse_private.can_manage_class(class_id))
WITH CHECK (pulse_private.can_manage_class(class_id));
CREATE POLICY class_evaluations_delete ON public.class_evaluations
FOR DELETE TO authenticated USING (pulse_private.can_edit_evaluation(id));

CREATE POLICY evaluation_criteria_select ON public.evaluation_criteria
FOR SELECT TO authenticated USING (pulse_private.can_view_evaluation(evaluation_id));
CREATE POLICY evaluation_criteria_insert ON public.evaluation_criteria
FOR INSERT TO authenticated WITH CHECK (pulse_private.can_edit_evaluation(evaluation_id));
CREATE POLICY evaluation_criteria_update ON public.evaluation_criteria
FOR UPDATE TO authenticated USING (pulse_private.can_edit_evaluation(evaluation_id))
WITH CHECK (pulse_private.can_edit_evaluation(evaluation_id));
CREATE POLICY evaluation_criteria_delete ON public.evaluation_criteria
FOR DELETE TO authenticated USING (pulse_private.can_edit_evaluation(evaluation_id));

CREATE POLICY student_assessments_select ON public.student_assessments
FOR SELECT TO authenticated USING (
  evaluator_id = (SELECT auth.uid())
  OR pulse_private.can_manage_evaluation(evaluation_id)
);
CREATE POLICY student_assessments_insert ON public.student_assessments
FOR INSERT TO authenticated WITH CHECK (
  evaluator_id = (SELECT auth.uid())
  AND pulse_private.can_submit_peer_assessment(evaluation_id, criterion_id, assessed_student_id, score)
);

CREATE POLICY student_grades_select ON public.student_grades
FOR SELECT TO authenticated USING (
  pulse_private.can_manage_class(class_id)
  OR (student_id = (SELECT auth.uid()) AND released_at IS NOT NULL)
);
CREATE POLICY student_grades_insert ON public.student_grades
FOR INSERT TO authenticated WITH CHECK (
  graded_by = (SELECT auth.uid())
  AND pulse_private.can_grade_student(class_id, student_id, evaluation_id)
);
CREATE POLICY student_grades_update ON public.student_grades
FOR UPDATE TO authenticated USING (pulse_private.can_manage_class(class_id))
WITH CHECK (pulse_private.can_grade_student(class_id, student_id, evaluation_id));
CREATE POLICY teacher_grade_notes_select ON public.teacher_grade_notes
FOR SELECT TO authenticated USING (pulse_private.can_manage_class(class_id));
CREATE POLICY teacher_grade_notes_insert ON public.teacher_grade_notes
FOR INSERT TO authenticated WITH CHECK (
  teacher_id = (SELECT auth.uid())
  AND pulse_private.can_manage_grade_note(grade_id, class_id)
);
CREATE POLICY teacher_grade_notes_update ON public.teacher_grade_notes
FOR UPDATE TO authenticated USING (pulse_private.can_manage_grade_note(grade_id, class_id))
WITH CHECK (pulse_private.can_manage_grade_note(grade_id, class_id));
CREATE POLICY teacher_grade_notes_delete ON public.teacher_grade_notes
FOR DELETE TO authenticated USING (pulse_private.can_manage_grade_note(grade_id, class_id));

CREATE POLICY class_meetings_select ON public.class_meetings
FOR SELECT TO authenticated USING (pulse_private.can_view_class(class_id));
CREATE POLICY class_meetings_insert ON public.class_meetings
FOR INSERT TO authenticated WITH CHECK (
  teacher_id = (SELECT auth.uid())
  AND pulse_private.can_manage_class(class_id)
);
CREATE POLICY class_meetings_update ON public.class_meetings
FOR UPDATE TO authenticated USING (pulse_private.can_manage_class(class_id))
WITH CHECK (pulse_private.can_manage_class(class_id));
CREATE POLICY class_meetings_delete ON public.class_meetings
FOR DELETE TO authenticated USING (
  pulse_private.can_manage_class(class_id) AND status IN ('scheduled', 'cancelled')
);

CREATE POLICY meeting_attendance_select ON public.meeting_attendance
FOR SELECT TO authenticated USING (
  user_id = (SELECT auth.uid())
  OR pulse_private.can_manage_meeting(meeting_id)
);
CREATE POLICY meeting_chat_select ON public.meeting_chat_messages
FOR SELECT TO authenticated USING (pulse_private.can_view_meeting_chat(meeting_id));
CREATE POLICY pulse_meeting_chat_files_select ON storage.objects
FOR SELECT TO authenticated USING (
  bucket_id = 'meeting-chat-files'
  AND EXISTS (
    SELECT 1 FROM public.meeting_chat_messages AS chat
    WHERE chat.attachment_path = name
      AND pulse_private.can_view_meeting_chat(chat.meeting_id)
  )
);
CREATE POLICY pulse_meeting_chat_files_insert ON storage.objects
FOR INSERT TO authenticated WITH CHECK (
  bucket_id = 'meeting-chat-files'
  AND owner_id = (SELECT auth.uid())::text
  AND array_length(storage.foldername(name), 1) = 1
  AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  AND pulse_private.can_join_meeting(((storage.foldername(name))[1])::uuid)
);
CREATE POLICY pulse_meeting_chat_files_delete_orphan ON storage.objects
FOR DELETE TO authenticated USING (
  bucket_id = 'meeting-chat-files'
  AND owner_id = (SELECT auth.uid())::text
  AND array_length(storage.foldername(name), 1) = 1
  AND (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  AND pulse_private.can_view_meeting_chat(((storage.foldername(name))[1])::uuid)
  AND NOT EXISTS (
    SELECT 1 FROM public.meeting_chat_messages AS chat WHERE chat.attachment_path = name
  )
);
CREATE POLICY meeting_chat_reports_select ON public.meeting_chat_reports
FOR SELE
T TO authenticated USING (
  EXISTS (
    SELECT 1 FROM public.class_meetings AS meeting
    WHERE meeting.id = meeting_chat_reports.meeting_id
      AND pulse_private.can_manage_class(meeting.class_id)
  )
);
CREATE POLICY meeting_chat_reports_update ON public.meeting_chat_reports
FOR UPDATE TO authenticated USING (
  EXISTS (
    SELECT 1 FROM public.class_meetings AS meeting
    WHERE meeting.id = meeting_chat_reports.meeting_id
      AND pulse_private.can_manage_class(meeting.class_id)
  )
)
WITH CHECK (
  reviewed_by = (SELECT auth.uid())
  AND EXISTS (
    SELECT 1 FROM public.class_meetings AS meeting
    WHERE meeting.id = meeting_chat_reports.meeting_id
      AND pulse_private.can_manage_class(meeting.class_id)
  )
);

CREATE POLICY notifications_select_own ON public.notifications
FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY notifications_update_own ON public.notifications
FOR UPDATE TO authenticated USING (user_id = (SELECT auth.uid()))
WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY activity_events_select_class ON public.activity_events
FOR SELECT TO authenticated USING (pulse_private.can_view_class(class_id));

REVOKE ALL ON TABLE public.class_polls, public.poll_options, public.poll_votes,
  public.poll_results, public.class_evaluations, public.evaluation_criteria,
  public.student_assessments, public.student_grades, public.teacher_grade_notes, public.class_meetings,
  public.meeting_attendance, public.meeting_attendance_sessions, public.meeting_chat_messages, public.meeting_chat_authors,
  public.meeting_chat_reports,
  public.notifications, public.activity_events
FROM PUBLIC, anon, authenticated, service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.class_polls TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.poll_options TO authenticated;
GRANT SELECT, INSERT ON public.poll_votes TO authenticated;
GRANT SELECT ON public.poll_results TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.class_evaluations TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.evaluation_criteria TO authenticated;
GRANT SELECT, INSERT ON public.student_assessments TO authenticated;
GRANT INSERT, UPDATE ON public.student_grades TO authenticated;
GRANT SELECT (id, class_id, student_id, evaluation_id, title, score, max_score, created_at, released_at)
  ON public.student_grades TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.teacher_grade_notes TO authenticated;
GRANT SELECT (id, class_id, title, description, starts_at, ends_at, status, created_at)
  ON public.class_meetings TO authenticated;
GRANT SELECT (id, meeting_id, message, attachment_path, attachment_name, attachment_mime_type, attachment_size, created_at)
  ON public.meeting_chat_messages TO authenticated;
GRANT SELECT (id, meeting_id, message_id, reason, created_at, resolved_at) ON public.meeting_chat_reports TO authenticated;
GRANT UPDATE (resolved_at, reviewed_by) ON public.meeting_chat_reports TO authenticated;
GRANT SELECT ON public.notifications TO authenticated;
GRANT UPDATE (read_at) ON public.notifications TO authenticated;
GRANT SELECT (id, class_id, event_type, title, created_at) ON public.activity_events TO authenticated;

-- Table-level INSERT/UPDATE grants would override the narrower column grants below.
REVOKE INSERT, UPDATE ON public.class_polls, public.poll_options,
  public.poll_votes, public.class_evaluations, public.evaluation_criteria,
  public.student_assessments, public.student_grades, public.teacher_grade_notes, public.class_meetings
FROM authenticated;

GRANT INSERT (class_id, created_by, title, question, description, hide_results_until_closed)
  ON public.class_polls TO authenticated;
GRANT UPDATE (title, question, description, status, hide_results_until_closed)
  ON public.class_polls TO authenticated;
GRANT INSERT (poll_id, label, position) ON public.poll_options TO authenticated;
GRANT UPDATE (label, position) ON public.poll_options TO authenticated;
GRANT INSERT (poll_id, option_id, student_id) ON public.poll_votes TO authenticated;
GRANT INSERT (class_id, created_by, title, description, allow_peer_assessment)
  ON public.class_evaluations TO authenticated;
GRANT UPDATE (title, description, status, allow_peer_assessment)
  ON public.class_evaluations TO authenticated;
GRANT INSERT (evaluation_id, label, max_score, weight, position)
  ON public.evaluation_criteria TO authenticated;
GRANT UPDATE (label, max_score, weight, position)
  ON public.evaluation_criteria TO authenticated;
GRANT INSERT (evaluation_id, criterion_id, assessed_student_id, evaluator_id, score, comment)
  ON public.student_assessments TO authenticated;
GRANT INSERT (class_id, student_id, evaluation_id, title, score, max_score, graded_by, released_at)
  ON public.student_grades TO authenticated;
GRANT UPDATE (evaluation_id, title, score, max_score, released_at)
  ON public.student_grades TO authenticated;
GRANT INSERT (grade_id, class_id, teacher_id, note) ON public.teacher_grade_notes TO authenticated;
GRANT UPDATE (note) ON public.teacher_grade_notes TO authenticated;
GRANT INSERT (class_id, teacher_id, title, description, starts_at, ends_at)
  ON public.class_meetings TO authenticated;
GRANT UPDATE (title, description, starts_at, ends_at)
  ON public.class_meetings TO authenticated;

REVOKE ALL ON FUNCTION pulse_private.can_view_class(uuid) FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION pulse_private.can_manage_class(uuid) FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION pulse_private.can_view_poll(uuid) FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION pulse_private.can_manage_poll(uuid) FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION pulse_private.can_edit_poll(uuid) FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION pulse_private.can_view_poll_results(uuid) FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION pulse_private.can_cast_poll_vote(uuid, uuid) FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION pulse_private.can_view_evaluation(uuid) FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION pulse_private.can_manage_evaluation(uuid) FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION pulse_private.can_edit_evaluation(uuid) FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION pulse_private.can_submit_peer_assessment(uuid, uuid, uuid, numeric) FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION pulse_private.can_manage_meeting(uuid) FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION pulse_private.can_join_meeting(uuid) FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION pulse_private.can_view_meeting_chat(uuid) FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.get_meeting_chat(uuid) FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.get_meeting_media_context(uuid) FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.set_meeting_status(uuid, text) FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.send_meeting_chat_message(uuid, text) FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.send_meeting_chat_attachment(uuid, text, text, text, integer) FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.report_meeting_chat_message(uuid, text) FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION pulse_private.can_grade_student(uuid, uuid, uuid) FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION pulse_private.can_manage_grade_note(uuid, uuid) FROM PUBLIC, anon, service_role;

GRANT EXECUTE ON FUNCTION pulse_private.can_view_class(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION pulse_private.can_manage_class(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION pulse_private.can_view_poll(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION pulse_private.can_manage_poll(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION pulse_private.can_edit_poll(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION pulse_private.can_view_poll_results(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION pulse_private.can_cast_poll_vote(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION pulse_private.can_view_evaluation(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION pulse_private.can_manage_evaluation(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION pulse_private.can_edit_evaluation(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION pulse_private.can_submit_peer_assessment(uuid, uuid, uuid, numeric) TO authenticated;
GRANT EXECUTE ON FUNCTION pulse_private.can_manage_meeting(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION pulse_private.can_join_meeting(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION pulse_private.can_view_meeting_chat(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_meeting_chat(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_meeting_media_context(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_meeting_status(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.send_meeting_chat_message(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.send_meeting_chat_attachment(uuid, text, text, text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.report_meeting_chat_message(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION pulse_private.can_grade_student(uuid, uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION pulse_private.can_manage_grade_note(uuid, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.get_poll_results(uuid) FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.record_meeting_join(uuid) FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.record_meeting_leave(uuid) FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.is_meeting_attending(uuid) FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.get_meeting_attendance(uuid) FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.create_class_poll(uuid, text, text, text, boolean, text[]) FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.create_class_evaluation(uuid, text, text, boolean, text[], numeric[], numeric[]) FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.get_evaluation_peers(uuid) FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.get_grade_targets(uuid) FROM PUBLIC, anon, service_role;
REVOKE ALL ON FUNCTION public.create_student_grade(uuid, uuid, uuid, text, numeric, numeric, text, boolean) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.get_poll_results(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_meeting_join(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_meeting_leave(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_meeting_attending(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_meeting_attendance(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_class_poll(uuid, text, text, text, boolean, text[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_class_evaluation(uuid, text, text, boolean, text[], numeric[], numeric[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_evaluation_peers(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_grade_targets(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_student_grade(uuid, uuid, uuid, text, numeric, numeric, text, boolean) TO authenticated;

ALTER FUNCTION pulse_private.can_view_class(uuid) OWNER TO postgres;
ALTER FUNCTION pulse_private.can_manage_class(uuid) OWNER TO postgres;
ALTER FUNCTION pulse_private.can_view_poll(uuid) OWNER TO postgres;
ALTER FUNCTION pulse_private.can_manage_poll(uuid) OWNER TO postgres;
ALTER FUNCTION pulse_private.can_edit_poll(uuid) OWNER TO postgres;
ALTER FUNCTION pulse_private.can_view_poll_results(uuid) OWNER TO postgres;
ALTER FUNCTION pulse_private.can_cast_poll_vote(uuid, uuid) OWNER TO postgres;
ALTER FUNCTION pulse_private.can_view_evaluation(uuid) OWNER TO postgres;
ALTER FUNCTION pulse_private.can_manage_evaluation(uuid) OWNER TO postgres;
ALTER FUNCTION pulse_private.can_edit_evaluation(uuid) OWNER TO postgres;
ALTER FUNCTION pulse_private.can_submit_peer_assessment(uuid, uuid, uuid, numeric) OWNER TO postgres;
ALTER FUNCTION pulse_private.can_manage_meeting(uuid) OWNER TO postgres;
ALTER FUNCTION pulse_private.can_join_meeting(uuid) OWNER TO postgres;
ALTER FUNCTION pulse_private.can_view_meeting_chat(uuid) OWNER TO postgres;
ALTER FUNCTION public.get_meeting_chat(uuid) OWNER TO postgres;
ALTER FUNCTION public.get_meeting_media_context(uuid) OWNER TO postgres;
ALTER FUNCTION public.set_meeting_status(uuid, text) OWNER TO postgres;
ALTER FUNCTION public.send_meeting_chat_message(uuid, text) OWNER TO postgres;
ALTER FUNCTION public.send_meeting_chat_attachment(uuid, text, text, text, integer) OWNER TO postgres;
ALTER FUNCTION public.report_meeting_chat_message(uuid, text) OWNER TO postgres;
ALTER FUNCTION pulse_private.can_grade_student(uuid, uuid, uuid) OWNER TO postgres;
ALTER FUNCTION pulse_private.can_manage_grade_note(uuid, uuid) OWNER TO postgres;
ALTER FUNCTION public.create_class_poll(uuid, text, text, text, boolean, text[]) OWNER TO postgres;
ALTER FUNCTION public.create_class_evaluation(uuid, text, text, boolean, text[], numeric[], numeric[]) OWNER TO postgres;
ALTER FUNCTION public.get_evaluation_peers(uuid) OWNER TO postgres;
ALTER FUNCTION public.get_grade_targets(uuid) OWNER TO postgres;
ALTER FUNCTION public.create_student_grade(uuid, uuid, uuid, text, numeric, numeric, text, boolean) OWNER TO postgres;
ALTER FUNCTION public.get_poll_results(uuid) OWNER TO postgres;
ALTER FUNCTION public.record_meeting_join(uuid) OWNER TO postgres;
ALTER FUNCTION public.record_meeting_leave(uuid) OWNER TO postgres;
ALTER FUNCTION public.is_meeting_attending(uuid) OWNER TO postgres;
ALTER FUNCTION public.get_meeting_attendance(uuid) OWNER TO postgres;

ALTER FUNCTION pulse_private.enforce_poll_state_transition() OWNER TO postgres;
ALTER FUNCTION pulse_private.protect_poll_definition() OWNER TO postgres;
ALTER FUNCTION pulse_private.enforce_evaluation_state_transition() OWNER TO postgres;
ALTER FUNCTION pulse_private.protect_evaluation_definition() OWNER TO postgres;
ALTER FUNCTION pulse_private.enforce_meeting_state_transition() OWNER TO postgres;
ALTER FUNCTION pulse_private.protect_released_grade() OWNER TO postgres;
ALTER FUNCTION pulse_private.seed_poll_result() OWNER TO postgres;
ALTER FUNCTION pulse_private.increment_poll_result() OWNER TO postgres;
ALTER FUNCTION pulse_private.notify_class_course_created() OWNER TO postgres;
ALTER FUNCTION pulse_private.notify_poll_opened() OWNER TO postgres;
ALTER FUNCTION pulse_private.notify_evaluation_opened() OWNER TO postgres;
ALTER FUNCTION pulse_private.notify_meeting_scheduled() OWNER TO postgres;
ALTER FUNCTION pulse_private.notify_grade_released() OWNER TO postgres;
ALTER FUNCTION pulse_private.record_vote_activity() OWNER TO postgres;
ALTER FUNCTION pulse_private.record_peer_assessment_activity() OWNER TO postgres;
ALTER FUNCTION pulse_private.validate_grade_relationship() OWNER TO postgres;

REVOKE ALL ON FUNCTION pulse_private.enforce_poll_state_transition() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION pulse_private.protect_poll_definition() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION pulse_private.enforce_evaluation_state_transition() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION pulse_private.protect_evaluation_definition() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION pulse_private.enforce_meeting_state_transition() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION pulse_private.protect_released_grade() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION pulse_private.seed_poll_result() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION pulse_private.increment_poll_result() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION pulse_private.notify_class_course_created() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION pulse_private.notify_poll_opened() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION pulse_private.notify_evaluation_opened() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION pulse_private.notify_meeting_scheduled() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION pulse_private.notify_grade_released() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION pulse_private.record_vote_activity() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION pulse_private.record_peer_assessment_activity() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION pulse_private.validate_grade_relationship() FROM PUBLIC, anon, authenticated, service_role;

DO $realtime$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'poll_results'
  ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.poll_results';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'notifications'
  ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'meeting_chat_messages'
  ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.meeting_chat_messages';
  END IF;
END;
$realtime$;

COMMIT;

-- Read-only post-deployment checks (do not select learner records):
-- SELECT tablename, rowsecurity FROM pg_tables
-- WHERE schemaname = 'public' AND tablename IN (
--   'class_polls','poll_options','poll_votes','poll_results',
--   'class_evaluations','evaluation_criteria','student_assessments','student_grades',
--   'class_meetings','meeting_attendance','meeting_attendance_sessions',
--   'meeting_chat_messages','meeting_chat_authors','meeting_chat_reports',
--   'teacher_grade_notes','notifications','activity_events'
-- ) ORDER BY tablename;
-- SELECT schemaname, tablename FROM pg_publication_tables
-- WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'poll_results';
-- SELECT schemaname, tablename FROM pg_publication_tables
-- WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'notifications';
-- SELECT schemaname, tablename FROM pg_publication_tables
-- WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'meeting_chat_messages';
-- SELECT id, name, public, file_size_limit, allowed_mime_types
-- FROM storage.buckets WHERE id = 'meeting-chat-files';
-- SELECT schemaname, tablename, policyname, cmd, roles, qual, with_check
-- FROM pg_policies WHERE schemaname = 'storage' AND policyname LIKE 'pulse_meeting_chat_files_%';
-- SELECT p.oid::regprocedure, r.rolname AS owner, p.prosecdef, p.proconfig,
--        has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_can_execute,
--        has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_can_execute
-- FROM pg_proc AS p JOIN pg_roles AS r ON r.oid = p.proowner
-- WHERE p.oid = to_regprocedure('public.get_meeting_media_context(uuid)');
-- SELECT p.oid::regprocedure, r.rolname AS owner, p.prosecdef, p.proconfig
-- FROM pg_proc AS p JOIN pg_roles AS r ON r.oid = p.proowner
-- WHERE p.oid IN (
--   to_regprocedure('public.get_poll_results(uuid)'),
--   to_regprocedure('public.record_meeting_join(uuid)'),
--   to_regprocedure('public.record_meeting_leave(uuid)')
-- );

-- Optional rollback must be reviewed against dependent frontend code before use.
