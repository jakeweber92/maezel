import {
  Component,
  input,
  InputSignal,
  linkedSignal,
  output,
  OutputEmitterRef,
  WritableSignal,
} from '@angular/core';
import { IonPicker } from '@ionic/angular/ion-picker';
import { IonPickerColumn } from '@ionic/angular/ion-picker-column';
import { IonPickerColumnOption } from '@ionic/angular/ion-picker-column-option';
import { PickerColumnChangeEventDetail } from '@ionic/core/components';
import { PickerSheet } from './picker-sheet';

export interface ScrollPickerOption<T> {
  value: T;
  /** The main text, e.g. "20 min". */
  label: string;
  /** Smaller, muted text after it, e.g. "3:12 PM". */
  detail?: string;
}

/**
 * A wheel to pick one value from (e.g. how long, or how much), drawn by Ionic's ion-picker in the
 * shared PickerSheet: iPhone-style on iPhones, Android-style on Android. Opens on the selected
 * value; Done picks what's in the middle of the wheel, Cancel or a swipe down closes it without a
 * change. Only the given options can be picked, so nothing out of range has to be refused.
 * Show it with @if while picking.
 */
@Component({
  selector: 'app-scroll-picker',
  imports: [IonPicker, IonPickerColumn, IonPickerColumnOption, PickerSheet],
  template: `
    <app-picker-sheet [title]="title()" (done)="pickCentered()" (cancelled)="closed.emit()">
      <ion-picker>
        <ion-picker-column
          [attr.aria-label]="title()"
          [value]="centeredValue()"
          (ionChange)="setCenteredValue($event)"
        >
          @for (option of options(); track option.value) {
            <ion-picker-column-option class="tabular-nums" [value]="option.value">
              {{ option.label }}
              @if (option.detail) {
                <span class="ms-2 text-muted">{{ option.detail }}</span>
              }
            </ion-picker-column-option>
          }
        </ion-picker-column>
      </ion-picker>
    </app-picker-sheet>
  `,
})
export class ScrollPicker<T extends string | number> {
  /** Shown at the top of the sheet, and the wheel's accessible name (e.g. "How long"). */
  readonly title: InputSignal<string> = input.required<string>();
  readonly options: InputSignal<ScrollPickerOption<T>[]> =
    input.required<ScrollPickerOption<T>[]>();
  /** The current value: the wheel opens on it. */
  readonly selectedValue: InputSignal<T | null> = input<T | null>(null);
  /** Emitted on Done with the value in the middle of the wheel. */
  readonly picked: OutputEmitterRef<T> = output<T>();
  /** Emitted on Cancel or a swipe down. */
  readonly closed: OutputEmitterRef<void> = output<void>();

  /** What's in the middle of the wheel right now (starts at the selected value). */
  protected readonly centeredValue: WritableSignal<T | null> = linkedSignal<T | null>(() =>
    this.selectedValue(),
  );

  protected setCenteredValue(event: CustomEvent<PickerColumnChangeEventDetail>): void {
    const centered: ScrollPickerOption<T> | undefined = this.options().find(
      (option: ScrollPickerOption<T>) => option.value === event.detail.value,
    );
    if (centered) this.centeredValue.set(centered.value);
  }

  protected pickCentered(): void {
    const centered: T | null = this.centeredValue();
    if (centered === null) {
      this.closed.emit();
      return;
    }
    this.picked.emit(centered);
  }
}
