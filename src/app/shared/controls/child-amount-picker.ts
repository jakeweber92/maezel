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
import { AmountPicker } from './amount-picker';

/** A baby's own amount once one is picked; until then, the amount shared by every baby. */
export function getChildAmount(childAmount: number | null, sharedAmount: number): number {
  if (childAmount === null) return sharedAmount;
  return childAmount;
}

/**
 * One baby's amount on their card (e.g. how long a feed was). Until one is picked for them, its
 * value is null and it shows the amount shared by every baby (`sharedValue`) in muted text, like
 * ChildDateTimePicker does for a time.
 * Bind it to a form field with [formField] (which also passes the schema's max()).
 */
@Component({
  selector: 'app-child-amount-picker',
  imports: [AmountPicker],
  template: `
    <app-amount-picker
      [class.text-muted]="isSharedAmount()"
      [value]="childAmount()"
      [title]="title()"
      [unit]="unit()"
      [max]="max()"
      [disabled]="disabled()"
      (valueChange)="value.set($event)"
      (touch)="touch.emit()"
    />
  `,
})
export class ChildAmountPicker implements FormValueControl<number | null> {
  /** The baby's own amount, or null while it shows the shared one. */
  readonly value: ModelSignal<number | null> = model.required<number | null>();
  /** The amount every baby gets unless one is picked for them. */
  readonly sharedValue: InputSignal<number> = input.required<number>();
  /** The wheel's title (e.g. "How long"). */
  readonly title: InputSignal<string> = input.required<string>();
  /** Label after the number, e.g. "min". */
  readonly unit: InputSignal<string> = input('');
  /** The wheel's last value. Filled in by [formField] from the schema's max(). */
  readonly max: InputSignal<number | undefined> = input<number | undefined>(undefined);
  readonly disabled: InputSignal<boolean> = input(false);
  readonly touch: OutputEmitterRef<void> = output<void>();

  protected readonly isSharedAmount: Signal<boolean> = computed(() => this.value() === null);
  protected readonly childAmount: Signal<number> = computed(() =>
    getChildAmount(this.value(), this.sharedValue()),
  );
}
