import { Component, input, InputSignal } from '@angular/core';
import { SleepLane } from './timeline.model';

/**
 * One thin column per baby beside the rail, filled in the baby's color while they're asleep. On a
 * line, the top half shows just after its time and the bottom half just before it. On the gap
 * above a line, the whole height shows whether they were asleep across it.
 */
@Component({
  selector: 'app-sleep-lanes',
  template: `
    @for (lane of lanes(); track $index) {
      <span class="flex w-1 flex-col" [style.--c]="lane.color">
        <span class="flex-1" [class.bg-child]="lane.isAsleepAbove"></span>
        @if (part() === 'line') {
          <span class="flex-1" [class.bg-child]="lane.isAsleepBelow"></span>
        }
      </span>
    }
  `,
  host: { class: 'ms-2 flex gap-0.75', 'aria-hidden': 'true' },
})
export class SleepLanes {
  readonly lanes: InputSignal<SleepLane[]> = input.required<SleepLane[]>();
  readonly part: InputSignal<'line' | 'gap'> = input.required<'line' | 'gap'>();
}
