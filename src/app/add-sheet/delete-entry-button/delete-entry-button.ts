import { Component, inject, input, InputSignal, output, OutputEmitterRef } from '@angular/core';
import { IonItem } from '@ionic/angular/ion-item';
import { IonLabel } from '@ionic/angular/ion-label';
import { IonList } from '@ionic/angular/ion-list';
import { TimelineService } from '../../core/timeline.service';
import { TimelineEntryRow } from '../../database/database-rows';
import { ConfirmDialog } from '../../shared/confirm-dialog';

/**
 * Under an edited entry's form: a red Delete Entry, which asks first and then deletes every baby's
 * entry on the timeline line.
 */
@Component({
  selector: 'app-delete-entry-button',
  imports: [IonItem, IonLabel, IonList],
  template: `
    <ion-list [inset]="true">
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
export class DeleteEntryButton {
  private readonly confirmDialog: ConfirmDialog = inject(ConfirmDialog);
  protected readonly timelineService: TimelineService = inject(TimelineService);

  /** The timeline line's entries being edited (one per baby). */
  readonly entries: InputSignal<TimelineEntryRow[]> = input.required<TimelineEntryRow[]>();
  /** The entries were deleted: the sheet closes. */
  readonly deleted: OutputEmitterRef<void> = output<void>();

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
}
