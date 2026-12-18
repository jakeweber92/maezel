import { Component, input, InputSignal } from '@angular/core';
import { IonNote } from '@ionic/angular/ion-note';
import { BabyLine } from './timeline.model';

/**
 * A line's text, a row per baby: "Baby A: Woke up · slept 1h 24m", the name in the baby's color and the
 * detail muted.
 */
@Component({
  selector: 'app-baby-lines',
  imports: [IonNote],
  template: `
    <!-- Spacing comes from classes, not from spaces here: Angular drops the line breaks between
         tags, and each piece of text sits right against its own tags. -->
    @for (babyLine of babyLines(); track $index) {
      <div [style.--c]="babyLine.baby.color">
        <span class="font-medium text-child">{{ babyLine.baby.name }}</span>
        <span>: {{ babyLine.text }}</span>
        @if (babyLine.detail) {
          <ion-note class="ms-1 whitespace-nowrap">· {{ babyLine.detail }}</ion-note>
        }
      </div>
    }
  `,
})
export class BabyLines {
  readonly babyLines: InputSignal<BabyLine[]> = input.required<BabyLine[]>();
}
