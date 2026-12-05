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
import { IonButton } from '@ionic/angular/ion-button';
import { IonIcon } from '@ionic/angular/ion-icon';
import { add, remove } from 'ionicons/icons';
import { ScrollPicker, ScrollPickerOption } from './scroll-picker';

/**
 * An amount (e.g. 15 min, or 3.5 oz), shown big with its unit. Tapping it opens a wheel
 * (ScrollPicker, Ionic's ion-picker) of every value from 0 to `max`, `step` apart. With
 * `plusMinusStep`, − and + buttons on either side fine-tune it (e.g. whole ounces on the wheel,
 * half ounces with the buttons).
 * Bind it to a number form field with [formField] (which also passes the schema's max()), or use
 * [(value)] directly.
 */
@Component({
  selector: 'app-amount-picker',
  imports: [IonButton, IonIcon, ScrollPicker],
  // The amount in the middle, with the − and + buttons (when shown) either side.
  host: { class: 'flex items-center gap-1' },
  templateUrl: './amount-picker.html',
})
export class AmountPicker implements FormValueControl<number> {
  readonly value: ModelSignal<number> = model.required<number>();
  /** The wheel's title (e.g. "How long" or "How much"). */
  readonly title: InputSignal<string> = input.required<string>();
  /** The spacing between the wheel's values (e.g. 0.5 for half ounces). */
  readonly step: InputSignal<number> = input(1);
  /** When set, − and + buttons change the amount by this much (e.g. 0.5); none when null. */
  readonly plusMinusStep: InputSignal<number | null> = input<number | null>(null);
  /** Label after the number, e.g. "oz" or "min". */
  readonly unit: InputSignal<string> = input('');
  /** The wheel's last value. Filled in by [formField] from the schema's max(). */
  readonly max: InputSignal<number | undefined> = input<number | undefined>(undefined);
  /** Filled in automatically by [formField] when the field is disabled. */
  readonly disabled: InputSignal<boolean> = input(false);
  /** Tells the form the user has interacted with this control (marks the field touched). */
  readonly touch: OutputEmitterRef<void> = output<void>();

  protected readonly lessIcon: string = remove;
  protected readonly moreIcon: string = add;

  /** Whether the wheel is open. */
  protected readonly isPicking: WritableSignal<boolean> = signal(false);
  /** The wheel's rows: 0 to `max`, `step` apart, e.g. "20 min". */
  protected readonly options: Signal<ScrollPickerOption<number>[]> = computed(() => {
    const options: ScrollPickerOption<number>[] = [];
    const maxValue: number = this.max() ?? 0;
    for (let steps: number = 0; steps * this.step() <= maxValue; steps++) {
      const value: number = steps * this.step();
      options.push({ value, label: `${value} ${this.unit()}`.trim() });
    }
    return options;
  });

  /** The wheel's row for the current amount: the amount itself, or the row just below it when
   *  the buttons set it between rows (3.5 oz opens on 3). */
  protected readonly wheelValue: Signal<number> = computed(
    () => Math.floor(this.value() / this.step()) * this.step(),
  );

  /** − / +: changes the amount by `change`, kept between 0 and `max`. */
  protected addToValue(change: number): void {
    const newValue: number = Math.min(Math.max(this.value() + change, 0), this.max() ?? 0);
    this.touch.emit();
    this.value.set(newValue);
  }

  protected pick(value: number): void {
    this.isPicking.set(false);
    this.touch.emit();
    this.value.set(value);
  }
}
