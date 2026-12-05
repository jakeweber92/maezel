-- Households are created and joined only through the functions below. Clients can't add
-- themselves to a household or create one directly. Members add babies from the Household editor;
-- the "household members" policy keeps each one to their own household.

-- 1. One household per login ---------------------------------------------------------------------

ALTER TABLE "public"."household_members"
  ADD CONSTRAINT "household_members_one_per_user" UNIQUE (user_id);

REVOKE INSERT, DELETE ON TABLE "public"."households" FROM "authenticated";

-- 2. Invites -------------------------------------------------------------------------------------

-- Single use, 7 days, at most one open invite per household. Codes are 8 characters, stored
-- uppercase without the dash.
CREATE TABLE "public"."household_invites" (
  "code"         text                     NOT NULL,
  "household_id" uuid                     NOT NULL,
  "created_by"   uuid,
  "created_at"   timestamp with time zone NOT NULL DEFAULT now(),
  "expires_at"   timestamp with time zone NOT NULL DEFAULT (now() + interval '7 days'),
  "accepted_by"  uuid,
  "accepted_at"  timestamp with time zone,
  CONSTRAINT "household_invites_pkey" PRIMARY KEY (code),
  CONSTRAINT "household_invites_household_id_fkey" FOREIGN KEY (household_id)
    REFERENCES public.households(id) ON DELETE CASCADE,
  CONSTRAINT "household_invites_created_by_fkey" FOREIGN KEY (created_by)
    REFERENCES auth.users(id) ON DELETE SET NULL,
  CONSTRAINT "household_invites_accepted_by_fkey" FOREIGN KEY (accepted_by)
    REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE INDEX household_invites_household ON public.household_invites USING btree (household_id);

ALTER TABLE "public"."household_invites" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "household members" ON "public"."household_invites"
  FOR SELECT
  TO "authenticated"
  USING ((household_id IN ( SELECT public.my_household_ids() AS my_household_ids)));

REVOKE ALL ON TABLE "public"."household_invites" FROM "anon", "authenticated";
GRANT SELECT ON TABLE "public"."household_invites" TO "authenticated";

-- Wrong codes, so accept_invite can refuse after 10 in an hour. Only the functions touch it.
CREATE TABLE "public"."invite_code_attempts" (
  "user_id"      uuid                     NOT NULL,
  "attempted_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "invite_code_attempts_user_id_fkey" FOREIGN KEY (user_id)
    REFERENCES auth.users(id) ON DELETE CASCADE
);

CREATE INDEX invite_code_attempts_user_attempted_at
  ON public.invite_code_attempts USING btree (user_id, attempted_at);

ALTER TABLE "public"."invite_code_attempts" ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE "public"."invite_code_attempts" FROM "anon", "authenticated";

-- 3. Functions -----------------------------------------------------------------------------------

CREATE TYPE "public"."baby_to_save" AS (
  "name"  text,
  "color" text
);

-- The babies are saved in order, as slots 1, 2, ...
CREATE FUNCTION "public"."save_household"("display_name" text, "babies" "public"."baby_to_save"[])
  RETURNS uuid
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
DECLARE
  new_household_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not signed in';
  END IF;
  IF EXISTS (SELECT 1 FROM public.household_members member WHERE member.user_id = auth.uid()) THEN
    RAISE EXCEPTION 'You already have a household';
  END IF;

  INSERT INTO public.households (name)
  VALUES ('Our family')
  RETURNING id INTO new_household_id;

  INSERT INTO public.household_members (household_id, user_id, display_name)
  VALUES (new_household_id, auth.uid(), nullif(trim(save_household.display_name), ''));

  INSERT INTO public.children (household_id, slot, name, color)
  SELECT new_household_id, baby.slot, trim(baby.name), baby.color
  FROM unnest(save_household.babies) WITH ORDINALITY AS baby (name, color, slot);

  RETURN new_household_id;
END;
$function$;

-- Expires the household's open invites and makes a new one.
CREATE FUNCTION "public"."save_household_invite"()
  RETURNS TABLE ("code" text, "expires_at" timestamp with time zone)
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
DECLARE
  -- No 0/O, 1/I/L: easy to read out and type.
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  caller_household_id uuid;
  random_bytes bytea;
  new_code text;
BEGIN
  SELECT member.household_id INTO caller_household_id
  FROM public.household_members member
  WHERE member.user_id = auth.uid();
  IF caller_household_id IS NULL THEN
    RAISE EXCEPTION 'You don''t have a household';
  END IF;

  UPDATE public.household_invites invite
  SET expires_at = now()
  WHERE invite.household_id = caller_household_id
    AND invite.accepted_at IS NULL
    AND invite.expires_at > now();

  LOOP
    random_bytes := extensions.gen_random_bytes(8);
    new_code := '';
    FOR character_index IN 0..7 LOOP
      new_code := new_code || substr(alphabet, (get_byte(random_bytes, character_index) % 31) + 1, 1);
    END LOOP;
    BEGIN
      INSERT INTO public.household_invites (code, household_id, created_by)
      VALUES (new_code, caller_household_id, auth.uid());
      EXIT;
    EXCEPTION WHEN unique_violation THEN
      -- The same code twice: pick another.
    END;
  END LOOP;

  RETURN QUERY
  SELECT invite.code, invite.expires_at
  FROM public.household_invites invite
  WHERE invite.code = new_code;
END;
$function$;

-- Returns { "household_id": ... } or { "error": ... }. A wrong code returns rather than raises,
-- so the attempt is recorded. Every wrong code gets the same message.
CREATE FUNCTION "public"."accept_invite"("invite_code" text, "display_name" text)
  RETURNS jsonb
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
DECLARE
  normalized_code text := upper(replace(trim(accept_invite.invite_code), '-', ''));
  invite public.household_invites;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not signed in';
  END IF;
  IF EXISTS (SELECT 1 FROM public.household_members member WHERE member.user_id = auth.uid()) THEN
    RETURN jsonb_build_object('error', 'You already have a household');
  END IF;
  IF (SELECT count(*) FROM public.invite_code_attempts attempt
      WHERE attempt.user_id = auth.uid() AND attempt.attempted_at > now() - interval '1 hour') >= 10 THEN
    RETURN jsonb_build_object('error', 'Too many tries. Try again in an hour.');
  END IF;

  SELECT * INTO invite
  FROM public.household_invites
  WHERE household_invites.code = normalized_code
  FOR UPDATE;

  IF invite.code IS NULL OR invite.accepted_at IS NOT NULL OR invite.expires_at <= now() THEN
    INSERT INTO public.invite_code_attempts (user_id) VALUES (auth.uid());
    RETURN jsonb_build_object('error', 'Invalid or expired code');
  END IF;

  INSERT INTO public.household_members (household_id, user_id, display_name)
  VALUES (invite.household_id, auth.uid(), nullif(trim(accept_invite.display_name), ''));

  UPDATE public.household_invites
  SET accepted_by = auth.uid(), accepted_at = now()
  WHERE household_invites.code = invite.code;

  RETURN jsonb_build_object('household_id', invite.household_id);
END;
$function$;

CREATE FUNCTION "public"."leave_household"()
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
BEGIN
  DELETE FROM public.household_members member WHERE member.user_id = auth.uid();
END;
$function$;

REVOKE ALL ON FUNCTION "public"."save_household"(text, "public"."baby_to_save"[]) FROM PUBLIC, "anon";
REVOKE ALL ON FUNCTION "public"."save_household_invite"() FROM PUBLIC, "anon";
REVOKE ALL ON FUNCTION "public"."accept_invite"(text, text) FROM PUBLIC, "anon";
REVOKE ALL ON FUNCTION "public"."leave_household"() FROM PUBLIC, "anon";
GRANT EXECUTE ON FUNCTION "public"."save_household"(text, "public"."baby_to_save"[]) TO "authenticated";
GRANT EXECUTE ON FUNCTION "public"."save_household_invite"() TO "authenticated";
GRANT EXECUTE ON FUNCTION "public"."accept_invite"(text, text) TO "authenticated";
GRANT EXECUTE ON FUNCTION "public"."leave_household"() TO "authenticated";

-- 4. The last member out takes the household with them -------------------------------------------

-- Covers leaving and account deletion (deleting an auth.users row cascades to its membership).
-- Deleting the household cascades to its babies, entries and invites.
CREATE FUNCTION "public"."delete_household_when_last_member_leaves"()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.household_members member WHERE member.household_id = old.household_id) THEN
    DELETE FROM public.households household WHERE household.id = old.household_id;
  END IF;
  RETURN old;
END;
$function$;

REVOKE ALL ON FUNCTION "public"."delete_household_when_last_member_leaves"() FROM PUBLIC, "anon", "authenticated";

CREATE TRIGGER "delete_household_when_last_member_leaves"
  AFTER DELETE ON "public"."household_members"
  FOR EACH ROW EXECUTE FUNCTION "public"."delete_household_when_last_member_leaves"();

-- 5. The first phone sees the partner join -------------------------------------------------------

ALTER PUBLICATION "supabase_realtime" ADD TABLE "public"."household_members";
