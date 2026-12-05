SET local check_function_bodies = off;

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" REVOKE ALL ON SEQUENCES FROM "anon";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" REVOKE ALL ON SEQUENCES FROM "authenticated";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" REVOKE ALL ON SEQUENCES FROM "service_role";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" REVOKE ALL ON FUNCTIONS FROM "anon";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" REVOKE ALL ON FUNCTIONS FROM "authenticated";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" REVOKE ALL ON FUNCTIONS FROM "service_role";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" REVOKE ALL ON TABLES FROM "anon";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" REVOKE ALL ON TABLES FROM "authenticated";

CREATE TABLE "public"."breast_segments" (
  "id"         uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "session_id" uuid                     NOT NULL,
  "child_id"   uuid                     NOT NULL,
  "started_at" timestamp with time zone NOT NULL DEFAULT now(),
  "ended_at"   timestamp with time zone,
  CONSTRAINT "breast_segments_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."breast_segments"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."children" (
  "id"           uuid    NOT NULL DEFAULT gen_random_uuid(),
  "household_id" uuid    NOT NULL,
  "slot"         integer NOT NULL,
  "name"         text    NOT NULL,
  "color"        text,
  CONSTRAINT "children_household_id_slot_key" UNIQUE (household_id, slot),
  CONSTRAINT "children_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."children"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."feeds" (
  "id"         uuid         NOT NULL DEFAULT gen_random_uuid(),
  "session_id" uuid         NOT NULL,
  "child_id"   uuid         NOT NULL,
  "milk"       text,
  "oz"         numeric(4,1),
  "minutes"    integer,
  CONSTRAINT "feeds_milk_check" CHECK ((milk = ANY (ARRAY['formula'::text, 'breast_milk'::text]))),
  CONSTRAINT "feeds_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."feeds"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."household_members" (
  "household_id" uuid                     NOT NULL,
  "user_id"      uuid                     NOT NULL,
  "created_at"   timestamp with time zone NOT NULL DEFAULT now(),
  "display_name" text,
  CONSTRAINT "household_members_pkey" PRIMARY KEY (household_id, user_id)
);

ALTER TABLE "public"."household_members"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."households" (
  "id"         uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "name"       text                     NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "households_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."households"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."sessions" (
  "id"           uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "household_id" uuid                     NOT NULL,
  "kind"         text                     NOT NULL,
  "at"           timestamp with time zone NOT NULL DEFAULT now(),
  "ended_at"     timestamp with time zone,
  "status"       text                     NOT NULL DEFAULT 'done'::text,
  "note"         text,
  "created_at"   timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "sessions_check" CHECK (((status = 'done'::text) OR (kind = 'breast'::text))),
  CONSTRAINT "sessions_kind_check" CHECK ((kind = ANY (ARRAY['bottle'::text, 'breast'::text, 'note'::text]))),
  CONSTRAINT "sessions_pkey" PRIMARY KEY (id),
  CONSTRAINT "sessions_status_check" CHECK ((status = ANY (ARRAY['running'::text, 'done'::text]))),
  "created_by"   uuid                     DEFAULT auth.uid()
);

ALTER TABLE "public"."sessions"
  ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.my_household_ids()
  RETURNS SETOF uuid
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
  select household_id from public.household_members where user_id = auth.uid()
$function$;

REVOKE ALL ON FUNCTION "public"."my_household_ids"() FROM PUBLIC, "anon", "service_role";

CREATE OR REPLACE FUNCTION public.rls_auto_enable()
  RETURNS event_trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'pg_catalog'
  AS $function$
DECLARE
  cmd record;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        EXECUTE format('alter table if exists %s enable row level security', cmd.object_identity);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$function$;

REVOKE ALL ON FUNCTION "public"."rls_auto_enable"() FROM "anon", "authenticated", "service_role";

ALTER TABLE "public"."breast_segments"
  ADD CONSTRAINT "breast_segments_child_id_fkey" FOREIGN KEY (child_id) REFERENCES public.children(id) ON DELETE CASCADE;

ALTER TABLE "public"."feeds"
  ADD CONSTRAINT "feeds_child_id_fkey" FOREIGN KEY (child_id) REFERENCES public.children(id) ON DELETE CASCADE;

ALTER TABLE "public"."household_members"
  ADD CONSTRAINT "household_members_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE "public"."children"
  ADD CONSTRAINT "children_household_id_fkey" FOREIGN KEY (household_id) REFERENCES public.households(id) ON DELETE CASCADE;

ALTER TABLE "public"."household_members"
  ADD CONSTRAINT "household_members_household_id_fkey" FOREIGN KEY (household_id) REFERENCES public.households(id) ON DELETE CASCADE;

ALTER TABLE "public"."sessions"
  ADD CONSTRAINT "sessions_household_id_fkey" FOREIGN KEY (household_id) REFERENCES public.households(id) ON DELETE CASCADE;

ALTER TABLE "public"."breast_segments"
  ADD CONSTRAINT "breast_segments_session_id_fkey" FOREIGN KEY (session_id) REFERENCES public.sessions(id) ON DELETE CASCADE;

ALTER TABLE "public"."feeds"
  ADD CONSTRAINT "feeds_session_id_fkey" FOREIGN KEY (session_id) REFERENCES public.sessions(id) ON DELETE CASCADE;

CREATE INDEX breast_segments_session ON public.breast_segments USING btree (session_id);

CREATE INDEX feeds_child ON public.feeds USING btree (child_id);

CREATE INDEX feeds_session ON public.feeds USING btree (session_id);

CREATE INDEX household_members_user ON public.household_members USING btree (user_id);

CREATE INDEX sessions_household_at ON public.sessions USING btree (household_id, at DESC);

CREATE UNIQUE INDEX sessions_one_running_per_household ON public.sessions USING btree (household_id)
  WHERE (status = 'running'::text);

CREATE POLICY "household members" ON "public"."breast_segments"
  FOR ALL
  TO "authenticated"
  USING ((EXISTS ( SELECT 1
   FROM public.sessions s
  WHERE ((s.id = breast_segments.session_id) AND (s.household_id IN ( SELECT public.my_household_ids() AS my_household_ids))))))
  WITH CHECK ((EXISTS ( SELECT 1
   FROM public.sessions s
  WHERE ((s.id = breast_segments.session_id) AND (s.household_id IN ( SELECT public.my_household_ids() AS my_household_ids))))));

CREATE POLICY "household members" ON "public"."children"
  FOR ALL
  TO "authenticated"
  USING ((household_id IN ( SELECT public.my_household_ids() AS my_household_ids)))
  WITH CHECK ((household_id IN ( SELECT public.my_household_ids() AS my_household_ids)));

CREATE POLICY "household members" ON "public"."feeds"
  FOR ALL
  TO "authenticated"
  USING ((EXISTS ( SELECT 1
   FROM public.sessions s
  WHERE ((s.id = feeds.session_id) AND (s.household_id IN ( SELECT public.my_household_ids() AS my_household_ids))))))
  WITH CHECK ((EXISTS ( SELECT 1
   FROM public.sessions s
  WHERE ((s.id = feeds.session_id) AND (s.household_id IN ( SELECT public.my_household_ids() AS my_household_ids))))));

CREATE POLICY "see household members" ON "public"."household_members"
  FOR SELECT
  TO "authenticated"
  USING ((household_id IN ( SELECT public.my_household_ids() AS my_household_ids)));

CREATE POLICY "household members" ON "public"."households"
  FOR ALL
  TO "authenticated"
  USING ((id IN ( SELECT public.my_household_ids() AS my_household_ids)))
  WITH CHECK ((id IN ( SELECT public.my_household_ids() AS my_household_ids)));

CREATE POLICY "household members" ON "public"."sessions"
  FOR ALL
  TO "authenticated"
  USING ((household_id IN ( SELECT public.my_household_ids() AS my_household_ids)))
  WITH CHECK ((household_id IN ( SELECT public.my_household_ids() AS my_household_ids)));

CREATE EVENT TRIGGER "ensure_rls"
  ON ddl_command_end
  WHEN TAG IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
  EXECUTE FUNCTION "public"."rls_auto_enable"();

ALTER PUBLICATION "supabase_realtime" ADD TABLE "public"."breast_segments";

ALTER PUBLICATION "supabase_realtime" ADD TABLE "public"."children";

ALTER PUBLICATION "supabase_realtime" ADD TABLE "public"."feeds";

ALTER PUBLICATION "supabase_realtime" ADD TABLE "public"."households";

ALTER PUBLICATION "supabase_realtime" ADD TABLE "public"."sessions";

GRANT EXECUTE ON FUNCTION "public"."my_household_ids"() TO "authenticated";

REVOKE ALL ON FUNCTION "public"."my_household_ids"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."my_household_ids"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."rls_auto_enable"() TO PUBLIC;

REVOKE ALL ON FUNCTION "public"."rls_auto_enable"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."rls_auto_enable"() TO "postgres";

REVOKE ALL ON TABLE "public"."breast_segments" FROM "anon";

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."breast_segments" TO "anon";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."breast_segments" TO "authenticated";

REVOKE ALL ON TABLE "public"."breast_segments" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."breast_segments" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."breast_segments" TO "service_role";

REVOKE ALL ON TABLE "public"."children" FROM "anon";

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."children" TO "anon";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."children" TO "authenticated";

REVOKE ALL ON TABLE "public"."children" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."children" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."children" TO "service_role";

REVOKE ALL ON TABLE "public"."feeds" FROM "anon";

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."feeds" TO "anon";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."feeds" TO "authenticated";

REVOKE ALL ON TABLE "public"."feeds" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."feeds" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."feeds" TO "service_role";

REVOKE ALL ON TABLE "public"."household_members" FROM "anon";

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."household_members" TO "anon";

REVOKE ALL ON TABLE "public"."household_members" FROM "authenticated";

GRANT MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE "public"."household_members" TO "authenticated";

REVOKE ALL ON TABLE "public"."household_members" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."household_members" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."household_members" TO "service_role";

REVOKE ALL ON TABLE "public"."households" FROM "anon";

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."households" TO "anon";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."households" TO "authenticated";

REVOKE ALL ON TABLE "public"."households" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."households" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."households" TO "service_role";

REVOKE ALL ON TABLE "public"."sessions" FROM "anon";

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."sessions" TO "anon";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."sessions" TO "authenticated";

REVOKE ALL ON TABLE "public"."sessions" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."sessions" TO "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."sessions" TO "service_role";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLES TO "anon";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLES TO "authenticated";

ALTER TABLE "public"."sessions"
  ADD CONSTRAINT "sessions_created_by_fkey" FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;

