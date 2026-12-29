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
  /** Whether Save saves this baby (the switch on their card): on while asleep, off while awake. */
  isIncluded: boolean;
  fellAsleepAt: string | null;
  wokeUpAt: string | null;
}
