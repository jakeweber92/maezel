import { toDateTimeValue } from '../core/time';
import { ChildRow, TimelineEntryRow } from '../database/database-rows';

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

/** A saved time as the baby's own pick, or null when it's the same as the shared time. */
export function getOwnTime(savedAt: string | null, sharedTime: string): string | null {
  if (savedAt === null) return null;
  const savedTime: string = toDateTimeValue(new Date(savedAt));
  if (savedTime === sharedTime) return null;
  return savedTime;
}
