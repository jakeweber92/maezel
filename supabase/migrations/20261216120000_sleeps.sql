-- Sleeps: a timeline entry (happened_at = fell asleep) with its own sleeps row (ended_at = woke up,
-- null while asleep), saved together by save_sleeps. Each parent picks whether their cards show it.

-- 1. sleeps --------------------------------------------------------------------------------------

ALTER TYPE "public"."timeline_entry_kind" ADD VALUE 'sleep';

-- child_id repeats the entry's baby so "one going per baby" can be a unique index here.
CREATE TABLE "public"."sleeps" (
  "timeline_entry_id" uuid                     NOT NULL,
  "child_id"          uuid                     NOT NULL,
  "ended_at"          timestamp with time zone,
  CONSTRAINT "sleeps_pkey" PRIMARY KEY (timeline_entry_id),
  -- Makes the link below read as one-to-one to the API and the generated types.
  CONSTRAINT "sleeps_timeline_entry_id_child_id_key" UNIQUE (timeline_entry_id, child_id),
  CONSTRAINT "sleeps_timeline_entry_fkey" FOREIGN KEY (timeline_entry_id, child_id)
    REFERENCES public.timeline_entries(id, child_id) ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX sleeps_one_going_per_child ON public.sleeps USING btree (child_id)
  WHERE (ended_at IS NULL);

ALTER TABLE "public"."sleeps" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "household members" ON "public"."sleeps"
  FOR ALL
  TO "authenticated"
  USING ((EXISTS ( SELECT 1
   FROM public.timeline_entries entry
  WHERE ((entry.id = sleeps.timeline_entry_id) AND (entry.household_id IN ( SELECT public.my_household_ids() AS my_household_ids))))))
  WITH CHECK ((EXISTS ( SELECT 1
   FROM public.timeline_entries entry
  WHERE ((entry.id = sleeps.timeline_entry_id) AND (entry.household_id IN ( SELECT public.my_household_ids() AS my_household_ids))))));

REVOKE ALL ON TABLE "public"."sleeps" FROM "anon";
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "public"."sleeps" TO "authenticated";

ALTER PUBLICATION "supabase_realtime" ADD TABLE "public"."sleeps";

-- 2. Saving every baby's sleep in one transaction ------------------------------------------------

-- Without woke_up_at they're still asleep. 23505 if a baby already has a sleep going.
CREATE FUNCTION "public"."save_sleeps"(
  "fell_asleep_at" timestamp with time zone,
  "child_ids"      uuid[],
  "woke_up_at"     timestamp with time zone DEFAULT NULL
)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY INVOKER
  SET search_path TO ''
  AS $function$
DECLARE
  sleeping_child_id uuid;
  new_entry_id uuid;
BEGIN
  FOREACH sleeping_child_id IN ARRAY save_sleeps.child_ids LOOP
    INSERT INTO public.timeline_entries (household_id, kind, child_id, happened_at)
    SELECT child.household_id, 'sleep', child.id, save_sleeps.fell_asleep_at
    FROM public.children child
    WHERE child.id = sleeping_child_id
    RETURNING id INTO new_entry_id;
    IF new_entry_id IS NULL THEN
      RAISE EXCEPTION 'No baby %', sleeping_child_id;
    END IF;
    INSERT INTO public.sleeps (timeline_entry_id, child_id, ended_at)
    VALUES (new_entry_id, sleeping_child_id, save_sleeps.woke_up_at);
  END LOOP;
END;
$function$;

REVOKE ALL ON FUNCTION "public"."save_sleeps"(timestamp with time zone, uuid[], timestamp with time zone) FROM PUBLIC, "anon";
GRANT EXECUTE ON FUNCTION "public"."save_sleeps"(timestamp with time zone, uuid[], timestamp with time zone) TO "authenticated";

-- 3. Whether a parent's home cards show sleep ----------------------------------------------------

ALTER TABLE "public"."account_settings"
  ADD COLUMN "shows_sleep_on_cards" boolean NOT NULL DEFAULT true;
