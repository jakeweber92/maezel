import {
  Component,
  computed,
  input,
  InputSignal,
  output,
  OutputEmitterRef,
  Signal,
} from '@angular/core';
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
import { SleepEntryBody } from './sleep-entry-body';
import { RailStretch } from './rail-stretch';
import { SleepLanes } from './sleep-lanes';
import { TimelineBaby, TimelineRow } from './timeline.model';

/**
 * One timeline entry, as an Ionic list item. The entry is the frame every kind shares: its time,
 * a dot on the timeline's rail, the gap above it (an hour or more) and swipe-to-Delete. The text
 * is its kind's own body (BottleFeedEntryBody, BreastfeedEntryBody, DiaperChangeEntryBody,
 * NoteEntryBody, SleepEntryBody). With sleep lanes on, each baby's lane sits between the time and
 * the rail.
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
    RailStretch,
    SleepEntryBody,
    SleepLanes,
  ],
  templateUrl: './timeline-entry.html',
  host: { class: 'block' },
})
export class TimelineEntry {
  readonly row: InputSignal<TimelineRow> = input.required<TimelineRow>();
  /** True while a save is in flight (disables Delete). */
  readonly isBusy: InputSignal<boolean> = input(false);
  /** Draws each baby's sleep lane beside the rail (any loaded entry is a sleep). */
  readonly hasSleepLanes: InputSignal<boolean> = input(false);

  /** Delete was tapped (after swiping the entry left). The timeline asks "Are you sure?". */
  readonly deleteRequested: OutputEmitterRef<void> = output<void>();

  /**
   * The dot on the rail, in the line's babies' colors, split in equal slices when there are several
   * (grey for a note for the whole household).
   */
  protected readonly dotBackground: Signal<string> = computed(() => {
    const row: TimelineRow = this.row();
    const babies: TimelineBaby[] =
      row.kind === 'note' ? row.babies : row.babies.map(({ baby }: { baby: TimelineBaby }) => baby);
    const colors: string[] = babies.map((baby: TimelineBaby) => baby.color);
    if (colors.length === 0) return 'var(--muted)';
    if (colors.length === 1) return colors[0];
    const slicePercent: number = 100 / colors.length;
    const slices: string[] = colors.map(
      (color: string, index: number) =>
        `${color} ${index * slicePercent}% ${(index + 1) * slicePercent}%`,
    );
    return `conic-gradient(${slices.join(', ')})`;
  });

  /** A hollow dot for a note and for falling asleep. */
  protected readonly isDotHollow: Signal<boolean> = computed(() => {
    const row: TimelineRow = this.row();
    return row.kind === 'note' || (row.kind === 'sleep' && !row.isWakeUp);
  });

  /** Slides the entry back closed, then asks for the delete. */
  protected async requestDelete(sliding: IonItemSliding): Promise<void> {
    await sliding.close();
    this.deleteRequested.emit();
  }
}
