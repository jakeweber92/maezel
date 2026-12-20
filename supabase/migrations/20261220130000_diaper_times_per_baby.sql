-- Each baby's diaper change can have its own time: the time moves from save_diaper_changes into
-- each change. A parameter can't be dropped in place, so the function is dropped and made again.

DROP FUNCTION "public"."save_diaper_changes"(timestamp with time zone, "public"."diaper_change_to_save"[]);

ALTER TYPE "public"."diaper_change_to_save" ADD ATTRIBUTE "happened_at" timestamp with time zone;

CREATE FUNCTION "public"."save_diaper_changes"("diaper_changes" "public"."diaper_change_to_save"[])
  RETURNS void
  LANGUAGE plpgsql
  SECURITY INVOKER
  SET search_path TO ''
  AS $function$
DECLARE
  diaper_change public.diaper_change_to_save;
  new_entry_id uuid;
BEGIN
  FOREACH diaper_change IN ARRAY save_diaper_changes.diaper_changes LOOP
    INSERT INTO public.timeline_entries (household_id, kind, child_id, happened_at)
    SELECT child.household_id, 'diaper', child.id, diaper_change.happened_at
    FROM public.children child
    WHERE child.id = diaper_change.child_id
    RETURNING id INTO new_entry_id;
    IF new_entry_id IS NULL THEN
      RAISE EXCEPTION 'No baby %', diaper_change.child_id;
    END IF;
    INSERT INTO public.diaper_changes (timeline_entry_id, contents)
    VALUES (new_entry_id, diaper_change.contents);
  END LOOP;
END;
$function$;

REVOKE ALL ON FUNCTION "public"."save_diaper_changes"("public"."diaper_change_to_save"[]) FROM PUBLIC, "anon";
GRANT EXECUTE ON FUNCTION "public"."save_diaper_changes"("public"."diaper_change_to_save"[]) TO "authenticated";
