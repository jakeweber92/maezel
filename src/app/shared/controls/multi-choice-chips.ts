import { Component, input, InputSignal, model, ModelSignal } from '@angular/core';
import { IonChip } from '@ionic/angular/ion-chip';
import { Choice } from './choice-chips';

/**
 * Pick any number of a few options (e.g. which babies the timeline shows), as Ionic chips: each
 * tap turns one on (filled) or off (outlined). For picking exactly one, use ChoiceChips. Use
 * [(selected)].
 */
@Component({
  selector: 'app-multi-choice-chips',
  imports: [IonChip],
  template: `
    <div class="flex flex-wrap justify-center" role="group">
      @for (option of options(); track option.id) {
        <ion-chip
          role="checkbox"
          [attr.aria-checked]="isSelected(option.id)"
          [outline]="!isSelected(option.id)"
          (click)="toggle(option.id)"
        >
          {{ option.label }}
        </ion-chip>
      }
    </div>
  `,
  host: { class: 'block' },
})
export class MultiChoiceChips<T extends string | number> {
  /** The ids of the options that are on, in the options' order. */
  readonly selected: ModelSignal<T[]> = model.required<T[]>();
  readonly options: InputSignal<Choice<T>[]> = input.required<Choice<T>[]>();

  protected isSelected(id: T): boolean {
    return this.selected().includes(id);
  }

  protected toggle(id: T): void {
    const isTurningOn: boolean = !this.isSelected(id);
    const selected: T[] = this.options()
      .map((option: Choice<T>) => option.id)
      .filter((optionId: T) => {
        if (optionId === id) return isTurningOn;
        return this.isSelected(optionId);
      });
    this.selected.set(selected);
  }
}
