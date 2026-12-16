/** Everything the sleep form edits. */
export interface SleepFormModel {
  /** One entry per child, in the same order as the form's children. */
  children: SleepEntryModel[];
}

/** One child's sleep logged after the fact. '' means not set. */
export interface SleepEntryModel {
  childId: string;
  /** "2026-10-07T13:40" (local). */
  fellAsleepAt: string;
  /** "2026-10-07T15:10" (local); '' with only Fell asleep set means the sleep is still going. */
  wokeUpAt: string;
}
