-- timeline_entries.at becomes happened_at: when it happened, next to created_at (when it was saved).

ALTER TABLE "public"."timeline_entries" RENAME COLUMN "at" TO "happened_at";
ALTER INDEX "public"."timeline_entries_household_at" RENAME TO "timeline_entries_household_happened_at";

-- Function bodies are stored as text, so the rename doesn't reach them. save_bottles and
-- save_diaper_changes also take a parameter named at; a parameter can't be renamed in place.

DROP FUNCTION "public"."save_bottles"(timestamp with time zone, "public"."bottle_to_save"[]);
DROP FUNCTION "public"."save_diaper_changes"(timestamp with time zone, "public"."diaper_change_to_save"[]);

CREATE FUNCTION "public"."save_bottles"("happened_at" timestamp with time zone, "bottles" "public"."bottle_to_save"[])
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
    INSERT INTO public.timeline_entries (household_id, kind, child_id, happened_at, note)
    SELECT child.household_id, 'bottle', child.id, save_bottles.happened_at, nullif(trim(bottle.note), '')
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

CREATE FUNCTION "public"."save_diaper_changes"("happened_at" timestamp with time zone, "diaper_changes" "public"."diaper_change_to_save"[])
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
    INSERT INTO public.timeline_entries (household_id, kind, child_id, happened_at, note)
    SELECT child.household_id, 'diaper', child.id, save_diaper_changes.happened_at, nullif(trim(diaper_change.note), '')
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

-- Without ended_at it's going (Start); with it, it's finished. 23505 if the baby has one going.
CREATE OR REPLACE FUNCTION "public"."save_breastfeed"(
  "child_id"       uuid,
  "started_at"     timestamp with time zone,
  "paused_seconds" integer,
  "ended_at"       timestamp with time zone DEFAULT NULL,
  "note"           text DEFAULT NULL
)
  RETURNS uuid
  LANGUAGE plpgsql
  SECURITY INVOKER
  SET search_path TO ''
  AS $function$
DECLARE
  new_entry_id uuid;
BEGIN
  INSERT INTO public.timeline_entries (household_id, kind, child_id, happened_at, note)
  SELECT child.household_id, 'breast', child.id, save_breastfeed.started_at, nullif(trim(save_breastfeed.note), '')
  FROM public.children child
  WHERE child.id = save_breastfeed.child_id
  RETURNING id INTO new_entry_id;
  IF new_entry_id IS NULL THEN
    RAISE EXCEPTION 'No baby %', save_breastfeed.child_id;
  END IF;
  INSERT INTO public.breastfeeds (timeline_entry_id, child_id, ended_at, paused_seconds)
  VALUES (new_entry_id, save_breastfeed.child_id, save_breastfeed.ended_at, save_breastfeed.paused_seconds);
  RETURN new_entry_id;
END;
$function$;

REVOKE ALL ON FUNCTION "public"."save_bottles"(timestamp with time zone, "public"."bottle_to_save"[]) FROM PUBLIC, "anon";
REVOKE ALL ON FUNCTION "public"."save_diaper_changes"(timestamp with time zone, "public"."diaper_change_to_save"[]) FROM PUBLIC, "anon";
GRANT EXECUTE ON FUNCTION "public"."save_bottles"(timestamp with time zone, "public"."bottle_to_save"[]) TO "authenticated";
GRANT EXECUTE ON FUNCTION "public"."save_diaper_changes"(timestamp with time zone, "public"."diaper_change_to_save"[]) TO "authenticated";
