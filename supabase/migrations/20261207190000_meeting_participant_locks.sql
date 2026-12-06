
CREATE TABLE public.meeting_participant_locks (
  meeting_id uuid NOT NULL
    REFERENCES public.class_meetings(id) ON DELETE CASCADE,

  participant_id uuid NOT NULL
    REFERENCES auth.users(id) ON DELETE CASCADE,

  mic_locked boolean NOT NULL DEFAULT false,
  camera_locked boolean NOT NULL DEFAULT false,

  updated_by uuid
    REFERENCES auth.users(id) ON DELETE SET NULL,

  updated_at timestamptz NOT NULL DEFAULT now(),

  PRIMARY KEY (meeting_id, participant_id)
);

ALTER TABLE public.meeting_participant_locks
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.meeting_participant_locks
FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_my_meeting_media_locks(
  target_meeting_id uuid
)
RETURNS TABLE (
  mic_locked boolean,
  camera_locked boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT
    COALESCE(locks.mic_locked, false),
    COALESCE(locks.camera_locked, false)
  FROM (SELECT 1) AS seed
  LEFT JOIN public.meeting_participant_locks AS locks
    ON locks.meeting_id = target_meeting_id
   AND locks.participant_id = auth.uid()
  WHERE auth.uid() IS NOT NULL
    AND public.can_join_meeting(target_meeting_id);
$function$;

CREATE OR REPLACE FUNCTION public.set_meeting_participant_lock(
  target_meeting_id uuid,
  target_user_id uuid,
  target_media text,
  target_locked boolean
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  meeting_host_id uuid;
  meeting_class_id uuid;
BEGIN
  IF auth.uid() IS NULL
     OR target_meeting_id IS NULL
     OR target_user_id IS NULL
     OR target_locked IS NULL
     OR target_media NOT IN ('mic', 'camera')
  THEN
    RETURN false;
  END IF;

  SELECT host_user_id, class_id
  INTO meeting_host_id, meeting_class_id
  FROM public.class_meetings
  WHERE id = target_meeting_id
  FOR UPDATE;

  IF NOT FOUND OR meeting_host_id IS DISTINCT FROM auth.uid() THEN
    RETURN false;
  END IF;

  IF NOT public.can_join_meeting(target_meeting_id) THEN
    RETURN false;
  END IF;

  INSERT INTO public.meeting_participant_locks (
    meeting_id,
    participant_id,
    mic_locked,
    camera_locked,
    updated_by,
    updated_at
  )
  VALUES (
    target_meeting_id,
    target_user_id,
    target_media = 'mic' AND target_locked,
    target_media = 'camera' AND target_locked,
    auth.uid(),
    now()
  )
  ON CONFLICT (meeting_id, participant_id)
  DO UPDATE SET
    mic_locked = CASE
      WHEN target_media = 'mic' THEN target_locked
      ELSE public.meeting_participant_locks.mic_locked
    END,
    camera_locked = CASE
      WHEN target_media = 'camera' THEN target_locked
      ELSE public.meeting_participant_locks.camera_locked
    END,
    updated_by = auth.uid(),
    updated_at = now();

  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.get_my_meeting_media_locks(uuid)
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.set_meeting_participant_lock(uuid, uuid, text, boolean)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.get_my_meeting_media_locks(uuid)
TO authenticated;

GRANT EXECUTE ON FUNCTION public.set_meeting_participant_lock(uuid, uuid, text, boolean)
TO authenticated;
