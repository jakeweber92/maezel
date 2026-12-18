import { Component, input, InputSignal } from '@angular/core';
import { SleepLanes } from './sleep-lanes';
import { SleepLane } from './timeline.model';

/**
 * A stretch of the rail with no entry on it, for a gap line or a day heading: an empty time column,
 * the sleep lanes (when the timeline has them) and the rail, lined up with the entries' so they
 * all join into one rail down the timeline. Put it in an item's start slot.
 */
@Component({
  selector: 'app-rail-stretch',
  imports: [SleepLanes],
  template: `
    <span class="w-14"></span>
    @if (lanes(); as lanes) {
      <app-sleep-lanes [lanes]="lanes" part="between" />
    }
    <span class="flex w-6 justify-center">
      <span class="border-s-2 border-line" [class.border-dashed]="isDashed()"></span>
    </span>
  `,
  host: { class: 'my-0 me-2 flex self-stretch' },
})
export class RailStretch {
  /** null when the timeline has no sleep lanes. */
  readonly lanes: InputSignal<SleepLane[] | null> = input.required<SleepLane[] | null>();
  readonly isDashed: InputSignal<boolean> = input(false);
}
