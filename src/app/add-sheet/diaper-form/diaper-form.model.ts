import { DiaperContents } from '../../core/models';

/** Everything the diaper form edits. */
export interface DiaperFormModel {
  /** "2026-10-07T13:40" (local) from the Time picker. */
  happenedAt: string;
  /** One entry per child, in the same order as the form's children. */
  children: DiaperChangeEntryModel[];
}

/** One child's values in the diaper form. Each included child is saved as their own entry. */
export interface DiaperChangeEntryModel {
  childId: string;
  /** Whether this child is part of this change (the toggle on their card). */
  isIncluded: boolean;
  /** null until Wet, Dirty or Both is picked. */
  contents: DiaperContents | null;
  /** This baby's own time, or null while it follows the form's Time. */
  happenedAt: string | null;
}
