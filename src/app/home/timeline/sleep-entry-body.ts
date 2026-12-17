import { Component, computed, input, InputSignal, Signal } from '@angular/core';
import { formatTimeSince } from '../../core/time';
import { BabyLines } from './baby-lines';
import { BabyLine, SleepTimelineBaby, SleepTimelineRow } from './timeline.model';

/**
 * A sleep line's text, a row per baby: "Baby A: Fell asleep", or "Baby A: Woke up (1h 24m)" with
 * how long they slept, and who logged it.
 */
@Component({
  selector: 'app-sleep-entry-body',
  imports: [BabyLines],
  template: `<app-baby-lines [babyLines]="babyLines()" [loggedBy]="row().loggedBy" />`,
})
export class SleepEntryBody {
  readonly row: InputSignal<SleepTimelineRow> = input.required<SleepTimelineRow>();

  protected readonly babyLines: Signal<BabyLine[]> = computed(() => {
    const row: SleepTimelineRow = this.row();
    return row.babies.map((item: SleepTimelineBaby): BabyLine => ({
      baby: item.baby,
      text: row.isWakeUp ? 'Woke up' : 'Fell asleep',
      detail:
        row.isWakeUp && item.wokeUpAtMs !== null
          ? formatTimeSince(new Date(item.fellAsleepAtMs), item.wokeUpAtMs)
          : null,
    }));
  });
}
