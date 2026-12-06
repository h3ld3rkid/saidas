CREATE OR REPLACE FUNCTION public.search_active_crew_profiles(q text)
RETURNS TABLE(user_id uuid, display_name text)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT p.user_id,
         COALESCE(NULLIF(TRIM(BOTH ' ' FROM COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')), ''), 'Utilizador')
         || CASE WHEN p.is_active = false THEN ' (Bloqueado)' ELSE '' END AS display_name
  FROM public.profiles p
  WHERE COALESCE(p.manually_blocked, false) = false
    AND (
      q IS NULL OR q = ''
      OR (COALESCE(p.first_name, '') || ' ' || COALESCE(p.last_name, '')) ILIKE '%' || q || '%'
      OR p.employee_number ILIKE '%' || q || '%'
    )
  ORDER BY p.first_name, p.last_name
$function$;