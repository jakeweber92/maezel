/** What the sleep timer holds that isn't saved yet. Times are "2026-10-07T15:10" (local). */
export interface SleepFormModel {
  /** The Fell asleep time every awake baby follows; '' means not set (now). */
  sharedFellAsleepAt: string;
  /** The Woke up time every asleep baby follows; '' means not set (now). */
  sharedWokeUpAt: string;
  /** One entry per child, in the same order as the form's children. */
  children: SleepEntryModel[];
}

/**
 * One baby's own times (Fell asleep while awake, Woke up while asleep), or null while they follow
 * the shared ones.
 */
export interface SleepEntryModel {
  childId: string;
  fellAsleepAt: string | null;
  wokeUpAt: string | null;
}
