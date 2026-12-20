/** What the sleep form holds that isn't saved yet. Times are "2026-10-07T15:10" (local), '' for now. */
export interface SleepFormModel {
  /** Start Both's time. */
  sharedFellAsleepAt: string;
  /** End Both's time. */
  sharedWokeUpAt: string;
  /** One entry per child, in the same order as the form's children. */
  children: SleepEntryModel[];
}

/** One baby's own times, used by their Start Sleep and End Sleep. */
export interface SleepEntryModel {
  childId: string;
  fellAsleepAt: string;
  wokeUpAt: string;
}
