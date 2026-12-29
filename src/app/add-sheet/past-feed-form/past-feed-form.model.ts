import { getBreastfeedMinutes } from '../../core/breastfeed.service';
import { ChildRow, TimelineEntryRow } from '../../database/database-rows';
import { getEntryForChild, getPickedTime } from '../edited-entries';

/** What the past feed form holds that isn't saved yet. Times are "2026-10-07T15:10" (local). */
export interface PastFeedFormModel {
  /** The Started time every baby follows until theirs is picked; '' means not picked. */
  sharedStartedAt: string;
  /** How long every baby follows until theirs is picked; 0 means not picked. */
  sharedMinutes: number;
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
  /** This baby's own how long, or null while it follows the shared one. */
  minutes: number | null;
}

/** When a feed started and ended, in milliseconds; a feed going never ends. */
export interface FeedTimes {
  startMs: number;
  endMs: number;
}

/** A new past feed: nothing picked; an only child is included, with several each starts off. */
export function createNewPastFeedModel(children: ChildRow[]): PastFeedFormModel {
  return {
    sharedStartedAt: '',
    sharedMinutes: 0,
    children: children.map((child: ChildRow): PastFeedEntryModel => ({
      childId: child.id,
      isIncluded: children.length === 1,
      startedAt: null,
      minutes: null,
    })),
  };
}

/** A timeline line's feeds as they were saved, as each baby's own start and how long. */
export function createEditedPastFeedModel(
  children: ChildRow[],
  editedBreastfeeds: TimelineEntryRow[],
  nowMs: number,
): PastFeedFormModel {
  return {
    sharedStartedAt: '',
    sharedMinutes: 0,
    children: children.map((child: ChildRow): PastFeedEntryModel => {
      const editedBreastfeed: TimelineEntryRow | null = getEntryForChild(
        editedBreastfeeds,
        child.id,
      );
      let minutes: number = 0;
      if (editedBreastfeed?.breastfeeds) {
        minutes = getBreastfeedMinutes(
          editedBreastfeed.happened_at,
          editedBreastfeed.breastfeeds,
          nowMs,
        );
      }
      return {
        childId: child.id,
        isIncluded: true,
        startedAt: getPickedTime(editedBreastfeed?.happened_at ?? null),
        minutes,
      };
    }),
  };
}
