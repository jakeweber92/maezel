import { Tables } from './database.types';

// Database objects: the rows a query brings back. Each is checked against its query where the
// result is read (getDataOrThrow), so a type that doesn't match its select doesn't compile.

export type ChildRow = Tables<'children'>;
export type BottleFeedRow = Tables<'bottle_feeds'>;
export type BreastfeedRow = Tables<'breastfeeds'>;
export type DiaperChangeRow = Tables<'diaper_changes'>;
export type SleepRow = Tables<'sleeps'>;

/** select('*, bottle_feeds(*), breastfeeds(*), diaper_changes(*), sleeps(*)') */
export type TimelineEntryRow = Tables<'timeline_entries'> & {
  bottle_feeds: BottleFeedRow | null;
  breastfeeds: BreastfeedRow | null;
  diaper_changes: DiaperChangeRow | null;
  sleeps: SleepRow | null;
};

/** select('id, sleeps!inner(ended_at)') */
export type SleepSpanRow = Pick<Tables<'timeline_entries'>, 'id'> & {
  sleeps: Pick<SleepRow, 'ended_at'>;
};

/** select('id, breastfeeds!inner(ended_at)') */
export type BreastfeedSpanRow = Pick<Tables<'timeline_entries'>, 'id'> & {
  breastfeeds: Pick<BreastfeedRow, 'ended_at'>;
};

/** An edit's mark on its entry: when, and by whom. */
export type TimelineEntryEditRow = Pick<Tables<'timeline_entries'>, 'edited_at' | 'edited_by'>;

/** select('*, breastfeeds!inner(*)') */
export type RunningBreastfeedRow = Tables<'timeline_entries'> & {
  breastfeeds: BreastfeedRow;
};

/** select('*, sleeps!inner(*)') */
export type SleepEntryRow = Tables<'timeline_entries'> & {
  sleeps: SleepRow;
};

export type HouseholdInviteRow = Pick<Tables<'household_invites'>, 'code' | 'expires_at'>;

/** What accept_invite returns (jsonb, so it isn't checked against the database). */
export interface AcceptInviteResultRow {
  household_id?: string;
  error?: string;
}

/** What get_household_invite returns (jsonb, so it isn't checked against the database). */
export interface HouseholdInviteDetailsRow {
  inviter_name?: string | null;
  is_in_this_household?: boolean;
  is_in_other_household?: boolean;
  error?: string;
}

export type HouseholdMemberNameRow = Pick<Tables<'household_members'>, 'user_id' | 'display_name'>;
export type HouseholdMemberIdRow = Pick<Tables<'household_members'>, 'user_id'>;

export type AccountSettingsRow = Pick<
  Tables<'account_settings'>,
  | 'appearance'
  | 'shows_last_feed_on_cards'
  | 'shows_last_pee_on_cards'
  | 'shows_last_poop_on_cards'
  | 'shows_sleep_on_cards'
  | 'shows_feed_count_on_cards'
  | 'shows_bottle_oz_on_cards'
  | 'shows_breastfeed_minutes_on_cards'
  | 'shows_pee_count_on_cards'
  | 'shows_poop_count_on_cards'
  | 'shows_sleep_total_on_cards'
>;
export type BabyCardSettingsRow = Omit<AccountSettingsRow, 'appearance'>;
