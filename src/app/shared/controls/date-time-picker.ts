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
  signal,
  WritableSignal,
} from '@angular/core';
import { FormValueControl } from '@angular/forms/signals';
import { IonDatetime } from '@ionic/angular/ion-datetime';
import { DatetimeChangeEventDetail } from '@ionic/core/components';
import { formatDayAndTime, formatDayHeading, toDateTimeValue } from '../../core/time';
import { PickerSheet } from './picker-sheet';

/** How far back the wheels go when no `min` is given. */
const DEFAULT_DAYS_BACK: number = 7;

/**
 * A date and time ("2026-10-07T13:40", local time), shown as "1:40 PM ▾" (or "Yesterday 1:40 PM ▾").
 * Tapping it slides up Ionic's date-and-time wheels (Date | Hour | Minute) in the shared
 * PickerSheet, iPhone-style on iPhones and Android-style on Android. Only times between `min` and
 * `max` can be picked: by default the last 7 days, up to now. Done sets the value to what's in the
 * middle of the wheels; Cancel or a swipe down leaves it.
 * With presentation="date" it picks a day only (midnight that day), shown as "Yesterday ▾".
 * Bind it to a form field with [formField], or use [(value)] directly.
 */
@Component({
  selector: 'app-date-time-picker',
  imports: [IonDatetime, PickerSheet],
  templateUrl: './date-time-picker.html',
})
export class DateTimePicker implements FormValueControl<string> {
  /** "2026-10-07T13:40", local time. */
  readonly value: ModelSignal<string> = model.required<string>();
  /** The wheels' title, and the accessible name (e.g. "Started"). */
  readonly title: InputSignal<string> = input.required<string>();
  /** The earliest time that can be picked. Default: 7 days before opening. */
  readonly min: InputSignal<string | undefined> = input<string | undefined>(undefined);
  /** The latest time that can be picked. Default: now, when opened. */
  readonly max: InputSignal<string | undefined> = input<string | undefined>(undefined);
  /** A date and time (the default), or a day only. */
  readonly presentation: InputSignal<'date-time' | 'date'> = input<'date-time' | 'date'>(
    'date-time',
  );
  /** Shown in place of the time while there's no value yet (e.g. "Set time"). */
  readonly placeholder: InputSignal<string> = input('');
  /** Filled in automatically by [formField] when the field is disabled. */
  readonly disabled: InputSignal<boolean> = input(false);
  /** Tells the form the user has interacted with this control (marks the field touched). */
  readonly touch: OutputEmitterRef<void> = output<void>();

  protected readonly isOpen: WritableSignal<boolean> = signal(false);
  /** What's in the middle of the wheels right now (starts at the value when opened). */
  private centeredValue: string = '';
  /** The range while open, worked out when it opens (so "now" is the moment it opened). */
  protected readonly openedMin: WritableSignal<string> = signal('');
  protected readonly openedMax: WritableSignal<string> = signal('');

  /** "1:40 PM", "Yesterday 1:40 PM" or "Mon, Oct 5 · 1:40 PM"; a day only: "Yesterday". */
  protected readonly valueText: Signal<string> = computed(() =>
    getValueText(this.value(), this.presentation()),
  );

  protected open(): void {
    const nowMs: number = Date.now();
    this.openedMax.set(this.max() ?? toDateTimeValue(new Date(nowMs)));
    this.openedMin.set(
      this.min() ?? toDateTimeValue(new Date(nowMs - DEFAULT_DAYS_BACK * 24 * 3600000)),
    );
    // No value yet: the wheels open on the latest time they offer (usually now).
    this.centeredValue = this.value() || this.openedMax();
    this.isOpen.set(true);
  }

  /** The wheels moved. */
  protected setCenteredValue(event: CustomEvent<DatetimeChangeEventDetail>): void {
    const centered: string | string[] | null | undefined = event.detail.value;
    if (typeof centered === 'string') this.centeredValue = toDateTimeValue(parseCentered(centered));
  }

  /**
   * Keeps the phone's keyboard down. Tapping the middle row of the hour or minute wheel switches
   * Ionic's wheels to typing the number, by focusing a hidden number field inside them (there's no
   * setting to turn that off). Taking the focus straight off it keeps the wheels for scrolling only.
   */
  protected blurTypingField(event: FocusEvent): void {
    const focused: EventTarget | undefined = event.composedPath()[0];
    if (focused instanceof HTMLInputElement) focused.blur();
  }

  /** Done: the value becomes what's in the middle of the wheels. */
  protected pickCentered(): void {
    this.isOpen.set(false);
    this.touch.emit();
    if (this.centeredValue) this.value.set(this.centeredValue);
  }
}

function getValueText(value: string, presentation: 'date-time' | 'date'): string {
  const isDayOnly: boolean = presentation === 'date';
  if (value && isDayOnly) return formatDayHeading(new Date(value), Date.now());
  if (value) return formatDayAndTime(new Date(value), Date.now());
  return '';
}

/** Ionic reports a day only as "2026-10-07", which Date reads as UTC: this reads it as local midnight. */
function parseCentered(centered: string): Date {
  const isDayOnly: boolean = /^\d{4}-\d{2}-\d{2}$/.test(centered);
  if (isDayOnly) return new Date(`${centered}T00:00`);
  return new Date(centered);
}
