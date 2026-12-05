-- sessions + feeds become timeline_entries (one per baby) + a table per kind (bottle_feeds,
-- breastfeeds), with enums, and save functions so an entry and its kind's row save together.

-- 1. Split ---------------------------------------------------------------------------------------

DROP INDEX "public"."sessions_one_running_per_household";

-- The first baby (by slot) keeps the entry; each other baby's feed moves to a copy of it.
CREATE TEMPORARY TABLE "split_feeds" AS
SELECT feed_id, session_id, gen_random_uuid() AS new_session_id
FROM (
  SELECT
    feed.id AS feed_id,
    feed.session_id,
    row_number() OVER (PARTITION BY feed.session_id ORDER BY child.slot, feed.id) AS position
  FROM "public"."feeds" feed
  JOIN "public"."children" child ON child.id = feed.child_id
) numbered
WHERE position > 1;

INSERT INTO "public"."sessions" (id, household_id, kind, at, ended_at, status, note, created_at, created_by)
SELECT
  split.new_session_id,
  session.household_id,
  session.kind,
  session.at,
  session.ended_at,
  session.status,
  session.note,
  session.created_at,
  session.created_by
FROM "split_feeds" split
JOIN "public"."sessions" session ON session.id = split.session_id;

UPDATE "public"."feeds" feed
SET session_id = split.new_session_id
FROM "split_feeds" split
WHERE feed.id = split.feed_id;

DROP TABLE "split_feeds";

-- Leftovers from saves that failed halfway.
DELETE FROM "public"."sessions" session
WHERE session.kind IN ('bottle', 'breast')
  AND NOT EXISTS (SELECT 1 FROM "public"."feeds" feed WHERE feed.session_id = session.id);

-- 2. timeline_entries ----------------------------------------------------------------------------

ALTER TABLE "public"."sessions" RENAME TO "timeline_entries";
ALTER TABLE "public"."timeline_entries" RENAME CONSTRAINT "sessions_pkey" TO "timeline_entries_pkey";
ALTER TABLE "public"."timeline_entries"
  RENAME CONSTRAINT "sessions_household_id_fkey" TO "timeline_entries_household_id_fkey";
ALTER TABLE "public"."timeline_entries"
  RENAME CONSTRAINT "sessions_created_by_fkey" TO "timeline_entries_created_by_fkey";
ALTER INDEX "public"."sessions_household_at" RENAME TO "timeline_entries_household_at";

CREATE TYPE "public"."timeline_entry_kind" AS ENUM ('bottle', 'breast', 'note');
CREATE TYPE "public"."milk" AS ENUM ('formula', 'breast_milk');

ALTER TABLE "public"."timeline_entries" DROP CONSTRAINT "sessions_kind_check";
ALTER TABLE "public"."timeline_entries" DROP CONSTRAINT "sessions_check";
ALTER TABLE "public"."timeline_entries"
  ALTER COLUMN "kind" TYPE "public"."timeline_entry_kind" USING kind::"public"."timeline_entry_kind";

ALTER TABLE "public"."timeline_entries" ADD COLUMN "child_id" uuid;
UPDATE "public"."timeline_entries" entry
SET child_id = feed.child_id
FROM "public"."feeds" feed
WHERE feed.session_id = entry.id;
-- An entry's baby must belong to the entry's household.
ALTER TABLE "public"."children"
  ADD CONSTRAINT "children_id_household_id_key" UNIQUE (id, household_id);
ALTER TABLE "public"."timeline_entries"
  ADD CONSTRAINT "timeline_entries_child_fkey" FOREIGN KEY (child_id, household_id)
    REFERENCES public.children(id, household_id) ON DELETE CASCADE,
  ADD CONSTRAINT "timeline_entries_child_check" CHECK (((kind = 'note') = (child_id IS NULL))),
  ADD CONSTRAINT "timeline_entries_id_child_id_key" UNIQUE (id, child_id);
CREATE INDEX timeline_entries_child ON public.timeline_entries USING btree (child_id);

-- 3. bottle_feeds and breastfeeds ----------------------------------------------------------------

CREATE TABLE "public"."bottle_feeds" (
  "timeline_entry_id" uuid            NOT NULL,
  "oz"                numeric(4,1)    NOT NULL,
  "milk"              "public"."milk" NOT NULL,
  CONSTRAINT "bottle_feeds_pkey" PRIMARY KEY (timeline_entry_id),
  CONSTRAINT "bottle_feeds_timeline_entry_id_fkey" FOREIGN KEY (timeline_entry_id)
    REFERENCES public.timeline_entries(id) ON DELETE CASCADE
);

INSERT INTO "public"."bottle_feeds" (timeline_entry_id, oz, milk)
SELECT entry.id, feed.oz, feed.milk::"public"."milk"
FROM "public"."timeline_entries" entry
JOIN "public"."feeds" feed ON feed.session_id = entry.id
WHERE entry.kind = 'bottle';

-- child_id repeats the entry's baby so "one going per baby" can be a unique index here.
CREATE TABLE "public"."breastfeeds" (
  "timeline_entry_id" uuid                     NOT NULL,
  "child_id"          uuid                     NOT NULL,
  "ended_at"          timestamp with time zone,
  "paused_seconds"    integer                  NOT NULL DEFAULT 0,
  "paused_since"      timestamp with time zone,
  CONSTRAINT "breastfeeds_pkey" PRIMARY KEY (timeline_entry_id),
  -- Makes the link below read as one-to-one to the API and the generated types.
  CONSTRAINT "breastfeeds_timeline_entry_id_child_id_key" UNIQUE (timeline_entry_id, child_id),
  CONSTRAINT "breastfeeds_timeline_entry_fkey" FOREIGN KEY (timeline_entry_id, child_id)
    REFERENCES public.timeline_entries(id, child_id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "breastfeeds_paused_seconds_check" CHECK ((paused_seconds >= 0))
);

-- paused_seconds is set so that end - start - paused is exactly the minutes it was saved with.
INSERT INTO "public"."breastfeeds" (timeline_entry_id, child_id, ended_at, paused_seconds, paused_since)
SELECT
  entry.id,
  entry.child_id,
  ended.ended_at,
  CASE
    WHEN entry.status = 'done' AND feed.minutes IS NOT NULL
      THEN greatest(0, round(extract(epoch FROM ended.ended_at - coalesce(feed.started_at, entry.at))) - feed.minutes * 60)::integer
    ELSE coalesce(feed.paused_seconds, 0)
  END,
  CASE WHEN entry.status = 'running' THEN feed.paused_since END
FROM "public"."timeline_entries" entry
JOIN "public"."feeds" feed ON feed.session_id = entry.id
CROSS JOIN LATERAL (
  SELECT CASE
    WHEN entry.status = 'running' THEN NULL
    ELSE coalesce(
      feed.ended_at,
      entry.ended_at,
      coalesce(feed.started_at, entry.at) + make_interval(mins => coalesce(feed.minutes, 0))
    )
  END AS ended_at
) ended
WHERE entry.kind = 'breast';

UPDATE "public"."timeline_entries" entry
SET at = feed.started_at
FROM "public"."feeds" feed
WHERE feed.session_id = entry.id
  AND entry.kind = 'breast'
  AND feed.started_at IS NOT NULL;

DROP TABLE "public"."feeds";

ALTER TABLE "public"."timeline_entries" DROP CONSTRAINT "sessions_status_check";
ALTER TABLE "public"."timeline_entries" DROP COLUMN "status";
ALTER TABLE "public"."timeline_entries" DROP COLUMN "ended_at";

-- 4. One breastfeed going per baby ---------------------------------------------------------------

CREATE UNIQUE INDEX breastfeeds_one_going_per_child ON public.breastfeeds USING btree (child_id)
  WHERE (ended_at IS NULL);

CREATE POLICY "household members" ON "public"."bottle_feeds"
  FOR ALL
  TO "authenticated"
  USING ((EXISTS ( SELECT 1
   FROM public.timeline_entries entry
  WHERE ((entry.id = bottle_feeds.timeline_entry_id) AND (entry.household_id IN ( SELECT public.my_household_ids() AS my_household_ids))))))
  WITH CHECK ((EXISTS ( SELECT 1
   FROM public.timeline_entries entry
  WHERE ((entry.id = bottle_feeds.timeline_entry_id) AND (entry.household_id IN ( SELECT public.my_household_ids() AS my_household_ids))))));
CREATE POLICY "household members" ON "public"."breastfeeds"
  FOR ALL
  TO "authenticated"
  USING ((EXISTS ( SELECT 1
   FROM public.timeline_entries entry
  WHERE ((entry.id = breastfeeds.timeline_entry_id) AND (entry.household_id IN ( SELECT public.my_household_ids() AS my_household_ids))))))
  WITH CHECK ((EXISTS ( SELECT 1
   FROM public.timeline_entries entry
  WHERE ((entry.id = breastfeeds.timeline_entry_id) AND (entry.household_id IN ( SELECT public.my_household_ids() AS my_household_ids))))));

REVOKE ALL ON TABLE "public"."bottle_feeds" FROM "anon";
REVOKE ALL ON TABLE "public"."breastfeeds" FROM "anon";
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "public"."bottle_feeds" TO "authenticated";
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE "public"."breastfeeds" TO "authenticated";

ALTER PUBLICATION "supabase_realtime" ADD TABLE "public"."bottle_feeds";
ALTER PUBLICATION "supabase_realtime" ADD TABLE "public"."breastfeeds";

-- 5. Saving an entry with its kind's row, in one transaction -------------------------------------
-- security invoker: they run as the signed-in parent, so the household rules still apply.

CREATE TYPE "public"."bottle_to_save" AS (
  "child_id" uuid,
  "oz"       numeric(4,1),
  "milk"     "public"."milk",
  "note"     text
);

CREATE FUNCTION "public"."save_bottles"("at" timestamp with time zone, "bottles" "public"."bottle_to_save"[])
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
    INSERT INTO public.timeline_entries (household_id, kind, child_id, at, note)
    SELECT child.household_id, 'bottle', child.id, save_bottles.at, nullif(trim(bottle.note), '')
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

-- Without ended_at it's going (Start); with it, it's finished. 23505 if the baby has one going.
CREATE FUNCTION "public"."save_breastfeed"(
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
  INSERT INTO public.timeline_entries (household_id, kind, child_id, at, note)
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

CREATE FUNCTION "public"."finish_breastfeed"(
  "timeline_entry_id" uuid,
  "ended_at"          timestamp with time zone,
  "note"              text
)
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
  SET note = nullif(trim(finish_breastfeed.note), ''), created_by = auth.uid()
  WHERE timeline_entries.id = finish_breastfeed.timeline_entry_id;
END;
$function$;

REVOKE ALL ON FUNCTION "public"."save_bottles"(timestamp with time zone, "public"."bottle_to_save"[]) FROM PUBLIC, "anon";
REVOKE ALL ON FUNCTION "public"."save_breastfeed"(uuid, timestamp with time zone, integer, timestamp with time zone, text) FROM PUBLIC, "anon";
REVOKE ALL ON FUNCTION "public"."finish_breastfeed"(uuid, timestamp with time zone, text) FROM PUBLIC, "anon";
GRANT EXECUTE ON FUNCTION "public"."save_bottles"(timestamp with time zone, "public"."bottle_to_save"[]) TO "authenticated";
GRANT EXECUTE ON FUNCTION "public"."save_breastfeed"(uuid, timestamp with time zone, integer, timestamp with time zone, text) TO "authenticated";
GRANT EXECUTE ON FUNCTION "public"."finish_breastfeed"(uuid, timestamp with time zone, text) TO "authenticated";

-- 6. A parent's Appearance setting is an enum too, like kind and milk -----------------------------

CREATE TYPE "public"."appearance" AS ENUM ('system', 'light', 'dark');
ALTER TABLE "public"."account_settings" DROP CONSTRAINT "account_settings_appearance_check";
ALTER TABLE "public"."account_settings" ALTER COLUMN "appearance" DROP DEFAULT;
ALTER TABLE "public"."account_settings"
  ALTER COLUMN "appearance" TYPE "public"."appearance" USING appearance::"public"."appearance";
ALTER TABLE "public"."account_settings" ALTER COLUMN "appearance" SET DEFAULT 'system';
