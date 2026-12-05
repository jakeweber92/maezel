import { Component, input, InputSignal } from '@angular/core';
import { IonNote } from '@ionic/angular/ion-note';

/**
 * "· Parent A": who logged a timeline entry, placed right after the entry's last text (ms-1 is the
 * gap before it). Shows nothing when the name isn't known. The name has its own span so it reads
 * on its own, and whitespace-nowrap keeps the dot with the name when the line wraps.
 */
@Component({
  selector: 'app-logged-by',
  imports: [IonNote],
  template: `
    @if (name()) {
      <ion-note class="ms-1 text-sm whitespace-nowrap not-italic">
        <span class="me-1" aria-hidden="true">·</span>
        <span>{{ name() }}</span>
      </ion-note>
    }
  `,
})
export class LoggedBy {
  readonly name: InputSignal<string | null> = input.required<string | null>();
}
