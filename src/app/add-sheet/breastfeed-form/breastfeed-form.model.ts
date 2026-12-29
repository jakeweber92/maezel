import { UnsavedBreastfeed } from '../../core/models';

/** What the breastfeed form holds that isn't saved yet: each baby's start and how long. */
export interface BreastfeedFormModel {
  /** The start every baby follows until theirs is picked, or null. */
  sharedStartedAt: string | null;
  /** One entry per child, in the same order as the form's children. */
  children: UnsavedBreastfeed[];
}

/** When a feed started and ended, in milliseconds; a feed going (or about to start) never ends. */
export interface FeedTimes {
  startMs: number;
  endMs: number;
}
