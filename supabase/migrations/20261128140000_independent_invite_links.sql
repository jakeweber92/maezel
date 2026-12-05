-- Invite links are independent: making one no longer expires the household's others, and a member
-- can delete an unused one.

-- Makes a new invite. The household's other open invites keep working.
CREATE OR REPLACE FUNCTION "public"."save_household_invite"()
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

-- Deletes one of the caller's household's unused invites. Any other code does nothing.
CREATE FUNCTION "public"."delete_household_invite"("invite_code" text)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
BEGIN
  DELETE FROM public.household_invites invite
  WHERE invite.code = delete_household_invite.invite_code
    AND invite.accepted_at IS NULL
    AND invite.household_id IN (
      SELECT member.household_id
      FROM public.household_members member
      WHERE member.user_id = auth.uid()
    );
END;
$function$;

REVOKE ALL ON FUNCTION "public"."delete_household_invite"(text) FROM PUBLIC, "anon";
GRANT EXECUTE ON FUNCTION "public"."delete_household_invite"(text) TO "authenticated";
