-- Read-only regression checks against the installed crew search function.
-- Run through Supabase read_query; division by zero fails a broken rule.
WITH results AS (
  SELECT * FROM public.search_active_crew_profiles('')
)
SELECT
  1 / CASE WHEN NOT EXISTS (
    SELECT 1 FROM results r JOIN public.profiles p USING (user_id)
    WHERE p.manually_blocked = true
  ) THEN 1 ELSE 0 END AS manual_blocks_excluded,
  1 / CASE WHEN NOT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.is_active = false AND p.manually_blocked = false
      AND NOT EXISTS (
        SELECT 1 FROM results r WHERE r.user_id = p.user_id
          AND r.display_name LIKE '% (Bloqueado)'
      )
  ) THEN 1 ELSE 0 END AS automatic_blocks_selectable_and_labelled,
  1 / CASE WHEN NOT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.is_active = true AND p.manually_blocked = false
      AND NOT EXISTS (SELECT 1 FROM results r WHERE r.user_id = p.user_id)
  ) THEN 1 ELSE 0 END AS active_crew_still_selectable,
  1 / CASE WHEN NOT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.manually_blocked = false AND p.employee_number <> ''
      AND NOT EXISTS (
        SELECT 1 FROM public.search_active_crew_profiles(p.employee_number) r
        WHERE r.user_id = p.user_id
      )
  ) THEN 1 ELSE 0 END AS employee_number_search_preserved;