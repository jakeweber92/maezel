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
import { describeBottle, describeBreastfeed, describeDiaperChange } from '../../core/child-display';
import { formatTimeSince } from '../../core/time';
import { BabyLines } from './baby-lines';
import { NoteEntryBody } from './note-entry-body';
import { RailStretch } from './rail-stretch';
import { SleepLanes } from './sleep-lanes';
import {
  BabyLine,
  BottleFeedTimelineBaby,
  BreastfeedTimelineBaby,
  DiaperChangeTimelineBaby,
  SleepTimelineBaby,
  TimelineBaby,
  TimelineRow,
} from './timeline.model';

/**
 * One timeline entry, as an Ionic list item. The entry is the frame every kind shares: its time,
 * a dot on the timeline's rail, the gap above it (an hour or more), tap to edit and swipe-to-Delete. The text
 * is a row per baby (BabyLines), or for a note, NoteEntryBody. With sleep lanes on, each baby's
 * lane sits between the time and the rail.
 */
@Component({
  selector: 'app-timeline-entry',
  imports: [
    BabyLines,
    IonItem,
    IonItemOption,
    IonItemOptions,
    IonItemSliding,
    IonLabel,
    IonNote,
    NoteEntryBody,
    RailStretch,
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

  /** The entry was tapped, to edit it. */
  readonly editRequested: OutputEmitterRef<void> = output<void>();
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

  /** A row per baby: "Baby A: 3 oz formula", "Baby A: Woke up · slept 1h 24m". None for a note. */
  protected readonly babyLines: Signal<BabyLine[]> = computed(() => getBabyLines(this.row()));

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

function getBabyLines(row: TimelineRow): BabyLine[] {
  switch (row.kind) {
    case 'note':
      return [];
    case 'bottle':
      return row.babies.map((item: BottleFeedTimelineBaby): BabyLine => ({
        baby: item.baby,
        text: describeBottle(item.oz, item.milk),
        detail: null,
      }));
    case 'breast':
      return row.babies.map((item: BreastfeedTimelineBaby): BabyLine => ({
        baby: item.baby,
        text: describeBreastfeed(item.minutes),
        detail: null,
      }));
    case 'diaper':
      return row.babies.map((item: DiaperChangeTimelineBaby): BabyLine => ({
        baby: item.baby,
        text: describeDiaperChange(item.contents),
        detail: null,
      }));
    case 'sleep':
      return row.babies.map((item: SleepTimelineBaby): BabyLine => ({
        baby: item.baby,
        text: row.isWakeUp ? 'Woke up' : 'Fell asleep',
        // How long they slept, on the wake-up.
        detail:
          row.isWakeUp && item.wokeUpAtMs !== null
            ? `slept ${formatTimeSince(new Date(item.fellAsleepAtMs), item.wokeUpAtMs)}`
            : null,
      }));
  }
}
