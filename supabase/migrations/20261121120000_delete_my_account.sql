-- Delete account: a signed-in user deletes their own login.
--
-- Deleting the auth.users row cascades to their membership (household_members), their settings
-- (account_settings) and their invite-code attempts; entries and invites they made keep going with
-- created_by set to null. If they were the household's last member, the
-- delete_household_when_last_member_leaves trigger then deletes the household, which cascades to
-- its babies, entries and invites.

CREATE FUNCTION "public"."delete_my_account"()
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO ''
  AS $function$
BEGIN
  DELETE FROM auth.users app_user WHERE app_user.id = auth.uid();
END;
$function$;

REVOKE ALL ON FUNCTION "public"."delete_my_account"() FROM PUBLIC, "anon";
GRANT EXECUTE ON FUNCTION "public"."delete_my_account"() TO "authenticated";
