import { BabyCardSettingsRow } from '../../database/database-rows';

/** One line a baby card can show, and its switch's label in the profile. */
export interface BabyCardLineChoice {
  setting: keyof BabyCardSettingsRow;
  label: string;
}

/** The "Since last" lines: how long since each. */
export const SINCE_LAST_LINE_CHOICES: BabyCardLineChoice[] = [
  { setting: 'shows_last_feed_on_cards', label: 'Last feed' },
  { setting: 'shows_last_pee_on_cards', label: 'Last wet diaper' },
  { setting: 'shows_last_poop_on_cards', label: 'Last dirty diaper' },
  { setting: 'shows_sleep_on_cards', label: 'Sleep' },
];

/** The "Last 24 h" lines: totals. */
export const LAST_DAY_LINE_CHOICES: BabyCardLineChoice[] = [
  { setting: 'shows_feed_count_on_cards', label: 'Number of feeds' },
  { setting: 'shows_bottle_oz_on_cards', label: 'Bottle ounces' },
  { setting: 'shows_breastfeed_minutes_on_cards', label: 'Breastfeed minutes' },
  { setting: 'shows_pee_count_on_cards', label: 'Wet diapers' },
  { setting: 'shows_poop_count_on_cards', label: 'Dirty diapers' },
  { setting: 'shows_sleep_total_on_cards', label: 'Total sleep' },
];

/** A heading over its switches. */
export interface BabyCardLineChoiceGroup {
  heading: string;
  choices: BabyCardLineChoice[];
}

export const BABY_CARD_LINE_CHOICE_GROUPS: BabyCardLineChoiceGroup[] = [
  { heading: 'Baby cards: since last', choices: SINCE_LAST_LINE_CHOICES },
  { heading: 'Baby cards: last 24 h', choices: LAST_DAY_LINE_CHOICES },
];
