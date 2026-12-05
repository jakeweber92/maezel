-- What an invite link shows once signed in: who sent it, and whether the caller is already in this
-- or another household. Returns { "inviter_name", "is_in_this_household", "is_in_other_household" }
-- or { "error" }. A wrong code counts toward accept_invite's 10 tries an hour, so this can't be
-- used to guess codes. A member of the invite's household reopening it (say, the link they joined
-- with) is told they're already in it, even once it's used or expired.
CREATE FUNCTION "public"."get_household_invite"("invite_code" text)
  RETURNS jsonb
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
DECLARE
  normalized_code text := upper(replace(trim(get_household_invite.invite_code), '-', ''));
  invite public.household_invites;
  caller_household_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Not signed in';
  END IF;
  IF (SELECT count(*) FROM public.invite_code_attempts attempt
      WHERE attempt.user_id = auth.uid() AND attempt.attempted_at > now() - interval '1 hour') >= 10 THEN
    RETURN jsonb_build_object('error', 'Too many tries. Try again in an hour.');
  END IF;

  SELECT * INTO invite
  FROM public.household_invites
  WHERE household_invites.code = normalized_code;

  SELECT member.household_id INTO caller_household_id
  FROM public.household_members member
  WHERE member.user_id = auth.uid();

  IF invite.code IS NULL
    OR (caller_household_id IS DISTINCT FROM invite.household_id
      AND (invite.accepted_at IS NOT NULL OR invite.expires_at <= now())) THEN
    INSERT INTO public.invite_code_attempts (user_id) VALUES (auth.uid());
    RETURN jsonb_build_object('error', 'This invite has expired or was already used.');
  END IF;

  RETURN jsonb_build_object(
    'inviter_name', (
      SELECT member.display_name
      FROM public.household_members member
      WHERE member.household_id = invite.household_id AND member.user_id = invite.created_by
    ),
    'is_in_this_household', caller_household_id IS NOT DISTINCT FROM invite.household_id,
    'is_in_other_household', caller_household_id IS NOT NULL
      AND caller_household_id <> invite.household_id
  );
END;
$function$;

REVOKE ALL ON FUNCTION "public"."get_household_invite"(text) FROM PUBLIC, "anon";
GRANT EXECUTE ON FUNCTION "public"."get_household_invite"(text) TO "authenticated";
