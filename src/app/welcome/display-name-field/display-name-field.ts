import { Component, input, InputSignal } from '@angular/core';
import { FieldTree, FormField } from '@angular/forms/signals';
import { IonInput } from '@ionic/angular/ion-input';
import { IonItem } from '@ionic/angular/ion-item';

/** "Your name", as the other parents will see it on entries. */
@Component({
  selector: 'app-display-name-field',
  imports: [FormField, IonInput, IonItem],
  template: `
    <ion-item>
      <ion-input
        label="Your name"
        labelPlacement="stacked"
        autocomplete="given-name"
        [errorText]="displayName()().errors()[0]?.message"
        [formField]="displayName()"
      />
    </ion-item>
  `,
  host: { class: 'contents' },
})
export class DisplayNameField {
  readonly displayName: InputSignal<FieldTree<string>> = input.required<FieldTree<string>>();
}
