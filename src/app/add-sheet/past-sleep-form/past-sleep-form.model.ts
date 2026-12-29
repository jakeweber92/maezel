import { toDateTimeValue } from '../../core/time';
import { ChildRow, TimelineEntryRow } from '../../database/database-rows';
import { getEntryForChild } from '../edited-entries';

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

/** A new past sleep: nothing picked; an only child is included, with several each starts off. */
export function createNewPastSleepModel(children: ChildRow[]): PastSleepFormModel {
  return {
    sharedFellAsleepAt: '',
    sharedWokeUpAt: '',
    children: children.map((child: ChildRow): PastSleepEntryModel => ({
      childId: child.id,
      isIncluded: children.length === 1,
      fellAsleepAt: null,
      wokeUpAt: null,
    })),
  };
}

/** A timeline line's sleeps as they were saved, as each baby's own times (they can end apart). */
export function createEditedPastSleepModel(
  children: ChildRow[],
  editedSleeps: TimelineEntryRow[],
): PastSleepFormModel {
  return {
    sharedFellAsleepAt: '',
    sharedWokeUpAt: '',
    children: children.map((child: ChildRow): PastSleepEntryModel => {
      const editedSleep: TimelineEntryRow | null = getEntryForChild(editedSleeps, child.id);
      return {
        childId: child.id,
        isIncluded: true,
        fellAsleepAt: getPickedTime(editedSleep?.happened_at ?? null),
        wokeUpAt: getPickedTime(editedSleep?.sleeps?.ended_at ?? null),
      };
    }),
  };
}

/** A saved time as a picked one on the wheels, or null when there's none. */
function getPickedTime(savedAt: string | null): string | null {
  if (savedAt === null) return null;
  return toDateTimeValue(new Date(savedAt));
}
