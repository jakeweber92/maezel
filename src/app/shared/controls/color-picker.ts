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
import { Choice } from './choice-chips';

/** One color to pick: its id (the value saved), its name (read out by screen readers) and the CSS color it shows. */
export interface ColorChoice extends Choice<string> {
  color: string;
}

/**
 * Pick one color from a row of round swatches (e.g. a baby's color). The picked one has a ring
 * around it. Bind it to a form field with [formField], or use [(value)] directly.
 */
@Component({
  selector: 'app-color-picker',
  template: `
    <div class="flex flex-wrap gap-3" role="radiogroup" [attr.aria-label]="label()">
      @for (option of options(); track option.id) {
        <button
          type="button"
          role="radio"
          class="size-9 rounded-full outline-ink disabled:opacity-50 aria-checked:outline-3 aria-checked:outline-offset-3"
          [attr.aria-label]="option.label"
          [attr.aria-checked]="value() === option.id"
          [style.background-color]="option.color"
          [disabled]="disabled()"
          (click)="pick(option.id)"
        ></button>
      }
    </div>
  `,
  host: { class: 'block' },
})
export class ColorPicker implements FormValueControl<string> {
  readonly value: ModelSignal<string> = model.required<string>();
  readonly options: InputSignal<ColorChoice[]> = input.required<ColorChoice[]>();
  /** What the colors are for, read out by screen readers (e.g. "Color for A"). */
  readonly label: InputSignal<string> = input.required<string>();
  /** Filled in automatically by [formField] when the field is disabled. */
  readonly disabled: InputSignal<boolean> = input(false);
  /** Tells the form the user has interacted with this control (marks the field touched). */
  readonly touch: OutputEmitterRef<void> = output<void>();

  protected pick(id: string): void {
    this.touch.emit();
    this.value.set(id);
  }
}
