import { Milk } from '../../core/models';

/** Everything the bottle form edits. */
export interface BottleFormModel {
  /** "2026-10-07T13:40" (local) from the Time picker. */
  happenedAt: string;
  /** One entry per child, in the same order as the form's children. */
  children: BottleEntryModel[];
}

/** One child's values in the bottle form. Each included child is saved as their own entry. */
export interface BottleEntryModel {
  childId: string;
  /** Whether this child is part of this feed (the toggle on their card). */
  isIncluded: boolean;
  milk: Milk;
  oz: number;
  /** This baby's own time, or null while it follows the form's Time. */
  happenedAt: string | null;
}
