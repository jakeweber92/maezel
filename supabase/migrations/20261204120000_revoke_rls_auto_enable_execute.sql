-- rls_auto_enable is Supabase's event trigger function (turns on RLS for new tables). Event
-- triggers run it themselves, so no role needs to call it directly.
REVOKE EXECUTE ON FUNCTION "public"."rls_auto_enable"() FROM PUBLIC, "anon", "authenticated";
