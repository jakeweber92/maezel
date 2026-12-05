-- Revoke unused table privileges: the baseline gave anon and authenticated TRUNCATE, TRIGGER,
-- REFERENCES and MAINTAIN on every table, and on every new table by default. The app never uses
-- them, and TRUNCATE ignores row level security. SELECT, INSERT, UPDATE and DELETE are unchanged.

REVOKE TRUNCATE, TRIGGER, REFERENCES, MAINTAIN ON TABLE
  "public"."households",
  "public"."household_members",
  "public"."household_invites",
  "public"."invite_code_attempts",
  "public"."children",
  "public"."timeline_entries",
  "public"."bottle_feeds",
  "public"."breastfeeds",
  "public"."diaper_changes",
  "public"."account_settings"
FROM "anon", "authenticated";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" REVOKE MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLES FROM "anon";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" REVOKE MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLES FROM "authenticated";
