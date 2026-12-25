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
  viewChild,
} from '@angular/core';
import { FormValueControl } from '@angular/forms/signals';
import { DateTimePicker } from './date-time-picker';

/** A baby's own time once one is picked; until then, the time shared by every baby. */
export function getChildTime<SharedTime extends string | null>(
  childTime: string | null,
  sharedTime: SharedTime,
): string | SharedTime {
  if (childTime === null) return sharedTime;
  return childTime;
}

/**
 * One baby's time on their card. Until a time is picked for them, its value is null and it shows
 * the time shared by every baby (`sharedValue`) in muted text.
 * Bind it to a form field with [formField], or use [(value)] directly.
 */
@Component({
  selector: 'app-child-date-time-picker',
  imports: [DateTimePicker],
  template: `
    <app-date-time-picker
      [class.text-muted]="isSharedTime()"
      [value]="childTime()"
      [title]="title()"
      [placeholder]="placeholder()"
      [min]="min()"
      [max]="max()"
      [disabled]="disabled()"
      (valueChange)="value.set($event)"
      (touch)="touch.emit()"
    />
  `,
})
export class ChildDateTimePicker implements FormValueControl<string | null> {
  /** "2026-10-07T13:40", local time, or null while it shows the shared time. */
  readonly value: ModelSignal<string | null> = model.required<string | null>();
  /** The time every baby gets unless one is picked for them. */
  readonly sharedValue: InputSignal<string> = input.required<string>();
  readonly title: InputSignal<string> = input.required<string>();
  readonly placeholder: InputSignal<string> = input('');
  readonly min: InputSignal<string | undefined> = input<string | undefined>(undefined);
  readonly max: InputSignal<string | undefined> = input<string | undefined>(undefined);
  readonly disabled: InputSignal<boolean> = input(false);
  readonly touch: OutputEmitterRef<void> = output<void>();

  private readonly picker: Signal<DateTimePicker> = viewChild.required(DateTimePicker);

  protected readonly isSharedTime: Signal<boolean> = computed(() => this.value() === null);
  protected readonly childTime: Signal<string> = computed(() =>
    getChildTime(this.value(), this.sharedValue()),
  );

  /** Slides the wheels up, as a tap on the time does. */
  open(): void {
    this.picker().open();
  }
}
