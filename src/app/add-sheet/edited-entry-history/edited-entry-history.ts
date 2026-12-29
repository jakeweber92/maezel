import { Component, computed, inject, input, InputSignal, Signal } from '@angular/core';
import { ClockService } from '../../core/clock.service';
import { HouseholdService } from '../../core/household.service';
import { formatDayAndTime } from '../../core/time';
import { TimelineEntryRow } from '../../database/database-rows';

/** One line of an entry's history, e.g. "Added by Jake · 1:40 PM". */
interface EntryHistoryLine {
  label: string;
  happenedAt: string;
}

/**
 * Above an edited entry's form, muted at the top right: who added it and when, and who last edited
 * it and when.
 */
@Component({
  selector: 'app-edited-entry-history',
  template: `
    <div class="ion-padding-horizontal ion-padding-top muted pb-2 text-end text-sm">
      @for (historyLine of historyLines(); track historyLine.label) {
        <p class="m-0">
          {{ historyLine.label }} · {{ formatDayAndTime(historyLine.happenedAt, clock.nowMs()) }}
        </p>
      }
    </div>
  `,
})
export class EditedEntryHistory {
  private readonly householdService: HouseholdService = inject(HouseholdService);
  protected readonly clock: ClockService = inject(ClockService);

  /** The timeline line's entries being edited (one per baby). */
  readonly entries: InputSignal<TimelineEntryRow[]> = input.required<TimelineEntryRow[]>();

  /** "Added by Jake", then "Last edited by Sam" once it's been edited. */
  protected readonly historyLines: Signal<EntryHistoryLine[]> = computed(() => {
    const entries: TimelineEntryRow[] = this.entries();
    const historyLines: EntryHistoryLine[] = [];
    // A line's entries are added together, so the first one says who added them.
    const addedEntry: TimelineEntryRow | undefined = entries[0];
    if (addedEntry) {
      historyLines.push({
        label: this.getByLabel('Added', addedEntry.created_by),
        happenedAt: addedEntry.created_at,
      });
    }
    const lastEditedEntry: TimelineEntryRow | undefined = getEditedEntriesNewestFirst(entries)[0];
    if (lastEditedEntry?.edited_at) {
      historyLines.push({
        label: this.getByLabel('Last edited', lastEditedEntry.edited_by),
        happenedAt: lastEditedEntry.edited_at,
      });
    }
    return historyLines;
  });

  protected readonly formatDayAndTime: typeof formatDayAndTime = formatDayAndTime;

  /** "Added by Jake", or just "Added" when the member's name isn't known (e.g. they left). */
  private getByLabel(action: string, userId: string | null): string {
    const memberNamesByUserId: Record<string, string> = this.householdService.memberNamesByUserId();
    const memberName: string | undefined = memberNamesByUserId[userId ?? ''];
    if (memberName !== undefined) return `${action} by ${memberName}`;
    return action;
  }
}

function getEditedEntriesNewestFirst(entries: TimelineEntryRow[]): TimelineEntryRow[] {
  return entries
    .filter((entry: TimelineEntryRow) => entry.edited_at !== null)
    .sort(
      (a: TimelineEntryRow, b: TimelineEntryRow) =>
        Date.parse(b.edited_at ?? '') - Date.parse(a.edited_at ?? ''),
    );
}
