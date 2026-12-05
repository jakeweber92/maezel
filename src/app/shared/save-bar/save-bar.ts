import { Component, input, InputSignal } from '@angular/core';
import { IonButton } from '@ionic/angular/ion-button';
import { IonToolbar } from '@ionic/angular/ion-toolbar';

/**
 * The add sheet's final action (Save, Done & save, ...): the biggest button on the sheet, in an
 * Ionic toolbar at the bottom, in the same spot on every tab. Place it as the last thing inside the
 * form; its button submits that form.
 */
@Component({
  selector: 'app-save-bar',
  imports: [IonButton, IonToolbar],
  // Ionic's bottom padding keeps the button clear of the phone's home bar or gesture bar (Android's
  // browser reports no safe area, so the safe area alone left no gap). Under that, the bottom safe
  // area, as Ionic's footer adds it under a footer toolbar: the sheet scrolls, so this toolbar is in
  // the form rather than in an ion-footer.
  template: `
    <ion-toolbar class="pb-[env(safe-area-inset-bottom)]">
      <div class="ion-padding-horizontal ion-padding-bottom">
        @if (message(); as message) {
          <p class="muted ion-text-center">{{ message }}</p>
        }
        <ion-button expand="block" size="large" type="submit" [disabled]="disabled()">
          {{ label() }}
        </ion-button>
      </div>
    </ion-toolbar>
  `,
  host: { class: 'block' },
})
export class SaveBar {
  /** The button's text, e.g. "Save" or "Done & save". */
  readonly label: InputSignal<string> = input.required<string>();
  /** True while the form can't be saved (invalid, or already saving). */
  readonly disabled: InputSignal<boolean> = input(false);
  /** One muted line above the button, e.g. why it can't be saved yet. */
  readonly message: InputSignal<string | null> = input<string | null>(null);
}
