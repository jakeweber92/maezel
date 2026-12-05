import { Component, input, InputSignal, output, OutputEmitterRef } from '@angular/core';
import { IonItem } from '@ionic/angular/ion-item';
import { IonItemOption } from '@ionic/angular/ion-item-option';
import { IonItemOptions } from '@ionic/angular/ion-item-options';
import { IonItemSliding } from '@ionic/angular/ion-item-sliding';
import { IonLabel } from '@ionic/angular/ion-label';
import { IonNote } from '@ionic/angular/ion-note';
import { BottleFeedEntryBody } from './bottle-feed-entry-body';
import { BreastfeedEntryBody } from './breastfeed-entry-body';
import { DiaperChangeEntryBody } from './diaper-change-entry-body';
import { NoteEntryBody } from './note-entry-body';
import { TimelineRow } from './timeline.model';

/**
 * One timeline entry, as an Ionic list item. The entry is the frame every kind shares: its time,
 * a dot on the timeline's rail, the gap above it (an hour or more) and swipe-to-Delete. The text
 * is its kind's own body (BottleFeedEntryBody, BreastfeedEntryBody, DiaperChangeEntryBody,
 * NoteEntryBody).
 */
@Component({
  selector: 'app-timeline-entry',
  imports: [
    BottleFeedEntryBody,
    BreastfeedEntryBody,
    DiaperChangeEntryBody,
    IonItem,
    IonItemOption,
    IonItemOptions,
    IonItemSliding,
    IonLabel,
    IonNote,
    NoteEntryBody,
  ],
  templateUrl: './timeline-entry.html',
  host: { class: 'block' },
})
export class TimelineEntry {
  readonly row: InputSignal<TimelineRow> = input.required<TimelineRow>();
  /** True while a save is in flight (disables Delete). */
  readonly isBusy: InputSignal<boolean> = input(false);

  /** Delete was tapped (after swiping the entry left). The timeline asks "Are you sure?". */
  readonly deleteRequested: OutputEmitterRef<void> = output<void>();

  /** Slides the entry back closed, then asks for the delete. */
  protected async requestDelete(sliding: IonItemSliding): Promise<void> {
    await sliding.close();
    this.deleteRequested.emit();
  }
}
