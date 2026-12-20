import {
  Component,
  computed,
  input,
  InputSignal,
  model,
  ModelSignal,
  output,
  OutputEmitterRef,
  Signal,
} from '@angular/core';
import { FormValueControl } from '@angular/forms/signals';
import { DateTimePicker } from './date-time-picker';

/** A baby's own time once one is picked; until then, the shared time. */
export function getFollowedTime(ownTime: string | null, sharedTime: string): string {
  if (ownTime === null) return sharedTime;
  return ownTime;
}

/**
 * One baby's time, which follows the shared time (`sharedValue`) until a time is picked for them.
 * While it follows, it shows the shared time in muted text and its value is null.
 * Bind it to a form field with [formField], or use [(value)] directly.
 */
@Component({
  selector: 'app-following-date-time-picker',
  imports: [DateTimePicker],
  template: `
    <app-date-time-picker
      [class.text-muted]="isFollowing()"
      [value]="followedTime()"
      [title]="title()"
      [min]="min()"
      [max]="max()"
      [disabled]="disabled()"
      (valueChange)="value.set($event)"
      (touch)="touch.emit()"
    />
  `,
})
export class FollowingDateTimePicker implements FormValueControl<string | null> {
  /** "2026-10-07T13:40", local time, or null while it follows the shared time. */
  readonly value: ModelSignal<string | null> = model.required<string | null>();
  /** The time every baby gets unless one is picked for them. */
  readonly sharedValue: InputSignal<string> = input.required<string>();
  readonly title: InputSignal<string> = input.required<string>();
  readonly min: InputSignal<string | undefined> = input<string | undefined>(undefined);
  readonly max: InputSignal<string | undefined> = input<string | undefined>(undefined);
  readonly disabled: InputSignal<boolean> = input(false);
  readonly touch: OutputEmitterRef<void> = output<void>();

  protected readonly isFollowing: Signal<boolean> = computed(() => this.value() === null);
  protected readonly followedTime: Signal<string> = computed(() =>
    getFollowedTime(this.value(), this.sharedValue()),
  );
}
