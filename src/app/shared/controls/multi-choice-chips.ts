import { Component, input, InputSignal, model, ModelSignal } from '@angular/core';
import { IonChip } from '@ionic/angular/ion-chip';
import { ChildColors } from '../../core/child-display';
import { Choice } from './choice-chips';

/** A chip that can be on or off, in a baby's color when it has one. */
export interface MultiChoice<T> extends Choice<T> {
  colors?: ChildColors;
}

/**
 * Pick any number of a few options (e.g. which babies the charts show), as Ionic chips: each tap
 * turns one on (filled) or off (outlined). For picking exactly one, use ChoiceChips. Use
 * [(selected)].
 */
@Component({
  selector: 'app-multi-choice-chips',
  imports: [IonChip],
  template: `
    <div class="flex flex-wrap" role="group">
      @for (option of options(); track option.id) {
        <ion-chip
          role="checkbox"
          [attr.aria-checked]="isSelected(option.id)"
          [color]="option.colors ? 'child' : undefined"
          [style.--c]="option.colors?.color"
          [style.--c-rgb]="option.colors?.rgb"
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
  readonly options: InputSignal<MultiChoice<T>[]> = input.required<MultiChoice<T>[]>();

  protected isSelected(id: T): boolean {
    return this.selected().includes(id);
  }

  protected toggle(id: T): void {
    const isTurningOn: boolean = !this.isSelected(id);
    const selected: T[] = this.options()
      .map((option: MultiChoice<T>) => option.id)
      .filter((optionId: T) => {
        if (optionId === id) return isTurningOn;
        return this.isSelected(optionId);
      });
    this.selected.set(selected);
  }
}
