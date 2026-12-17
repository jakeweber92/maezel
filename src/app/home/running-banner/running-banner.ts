import { Component, input, InputSignal, output, OutputEmitterRef } from '@angular/core';
import { IonCard } from '@ionic/angular/ion-card';
import { IonItem } from '@ionic/angular/ion-item';
import { IonLabel } from '@ionic/angular/ion-label';

/**
 * A banner for something going on right now ("Breastfeeding", "Sleeping"), one line per baby on
 * the right, e.g. "Baby A 12:03 ●". Tapping it opens what's running.
 */
@Component({
  selector: 'app-running-banner',
  imports: [IonCard, IonItem, IonLabel],
  // Ionic's card in the app's primary color, holding one tappable row: the title on the left and
  // each child's time on the right (the row's end slot). mx-4! lines it up with the cards and
  // lists below ("!" because Ionic's card margin isn't in a cascade layer).
  template: `
    <ion-card color="primary" class="mx-4!">
      <ion-item
        color="primary"
        lines="none"
        [button]="true"
        [detail]="false"
        (click)="opened.emit()"
      >
        <ion-label>
          <h2>{{ title() }}</h2>
          <p>Tap to open</p>
        </ion-label>
        <ion-label slot="end" class="text-end">
          @for (line of lines(); track $index) {
            <h2>{{ line }}</h2>
          }
        </ion-label>
      </ion-item>
    </ion-card>
  `,
})
export class RunningBanner {
  /** "Breastfeeding" or "Sleeping" */
  readonly title: InputSignal<string> = input.required<string>();
  /** One per baby: "Baby A 12:03 ●" */
  readonly lines: InputSignal<string[]> = input.required<string[]>();
  /** Emitted when the banner is tapped. */
  readonly opened: OutputEmitterRef<void> = output<void>();
}
