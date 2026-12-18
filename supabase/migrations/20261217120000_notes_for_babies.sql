-- A note can be for some of the babies: one note entry per baby, like a bottle for each baby. A
-- note with no baby (child_id null) is still for the whole household.

ALTER TABLE "public"."timeline_entries" DROP CONSTRAINT "timeline_entries_child_check";
ALTER TABLE "public"."timeline_entries"
  ADD CONSTRAINT "timeline_entries_child_check" CHECK (kind = 'note' OR child_id IS NOT NULL);

-- Saves the note once per baby, all or none, or once with no baby when child_ids is empty.
CREATE FUNCTION "public"."save_notes"(
  "household_id" uuid,
  "happened_at"  timestamp with time zone,
  "text"         text,
  "child_ids"    uuid[]
)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY INVOKER
  SET search_path TO ''
  AS $function$
BEGIN
  IF cardinality(save_notes.child_ids) = 0 THEN
    INSERT INTO public.timeline_entries (household_id, kind, happened_at, note)
    VALUES (save_notes.household_id, 'note', save_notes.happened_at, nullif(trim(save_notes.text), ''));
    RETURN;
  END IF;
  INSERT INTO public.timeline_entries (household_id, kind, child_id, happened_at, note)
  SELECT save_notes.household_id, 'note', child_id, save_notes.happened_at, nullif(trim(save_notes.text), '')
  FROM unnest(save_notes.child_ids) AS child_id;
END;
$function$;

REVOKE ALL ON FUNCTION "public"."save_notes"(uuid, timestamp with time zone, text, uuid[]) FROM PUBLIC, "anon";
GRANT EXECUTE ON FUNCTION "public"."save_notes"(uuid, timestamp with time zone, text, uuid[]) TO "authenticated";

-- Only notes have text now: the bottle, diaper and breastfeed saves stop taking a note. A
-- parameter can't be dropped in place, so each function is dropped and made again.

DROP FUNCTION "public"."save_bottles"(timestamp with time zone, "public"."bottle_to_save"[]);
DROP FUNCTION "public"."save_diaper_changes"(timestamp with time zone, "public"."diaper_change_to_save"[]);
DROP FUNCTION "public"."save_breastfeed"(uuid, timestamp with time zone, integer, timestamp with time zone, text);
DROP FUNCTION "public"."finish_breastfeed"(uuid, timestamp with time zone, text);

ALTER TYPE "public"."bottle_to_save" DROP ATTRIBUTE "note";
ALTER TYPE "public"."diaper_change_to_save" DROP ATTRIBUTE "note";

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
    INSERT INTO public.timeline_entries (household_id, kind, child_id, happened_at)
    SELECT child.household_id, 'bottle', child.id, save_bottles.happened_at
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
    INSERT INTO public.timeline_entries (household_id, kind, child_id, happened_at)
    SELECT child.household_id, 'diaper', child.id, save_diaper_changes.happened_at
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

CREATE FUNCTION "public"."save_breastfeed"(
  "child_id"       uuid,
  "started_at"     timestamp with time zone,
  "paused_seconds" integer,
  "ended_at"       timestamp with time zone DEFAULT NULL
)
  RETURNS uuid
  LANGUAGE plpgsql
  SECURITY INVOKER
  SET search_path TO ''
  AS $function$
DECLARE
  new_entry_id uuid;
BEGIN
  INSERT INTO public.timeline_entries (household_id, kind, child_id, happened_at)
  SELECT child.household_id, 'breast', child.id, save_breastfeed.started_at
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

-- Done & Save: the feed is logged by whoever pressed it, not whoever started it.
CREATE FUNCTION "public"."finish_breastfeed"("timeline_entry_id" uuid, "ended_at" timestamp with time zone)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY INVOKER
  SET search_path TO ''
  AS $function$
BEGIN
  UPDATE public.breastfeeds
  SET ended_at = finish_breastfeed.ended_at, paused_since = NULL
  WHERE breastfeeds.timeline_entry_id = finish_breastfeed.timeline_entry_id;
  UPDATE public.timeline_entries
  SET created_by = auth.uid()
  WHERE timeline_entries.id = finish_breastfeed.timeline_entry_id;
END;
$function$;

REVOKE ALL ON FUNCTION "public"."save_bottles"(timestamp with time zone, "public"."bottle_to_save"[]) FROM PUBLIC, "anon";
REVOKE ALL ON FUNCTION "public"."save_diaper_changes"(timestamp with time zone, "public"."diaper_change_to_save"[]) FROM PUBLIC, "anon";
REVOKE ALL ON FUNCTION "public"."save_breastfeed"(uuid, timestamp with time zone, integer, timestamp with time zone) FROM PUBLIC, "anon";
REVOKE ALL ON FUNCTION "public"."finish_breastfeed"(uuid, timestamp with time zone) FROM PUBLIC, "anon";
GRANT EXECUTE ON FUNCTION "public"."save_bottles"(timestamp with time zone, "public"."bottle_to_save"[]) TO "authenticated";
GRANT EXECUTE ON FUNCTION "public"."save_diaper_changes"(timestamp with time zone, "public"."diaper_change_to_save"[]) TO "authenticated";
GRANT EXECUTE ON FUNCTION "public"."save_breastfeed"(uuid, timestamp with time zone, integer, timestamp with time zone) TO "authenticated";
GRANT EXECUTE ON FUNCTION "public"."finish_breastfeed"(uuid, timestamp with time zone) TO "authenticated";
