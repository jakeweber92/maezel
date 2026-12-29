import { TimelineEntryKind } from '../core/models';

/** Which tab of the add sheet is showing. */
export type SheetMode = 'bottle' | 'breast' | 'diaper' | 'sleep' | 'note';

/**
 * What the sheet shows: the tabs, to add something new; entries to edit, from a timeline line or
 * the Sleeping banner; or the feeds going now with every baby's stopwatch, from the Breastfeeding
 * banner or a Start on the Breast tab (so a second baby can start while the first feeds).
 */
export type SheetContent =
  | { view: 'add' }
  | { view: 'edit'; kind: TimelineEntryKind; entryIds: string[] }
  | { view: 'feeding' };

export const ADD_CONTENT: SheetContent = { view: 'add' };
