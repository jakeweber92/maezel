import { Component, computed, inject, input, InputSignal, Signal } from '@angular/core';
import { IonNote } from '@ionic/angular/ion-note';
import { ClockService } from '../../core/clock.service';
import { formatTimeSince } from '../../core/time';
import { BabiesLineText, getBabiesTexts } from './babies-line-text';
import { LoggedBy } from './logged-by';
import { BabiesText, BabyText, SleepTimelineBaby, SleepTimelineRow } from './timeline.model';

/**
 * A sleep line's text: "Baby A · Baby B: Fell asleep" or "…: Woke up", then who logged it. Under
 * it, how long: "Slept 1h 40m" under a wake-up, "Asleep 40m" (ticking) while a sleep is going. When
 * the babies' times differ, each baby's ("Baby A: Slept 1h 40m · Baby B: Slept 2h").
 */
@Component({
  selector: 'app-sleep-entry-body',
  imports: [BabiesLineText, IonNote, LoggedBy],
  template: `
    <app-babies-line-text [babiesTexts]="babiesTexts()" />
    <app-logged-by [name]="row().loggedBy" />
    @if (sharedDurationText(); as sharedDurationText) {
      <ion-note class="block text-sm">{{ sharedDurationText }}</ion-note>
    } @else if (durationTexts().length) {
      <ion-note class="block text-sm">
        <app-babies-line-text [babiesTexts]="durationTexts()" />
      </ion-note>
    }
  `,
})
export class SleepEntryBody {
  private readonly clock: ClockService = inject(ClockService);

  readonly row: InputSignal<SleepTimelineRow> = input.required<SleepTimelineRow>();

  protected readonly babiesTexts: Signal<BabiesText[]> = computed(() =>
    getBabiesTexts(
      this.row().babies.map((item: SleepTimelineBaby) => ({
        baby: item.baby,
        text: this.row().isWakeUp ? 'Woke up' : 'Fell asleep',
      })),
    ),
  );

  /** How long each baby slept (on a wake-up) or has been asleep (while it's going). */
  protected readonly durationTexts: Signal<BabiesText[]> = computed(() => {
    const row: SleepTimelineRow = this.row();
    const isAnySleepGoing: boolean = row.babies.some(
      (item: SleepTimelineBaby) => item.wokeUpAtMs === null,
    );
    const nowMs: number = isAnySleepGoing ? this.clock.nowMs() : 0;
    return getBabiesTexts(
      row.babies.flatMap((item: SleepTimelineBaby): BabyText[] => {
        const fellAsleepAt: Date = new Date(item.fellAsleepAtMs);
        if (row.isWakeUp && item.wokeUpAtMs !== null) {
          return [
            { baby: item.baby, text: `Slept ${formatTimeSince(fellAsleepAt, item.wokeUpAtMs)}` },
          ];
        }
        if (item.wokeUpAtMs === null) {
          return [{ baby: item.baby, text: `Asleep ${formatTimeSince(fellAsleepAt, nowMs)}` }];
        }
        return [];
      }),
    );
  });

  /** "Slept 1h 40m" on its own, when it's the same for every baby on the line. */
  protected readonly sharedDurationText: Signal<string | null> = computed(() => {
    const durationTexts: BabiesText[] = this.durationTexts();
    const isSameForAll: boolean =
      durationTexts.length === 1 && durationTexts[0].babies.length === this.row().babies.length;
    return isSameForAll ? durationTexts[0].text : null;
  });
}
