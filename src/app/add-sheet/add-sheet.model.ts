import { TimelineEntryKind } from '../core/models';

/** Which tab of the add sheet is showing. */
export type SheetMode = 'bottle' | 'breast' | 'diaper' | 'sleep' | 'note';

/** On the Breast and Sleep tabs: the live timer, or something that already happened. */
export type TimerOrPast = 'timer' | 'past';

/** What the sheet shows: the tabs, to add something new; or a timeline line's entries, to edit. */
export type SheetContent =
  { view: 'add' } | { view: 'edit'; kind: TimelineEntryKind; entryIds: string[] };

export const ADD_CONTENT: SheetContent = { view: 'add' };
