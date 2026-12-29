/** What the sleep form holds that isn't saved yet. Times are "2026-10-07T15:10" (local). */
export interface SleepFormModel {
  /** The Fell asleep time every awake baby follows; '' means not set (now). */
  sharedFellAsleepAt: string;
  /** The Woke up time every baby with a Woke up follows; '' means not set (now, or still asleep). */
  sharedWokeUpAt: string;
  /** One entry per child, in the same order as the form's children. */
  children: SleepEntryModel[];
}

/** One baby's own times, or null while they follow the shared ones. */
export interface SleepEntryModel {
  childId: string;
  /** Whether this baby is part of this sleep (the toggle on their card, when adding). */
  isIncluded: boolean;
  fellAsleepAt: string | null;
  wokeUpAt: string | null;
}
