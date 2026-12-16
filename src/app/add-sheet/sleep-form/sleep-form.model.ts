/** What the sleep form holds that isn't saved yet. */
export interface SleepFormModel {
  /** One entry per child, in the same order as the form's children. */
  children: SleepEntryModel[];
}

/** One child's picked Woke up time, used by End Sleep. '' means not set (End Sleep ends now). */
export interface SleepEntryModel {
  childId: string;
  /** "2026-10-07T15:10" (local). */
  wokeUpAt: string;
}
