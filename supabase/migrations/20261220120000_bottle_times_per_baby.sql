-- Each baby's bottle can have its own time: the time moves from save_bottles into each bottle. A
-- parameter can't be dropped in place, so the function is dropped and made again.

DROP FUNCTION "public"."save_bottles"(timestamp with time zone, "public"."bottle_to_save"[]);

ALTER TYPE "public"."bottle_to_save" ADD ATTRIBUTE "happened_at" timestamp with time zone;

CREATE FUNCTION "public"."save_bottles"("bottles" "public"."bottle_to_save"[])
  RETURNS void
  LANGUAGE plpgsql
  SECURITY INVOKER
  SET search_path TO ''
  AS $function$
DECLARE
  bottle public.bottle_to_save;
  new_entry_id uuid;
BEGIN
  FOREACH bottle IN ARRAY save_bottles.bottles LOOP
    INSERT INTO public.timeline_entries (household_id, kind, child_id, happened_at)
    SELECT child.household_id, 'bottle', child.id, bottle.happened_at
    FROM public.children child
    WHERE child.id = bottle.child_id
    RETURNING id INTO new_entry_id;
    IF new_entry_id IS NULL THEN
      RAISE EXCEPTION 'No baby %', bottle.child_id;
    END IF;
    INSERT INTO public.bottle_feeds (timeline_entry_id, oz, milk)
    VALUES (new_entry_id, bottle.oz, bottle.milk);
  END LOOP;
END;
$function$;

REVOKE ALL ON FUNCTION "public"."save_bottles"("public"."bottle_to_save"[]) FROM PUBLIC, "anon";
GRANT EXECUTE ON FUNCTION "public"."save_bottles"("public"."bottle_to_save"[]) TO "authenticated";
