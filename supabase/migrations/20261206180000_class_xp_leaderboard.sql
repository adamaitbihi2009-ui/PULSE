
BEGIN;

CREATE OR REPLACE FUNCTION public.get_class_xp_leaderboard(
  target_class_id uuid
)
RETURNS TABLE (
  rank_number bigint,
  student_id uuid,
  first_name text,
  last_name text,
  avatar_url text,
  total_xp bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.classes c
    WHERE c.id = target_class_id
      AND (
        c.teacher_id = auth.uid()
        OR EXISTS (
          SELECT 1
          FROM public.class_members cm
          WHERE cm.class_id = c.id
            AND cm.student_id = auth.uid()
        )
      )
  ) THEN
    RAISE EXCEPTION 'You are not allowed to view this class leaderboard';
  END IF;

  RETURN QUERY
  SELECT
    ROW_NUMBER() OVER (
      ORDER BY COALESCE(xp.total_points, 0) DESC,
               p.first_name ASC,
               p.last_name ASC
    ) AS rank_number,
    p.id,
    p.first_name,
    p.last_name,
    p.avatar_url,
    COALESCE(xp.total_points, 0)::bigint
  FROM public.class_members cm
  JOIN public.profiles p
    ON p.id = cm.student_id
  LEFT JOIN LATERAL (
    SELECT SUM(t.points)::bigint AS total_points
    FROM public.student_xp_transactions t
    WHERE t.class_id = target_class_id
      AND t.student_id = cm.student_id
  ) xp ON true
  WHERE cm.class_id = target_class_id
    AND p.role = 'student'
  ORDER BY
    COALESCE(xp.total_points, 0) DESC,
    p.first_name ASC,
    p.last_name ASC
  LIMIT 3;
END;
$$;

REVOKE ALL
ON FUNCTION public.get_class_xp_leaderboard(uuid)
FROM PUBLIC, anon;

GRANT EXECUTE
ON FUNCTION public.get_class_xp_leaderboard(uuid)
TO authenticated;

COMMIT;
