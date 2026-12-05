import { Component, inject, input, InputSignal } from '@angular/core';
import { IonBackButton } from '@ionic/angular/ion-back-button';
import { IonButton } from '@ionic/angular/ion-button';
import { IonButtons } from '@ionic/angular/ion-buttons';
import { IonContent } from '@ionic/angular/ion-content';
import { IonHeader } from '@ionic/angular/ion-header';
import { IonIcon } from '@ionic/angular/ion-icon';
import { IonTitle } from '@ionic/angular/ion-title';
import { IonToolbar } from '@ionic/angular/ion-toolbar';
import { ModalController } from '@ionic/angular/modal-controller';
import { closeOutline } from 'ionicons/icons';
import { LEGAL_CONTACT_EMAIL, LEGAL_EFFECTIVE_DATE } from '../legal.model';

/**
 * The Terms of Use, open to anyone: routed at /terms, pushed inside the Profile, and in a modal over
 * sign-up (with Close instead of the back arrow).
 */
@Component({
  selector: 'app-terms-of-use',
  imports: [
    IonBackButton,
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonIcon,
    IonTitle,
    IonToolbar,
  ],
  templateUrl: './terms-of-use.html',
  host: { class: 'ion-page' },
})
export class TermsOfUse {
  private readonly modalController: ModalController = inject(ModalController);

  /** Shown in a modal: Close instead of the back arrow. */
  readonly isInModal: InputSignal<boolean> = input<boolean>(false);

  protected readonly closeIcon: string = closeOutline;
  protected readonly contactEmail: string = LEGAL_CONTACT_EMAIL;
  protected readonly effectiveDate: string = LEGAL_EFFECTIVE_DATE;

  protected close(): void {
    void this.modalController.dismiss();
  }
}
