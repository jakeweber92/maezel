import { Component, input, InputSignal } from '@angular/core';
import { SleepLane } from './timeline.model';

/**
 * One thin column per baby beside the rail, filled in the baby's color while they're asleep. On a
 * line, the top piece runs down to the dot and the bottom piece from the dot down. On a gap or a
 * day heading, the whole height shows whether they slept across it.
 */
@Component({
  selector: 'app-sleep-lanes',
  template: `
    @for (lane of lanes(); track $index) {
      <span class="flex w-1 flex-col" [style.--c]="lane.color">
        @if (part() === 'line') {
          <!-- Down to the middle of the dot (its mt-3.5 plus half its size-2.5). -->
          <span class="h-[1.1875rem] shrink-0" [class.bg-child]="lane.isAsleepAbove"></span>
          <span class="flex-1" [class.bg-child]="lane.isAsleepBelow"></span>
        } @else {
          <span class="flex-1" [class.bg-child]="lane.isAsleepAbove"></span>
        }
      </span>
    }
  `,
  host: { class: 'ms-2 flex gap-0.75', 'aria-hidden': 'true' },
})
export class SleepLanes {
  readonly lanes: InputSignal<SleepLane[]> = input.required<SleepLane[]>();
  readonly part: InputSignal<'line' | 'between'> = input.required<'line' | 'between'>();
}
