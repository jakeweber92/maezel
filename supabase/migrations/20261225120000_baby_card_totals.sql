-- Which "Last 24 h" totals a parent's home cards show. Number of feeds and total sleep are on
-- until the parent turns them off; bottle ounces, breastfeed minutes, wet and dirty diapers are off.

ALTER TABLE public.account_settings
  ADD COLUMN shows_feed_count_on_cards boolean NOT NULL DEFAULT true,
  ADD COLUMN shows_pee_count_on_cards boolean NOT NULL DEFAULT false,
  ADD COLUMN shows_poop_count_on_cards boolean NOT NULL DEFAULT false,
  ADD COLUMN shows_bottle_oz_on_cards boolean NOT NULL DEFAULT false,
  ADD COLUMN shows_breastfeed_minutes_on_cards boolean NOT NULL DEFAULT false,
  ADD COLUMN shows_sleep_total_on_cards boolean NOT NULL DEFAULT true;
