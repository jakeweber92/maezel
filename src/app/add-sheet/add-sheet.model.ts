import { TimelineEntryKind } from '../core/models';

/** Which tab of the add sheet is showing. */
export type SheetMode = 'bottle' | 'breast' | 'diaper' | 'sleep' | 'note';

/**
 * What the sheet shows: the tabs, to add something new; or entries to edit, from a timeline line
 * or a running banner (the feeds or sleeps going on now).
 */
export type SheetContent =
  { view: 'add' } | { view: 'edit'; kind: TimelineEntryKind; entryIds: string[] };

export const ADD_CONTENT: SheetContent = { view: 'add' };
