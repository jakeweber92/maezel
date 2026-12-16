import { BabyCardSettingsRow } from '../../database/database-rows';

/** One line a baby card can show, and its switch's label in the profile. */
export interface BabyCardLineChoice {
  setting: keyof BabyCardSettingsRow;
  label: string;
}

export const BABY_CARD_LINE_CHOICES: BabyCardLineChoice[] = [
  { setting: 'shows_last_feed_on_cards', label: 'Last feed' },
  { setting: 'shows_last_pee_on_cards', label: 'Last wet diaper' },
  { setting: 'shows_last_poop_on_cards', label: 'Last dirty diaper' },
  { setting: 'shows_sleep_on_cards', label: 'Sleep' },
];
