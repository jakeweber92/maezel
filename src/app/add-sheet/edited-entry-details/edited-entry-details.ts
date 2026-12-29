import {
  Component,
  computed,
  inject,
  input,
  InputSignal,
  output,
  OutputEmitterRef,
  Signal,
} from '@angular/core';
import { IonItem } from '@ionic/angular/ion-item';
import { IonLabel } from '@ionic/angular/ion-label';
import { IonList } from '@ionic/angular/ion-list';
import { IonNote } from '@ionic/angular/ion-note';
import { ClockService } from '../../core/clock.service';
import { HouseholdService } from '../../core/household.service';
import { formatDayAndTime } from '../../core/time';
import { TimelineService } from '../../core/timeline.service';
import { TimelineEntryRow } from '../../database/database-rows';
import { ConfirmDialog } from '../../shared/confirm-dialog';

/** One line of an entry's history, e.g. "Added by Jake" at 1:40 PM. */
interface EntryHistoryLine {
  label: string;
  happenedAt: string;
}

/**
 * Under an edited entry's form: who added it and when, who last edited it and when, and Delete
 * Entry, which asks first and then deletes every baby's entry on the timeline line.
 */
@Component({
  selector: 'app-edited-entry-details',
  imports: [IonItem, IonLabel, IonList, IonNote],
  template: `
    <ion-list [inset]="true">
      @for (historyLine of historyLines(); track historyLine.label) {
        <ion-item>
          <ion-label>{{ historyLine.label }}</ion-label>
          <ion-note slot="end">{{
            formatDayAndTime(historyLine.happenedAt, clock.nowMs())
          }}</ion-note>
        </ion-item>
      }
      <ion-item
        [button]="true"
        [detail]="false"
        [disabled]="timelineService.isSaving()"
        (click)="deleteEntries()"
      >
        <ion-label color="danger">Delete Entry</ion-label>
      </ion-item>
    </ion-list>
  `,
})
export class EditedEntryDetails {
  private readonly householdService: HouseholdService = inject(HouseholdService);
  private readonly confirmDialog: ConfirmDialog = inject(ConfirmDialog);
  protected readonly timelineService: TimelineService = inject(TimelineService);
  protected readonly clock: ClockService = inject(ClockService);

  /** The timeline line's entries being edited (one per baby). */
  readonly entries: InputSignal<TimelineEntryRow[]> = input.required<TimelineEntryRow[]>();
  /** The entries were deleted: the sheet closes. */
  readonly deleted: OutputEmitterRef<void> = output<void>();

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

  protected async deleteEntries(): Promise<void> {
    const isConfirmed: boolean = await this.confirmDialog.ask({
      header: 'Delete this entry?',
      message: "It's removed for everyone in your household.",
      confirmText: 'Delete',
    });
    if (!isConfirmed) return;
    const timelineEntryIds: string[] = this.entries().map((entry: TimelineEntryRow) => entry.id);
    // On failure the sheet stays open and shows timelineService.error in a toast.
    const isDeleted: boolean = await this.timelineService.deleteTimelineEntries(timelineEntryIds);
    if (isDeleted) this.deleted.emit();
  }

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
