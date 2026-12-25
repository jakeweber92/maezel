import {
  Component,
  input,
  InputSignal,
  model,
  ModelSignal,
  output,
  OutputEmitterRef,
} from '@angular/core';
import { FormValueControl } from '@angular/forms/signals';
import { IonChip } from '@ionic/angular/ion-chip';

export interface Choice<T> {
  id: T;
  label: string;
}

/**
 * Pick one of a few options (e.g. Formula | Breast milk), as Ionic chips: the picked one is filled,
 * the others outlined (none, while the value is null). For a value inside a form; for picking several, MultiChoiceChips; for switching between views, use TabSwitcher. Bind it to a form field with [formField], or use [(value)] directly.
 */
@Component({
  selector: 'app-choice-chips',
  imports: [IonChip],
  template: `
    <div class="flex flex-wrap justify-center" role="radiogroup">
      @for (option of options(); track option.id) {
        <ion-chip
          role="radio"
          [attr.aria-checked]="value() === option.id"
          [color]="color()"
          [outline]="value() !== option.id"
          [disabled]="disabled()"
          (click)="pick(option.id)"
        >
          {{ option.label }}
        </ion-chip>
      }
    </div>
  `,
  host: { class: 'block' },
})
export class ChoiceChips<T extends string | number | null> implements FormValueControl<T> {
  readonly value: ModelSignal<T> = model.required<T>();
  readonly options: InputSignal<Choice<T>[]> = input.required<Choice<T>[]>();
  /** An Ionic color name passed to Ionic's own color property (e.g. "child" inside a baby's card). */
  readonly color: InputSignal<string | undefined> = input<string | undefined>(undefined);
  /** Filled in automatically by [formField] when the field is disabled. */
  readonly disabled: InputSignal<boolean> = input(false);
  /** Tells the form the user has interacted with this control (marks the field touched). */
  readonly touch: OutputEmitterRef<void> = output<void>();

  protected pick(id: T): void {
    this.touch.emit();
    this.value.set(id);
  }
}
