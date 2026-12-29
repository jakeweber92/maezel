import { toDateTimeValue } from '../core/time';
import { ChildRow, TimelineEntryRow } from '../database/database-rows';
import { SheetContent } from './add-sheet.model';

/** The timeline line's entries being edited; none when adding. */
export function getEditedEntryIds(content: SheetContent): string[] {
  if (content.view === 'edit') return content.entryIds;
  return [];
}

/** The babies the edited entries are for, in household order. */
export function getEditedChildren(
  householdChildren: ChildRow[],
  editedEntries: TimelineEntryRow[],
): ChildRow[] {
  return householdChildren.filter((child: ChildRow) =>
    editedEntries.some((entry: TimelineEntryRow) => entry.child_id === child.id),
  );
}

/** The baby's entry among the edited ones (a timeline line has at most one per baby). */
export function getEntryForChild(
  editedEntries: TimelineEntryRow[],
  childId: string,
): TimelineEntryRow | null {
  return editedEntries.find((entry: TimelineEntryRow) => entry.child_id === childId) ?? null;
}

/** A saved time as a picked one on the wheels, or null when there's none. */
export function getPickedTime(savedAt: string | null): string | null {
  if (savedAt === null) return null;
  return toDateTimeValue(new Date(savedAt));
}
