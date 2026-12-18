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
