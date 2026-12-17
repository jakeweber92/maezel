import { Component, computed, inject, input, InputSignal, Signal } from '@angular/core';
import { ClockService } from '../../core/clock.service';
import { formatTimeSince } from '../../core/time';
import { BabyLines } from './baby-lines';
import { BabyLine, SleepTimelineBaby, SleepTimelineRow } from './timeline.model';

/**
 * A sleep line's text, a row per baby: "Baby A: Fell asleep" (with "Asleep 40m" under it while the
 * sleep is going) or "Baby A: Woke up" (with "Slept 1h 40m" under it), and who logged it.
 */
@Component({
  selector: 'app-sleep-entry-body',
  imports: [BabyLines],
  template: `<app-baby-lines [babyLines]="babyLines()" [loggedBy]="row().loggedBy" />`,
})
export class SleepEntryBody {
  private readonly clock: ClockService = inject(ClockService);

  readonly row: InputSignal<SleepTimelineRow> = input.required<SleepTimelineRow>();

  protected readonly babyLines: Signal<BabyLine[]> = computed(() => {
    const row: SleepTimelineRow = this.row();
    return row.babies.map((item: SleepTimelineBaby): BabyLine => ({
      baby: item.baby,
      text: row.isWakeUp ? 'Woke up' : 'Fell asleep',
      detail: this.getDurationText(item, row.isWakeUp),
    }));
  });

  /** "Slept 1h 40m" under a wake-up, "Asleep 40m" (ticking) under a sleep that's still going. */
  private getDurationText(item: SleepTimelineBaby, isWakeUp: boolean): string | null {
    const fellAsleepAt: Date = new Date(item.fellAsleepAtMs);
    if (isWakeUp && item.wokeUpAtMs !== null) {
      return `Slept ${formatTimeSince(fellAsleepAt, item.wokeUpAtMs)}`;
    }
    if (item.wokeUpAtMs === null)
      return `Asleep ${formatTimeSince(fellAsleepAt, this.clock.nowMs())}`;
    return null;
  }
}
