/** What the past feed form holds that isn't saved yet. Times are "2026-10-07T15:10" (local). */
export interface PastFeedFormModel {
  /** The Started time every baby follows until theirs is picked; '' means not picked. */
  sharedStartedAt: string;
  /** One entry per child, in the same order as the form's children. */
  children: PastFeedEntryModel[];
}

/** One baby's past feed. */
export interface PastFeedEntryModel {
  childId: string;
  /** Whether this baby is part of this feed (the switch on their card). */
  isIncluded: boolean;
  /** This baby's own start, or null while it follows the shared one. */
  startedAt: string | null;
  minutes: number;
}

/** When a feed started and ended, in milliseconds; a feed going never ends. */
export interface FeedTimes {
  startMs: number;
  endMs: number;
}
