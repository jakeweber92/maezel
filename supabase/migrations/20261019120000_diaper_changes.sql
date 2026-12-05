-- Diaper changes: a timeline entry with its own diaper_changes row (pee, poop or both), saved
-- together by save_diaper_changes. Each parent picks which lines their home cards show.

-- 1. diaper_changes ------------------------------------------------------------------------------

ALTER TYPE "public"."timeline_entry_kind" ADD VALUE 'diaper';

CREATE TYPE "public"."diaper_contents" AS ENUM ('pee', 'poop', 'both');

CREATE TABLE "public"."diaper_changes" (
  "timeline_entry_id" uuid                       NOT NULL,
  "contents"          "public"."diaper_contents" NOT NULL,
  CONSTRAINT "diaper_changes_pkey" PRIMARY KEY (timeline_entry_id),
  CONSTRAINT "diaper_changes_timeline_entry_id_fkey" FOREIGN KEY (timeline_entry_id)
    REFERENCES public.timeline_entries(id) ON DELETE CASCADE
);

ALTER TABLE "public"."diaper_changes" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "household members" ON "public"."diaper_changes"
  FOR ALL
  TO "authenticated"
  USING ((EXISTS ( SELECT 1
   FROM public.timeline_entries entry
  WHERE ((entry.id = diaper_changes.timeline_entry_id) AND (entry.household_id IN ( SELECT public.my_household_ids() AS my_household_ids))))))
  WITH CHECK ((EXISTS ( SELECT 1
   FROM public.timeline_entries entry
  WHERE ((entry.id = diaper_changes.timeline_entry_id) AND (entry.household_id IN ( SELECT public.my_household_ids() AS my_household_ids))))));

REVOKE ALL ON TABLE "public"."diaper_changes" FROM "anon";
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "public"."diaper_changes" TO "authenticated";

ALTER PUBLICATION "supabase_realtime" ADD TABLE "public"."diaper_changes";

-- 2. Saving every baby's change in one transaction -----------------------------------------------

CREATE TYPE "public"."diaper_change_to_save" AS (
  "child_id" uuid,
  "contents" "public"."diaper_contents",
  "note"     text
);

CREATE FUNCTION "public"."save_diaper_changes"("at" timestamp with time zone, "diaper_changes" "public"."diaper_change_to_save"[])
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
    INSERT INTO public.timeline_entries (household_id, kind, child_id, at, note)
    SELECT child.household_id, 'diaper', child.id, save_diaper_changes.at, nullif(trim(diaper_change.note), '')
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

REVOKE ALL ON FUNCTION "public"."save_diaper_changes"(timestamp with time zone, "public"."diaper_change_to_save"[]) FROM PUBLIC, "anon";
GRANT EXECUTE ON FUNCTION "public"."save_diaper_changes"(timestamp with time zone, "public"."diaper_change_to_save"[]) TO "authenticated";

-- 3. Which lines a parent's home cards show ------------------------------------------------------

ALTER TABLE "public"."account_settings"
  ADD COLUMN "shows_last_feed_on_cards" boolean NOT NULL DEFAULT true,
  ADD COLUMN "shows_last_pee_on_cards"  boolean NOT NULL DEFAULT true,
  ADD COLUMN "shows_last_poop_on_cards" boolean NOT NULL DEFAULT true;
