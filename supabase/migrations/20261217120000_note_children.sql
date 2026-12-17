-- A note can be for some of the babies: note_children lists them (none means the whole household).
-- The note itself stays one entry with no child_id; save_note saves it with its babies.

-- 1. note_children -------------------------------------------------------------------------------

-- Lets note_children check that it links a note, in the same household, through one foreign key.
ALTER TABLE "public"."timeline_entries"
  ADD CONSTRAINT "timeline_entries_id_household_id_kind_key" UNIQUE (id, household_id, kind);

CREATE TABLE "public"."note_children" (
  "timeline_entry_id" uuid                           NOT NULL,
  "child_id"          uuid                           NOT NULL,
  "household_id"      uuid                           NOT NULL,
  -- Always 'note': only notes can be linked to babies.
  "kind"              "public"."timeline_entry_kind" NOT NULL DEFAULT 'note',
  CONSTRAINT "note_children_pkey" PRIMARY KEY (timeline_entry_id, child_id),
  CONSTRAINT "note_children_kind_check" CHECK (kind = 'note'),
  CONSTRAINT "note_children_timeline_entry_fkey" FOREIGN KEY (timeline_entry_id, household_id, kind)
    REFERENCES public.timeline_entries(id, household_id, kind) ON DELETE CASCADE,
  CONSTRAINT "note_children_child_fkey" FOREIGN KEY (child_id, household_id)
    REFERENCES public.children(id, household_id) ON DELETE CASCADE
);

CREATE INDEX note_children_child ON public.note_children USING btree (child_id);

ALTER TABLE "public"."note_children" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "household members" ON "public"."note_children"
  FOR ALL
  TO "authenticated"
  USING ((household_id IN ( SELECT public.my_household_ids() AS my_household_ids)))
  WITH CHECK ((household_id IN ( SELECT public.my_household_ids() AS my_household_ids)));

REVOKE ALL ON TABLE "public"."note_children" FROM "anon";
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "public"."note_children" TO "authenticated";

ALTER PUBLICATION "supabase_realtime" ADD TABLE "public"."note_children";

-- 2. Saving a note with its babies in one transaction --------------------------------------------

CREATE FUNCTION "public"."save_note"(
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
DECLARE
  new_entry_id uuid;
BEGIN
  INSERT INTO public.timeline_entries (household_id, kind, happened_at, note)
  VALUES (save_note.household_id, 'note', save_note.happened_at, nullif(trim(save_note.text), ''))
  RETURNING id INTO new_entry_id;
  INSERT INTO public.note_children (timeline_entry_id, child_id, household_id)
  SELECT new_entry_id, child_id, save_note.household_id
  FROM unnest(save_note.child_ids) AS child_id;
END;
$function$;

REVOKE ALL ON FUNCTION "public"."save_note"(uuid, timestamp with time zone, text, uuid[]) FROM PUBLIC, "anon";
GRANT EXECUTE ON FUNCTION "public"."save_note"(uuid, timestamp with time zone, text, uuid[]) TO "authenticated";
