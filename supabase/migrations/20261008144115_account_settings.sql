-- Each parent's own settings, saved to their account so they follow them to any phone.
-- One row per login, created the first time they change a setting (no row means the defaults).
--   appearance: 'system' (follow the phone's light/dark mode), 'light' or 'dark'.

CREATE TABLE "public"."account_settings" (
  "user_id"    uuid                     NOT NULL,
  "appearance" text                     NOT NULL DEFAULT 'system',
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "account_settings_pkey" PRIMARY KEY (user_id),
  CONSTRAINT "account_settings_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  CONSTRAINT "account_settings_appearance_check" CHECK (appearance IN ('system', 'light', 'dark'))
);

ALTER TABLE "public"."account_settings"
  ENABLE ROW LEVEL SECURITY;

-- A parent can only read and write their own row.
CREATE POLICY "own settings" ON "public"."account_settings"
  FOR ALL
  TO "authenticated"
  USING ((user_id = auth.uid()))
  WITH CHECK ((user_id = auth.uid()));

REVOKE ALL ON TABLE "public"."account_settings" FROM "anon";
REVOKE ALL ON TABLE "public"."account_settings" FROM "authenticated";
GRANT SELECT, INSERT, UPDATE ON TABLE "public"."account_settings" TO "authenticated";
