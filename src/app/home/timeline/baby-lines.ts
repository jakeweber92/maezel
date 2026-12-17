import { Component, input, InputSignal } from '@angular/core';
import { IonNote } from '@ionic/angular/ion-note';
import { LoggedBy } from './logged-by';
import { BabyLine } from './timeline.model';

/**
 * A line's text, a row per baby: "Baby A: Woke up" (the name in the baby's color), with a muted
 * row under it when there's more to say ("Slept 1h 24m"). Who logged it follows the first row.
 */
@Component({
  selector: 'app-baby-lines',
  imports: [IonNote, LoggedBy],
  template: `
    <!-- Spacing comes from classes, not from spaces here: Angular drops the line breaks between
         tags, and each piece of text sits right against its own tags. The name and the text share
         a span, so "Baby A: 3 oz breast milk" reads as one piece, apart from who logged it. -->
    @for (babyLine of babyLines(); track $index; let isFirst = $first) {
      <div [style.--c]="babyLine.baby.color">
        <span>
          <span class="font-medium text-child">{{ babyLine.baby.name }}</span>
          <span>: {{ babyLine.text }}</span>
        </span>
        @if (isFirst) {
          <app-logged-by [name]="loggedBy()" />
        }
      </div>
      @if (babyLine.detail) {
        <ion-note class="block text-sm">{{ babyLine.detail }}</ion-note>
      }
    }
  `,
})
export class BabyLines {
  readonly babyLines: InputSignal<BabyLine[]> = input.required<BabyLine[]>();
  readonly loggedBy: InputSignal<string | null> = input.required<string | null>();
}
