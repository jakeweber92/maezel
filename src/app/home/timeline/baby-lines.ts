import { Component, computed, input, InputSignal, Signal } from '@angular/core';
import { IonNote } from '@ionic/angular/ion-note';
import { LoggedBy } from './logged-by';
import { BabyLine } from './timeline.model';

/**
 * A line's text, a row per baby: "Baby A: Woke up (1h 24m)", the name in the baby's color and the
 * detail muted. Who logged it follows a single row, like the rest of its text. With several rows,
 * it sits beside them, in the middle (or under them when there's no room beside them).
 */
@Component({
  selector: 'app-baby-lines',
  imports: [IonNote, LoggedBy],
  template: `
    <!-- Spacing comes from classes, not from spaces here: Angular drops the line breaks between
         tags, and each piece of text sits right against its own tags. -->
    <div>
      @for (babyLine of babyLines(); track $index) {
        <div [style.--c]="babyLine.baby.color">
          <span class="font-medium text-child">{{ babyLine.baby.name }}</span>
          <span>: {{ babyLine.text }}</span>
          @if (babyLine.detail) {
            <ion-note class="ms-1">({{ babyLine.detail }})</ion-note>
          }
          @if (!hasSeveralRows()) {
            <app-logged-by [name]="loggedBy()" />
          }
        </div>
      }
    </div>
    @if (hasSeveralRows()) {
      <app-logged-by [name]="loggedBy()" />
    }
  `,
  host: { class: 'flex flex-wrap items-center' },
})
export class BabyLines {
  readonly babyLines: InputSignal<BabyLine[]> = input.required<BabyLine[]>();
  readonly loggedBy: InputSignal<string | null> = input.required<string | null>();

  protected readonly hasSeveralRows: Signal<boolean> = computed(() => this.babyLines().length > 1);
}
