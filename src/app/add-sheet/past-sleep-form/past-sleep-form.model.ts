/** What the past sleep form holds that isn't saved yet. Times are "2026-10-07T15:10" (local). */
export interface PastSleepFormModel {
  /** The Fell asleep time every baby follows until theirs is picked; '' means not picked. */
  sharedFellAsleepAt: string;
  /** The Woke up time every baby follows until theirs is picked; '' means not picked. */
  sharedWokeUpAt: string;
  /** One entry per child, in the same order as the form's children. */
  children: PastSleepEntryModel[];
}

/** One baby's past sleep: their own times, or null while they follow the shared ones. */
export interface PastSleepEntryModel {
  childId: string;
  /** Whether this baby is part of this sleep (the switch on their card). */
  isIncluded: boolean;
  fellAsleepAt: string | null;
  wokeUpAt: string | null;
}
