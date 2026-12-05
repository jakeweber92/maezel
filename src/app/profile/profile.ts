import { Component, input, InputSignal, output, OutputEmitterRef } from '@angular/core';
import { IonModal } from '@ionic/angular/ion-modal';
import { IonNav } from '@ionic/angular/ion-nav';
import { ProfilePage } from './profile-page/profile-page';

/**
 * The parent's profile and settings (Ionic's ion-modal, full screen), opened from the home header.
 * It starts on the Profile page; the Household and legal pages are pushed on top of it.
 */
@Component({
  selector: 'app-profile',
  imports: [IonModal, IonNav],
  templateUrl: './profile.html',
})
export class Profile {
  readonly isOpen: InputSignal<boolean> = input.required<boolean>();
  /** Emitted when the profile closes (the ×, Sign out, or leaving the household). */
  readonly closed: OutputEmitterRef<void> = output<void>();

  protected readonly profilePage: typeof ProfilePage = ProfilePage;

  protected close(): void {
    this.closed.emit();
  }
}
