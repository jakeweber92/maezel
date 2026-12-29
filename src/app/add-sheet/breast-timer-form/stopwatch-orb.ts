import { Component, input, InputSignal } from '@angular/core';

/**
 * A soft disc in the baby's muted color, with whatever is placed inside the tag (the elapsed time)
 * in the middle. While the stopwatch runs it slowly breathes (Tailwind's animate-pulse, on the disc
 * only, so the digits stay still); paused, it rests. No animation for anyone who has asked their
 * phone to reduce motion (motion-safe).
 * Its color comes from the --c-soft CSS variable of the surrounding card. Without the circle
 * (hasCircle false), it's just the time.
 */
@Component({
  selector: 'app-stopwatch-orb',
  template: `
    @if (hasCircle()) {
      <div
        class="absolute inset-0 rounded-full bg-child-soft"
        [class.motion-safe:animate-pulse]="isRunning()"
      ></div>
    }
    <div class="absolute inset-0 flex flex-col items-center justify-center"><ng-content /></div>
  `,
  host: {
    class: 'relative mx-auto block w-full max-w-28',
    '[class.aspect-square]': 'hasCircle()',
    '[class.h-14]': '!hasCircle()',
  },
})
export class StopwatchOrb {
  /** Whether the stopwatch is counting (the orb breathes while it is). */
  readonly isRunning: InputSignal<boolean> = input.required<boolean>();
  readonly hasCircle: InputSignal<boolean> = input(true);
}
