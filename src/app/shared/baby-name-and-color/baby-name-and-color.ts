import { Component, input, InputSignal, output, OutputEmitterRef } from '@angular/core';
import { FieldTree, FormField } from '@angular/forms/signals';
import { IonButton } from '@ionic/angular/ion-button';
import { IonIcon } from '@ionic/angular/ion-icon';
import { IonInput } from '@ionic/angular/ion-input';
import { IonItem } from '@ionic/angular/ion-item';
import { IonList } from '@ionic/angular/ion-list';
import { closeOutline } from 'ionicons/icons';
import { CHILD_COLOR_CHOICES } from '../../core/child-display';
import { ColorChoice, ColorPicker } from '../controls/color-picker';

/** One baby's name and color in the create-household form, with a × to remove them. */
@Component({
  selector: 'app-baby-name-and-color',
  imports: [ColorPicker, FormField, IonButton, IonIcon, IonInput, IonItem, IonList],
  template: `
    <ion-list [inset]="true">
      <ion-item>
        <ion-input
          type="text"
          [attr.aria-label]="'Name for ' + slotLetter()"
          [placeholder]="'Baby ' + slotLetter()"
          [errorText]="name()().errors()[0]?.message"
          [formField]="name()"
        />
        @if (canRemove()) {
          <ion-button
            slot="end"
            fill="clear"
            [attr.aria-label]="'Remove baby ' + slotLetter()"
            (click)="removed.emit()"
          >
            <ion-icon slot="icon-only" [icon]="removeIcon" />
          </ion-button>
        }
      </ion-item>
      <ion-item>
        <!-- Padding: room for the ring around the picked color. -->
        <app-color-picker
          class="p-2"
          [label]="'Color for ' + slotLetter()"
          [options]="colorChoices"
          [formField]="color()"
        />
      </ion-item>
    </ion-list>
  `,
  host: { class: 'block' },
})
export class BabyNameAndColor {
  readonly name: InputSignal<FieldTree<string>> = input.required<FieldTree<string>>();
  readonly color: InputSignal<FieldTree<string>> = input.required<FieldTree<string>>();
  /** "A" for the first baby, read out in the labels ("Name for A"). */
  readonly slotLetter: InputSignal<string> = input.required<string>();
  readonly canRemove: InputSignal<boolean> = input(false);
  readonly removed: OutputEmitterRef<void> = output<void>();

  protected readonly colorChoices: ColorChoice[] = CHILD_COLOR_CHOICES;
  protected readonly removeIcon: string = closeOutline;
}
