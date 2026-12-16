import { Component, computed, inject, Signal } from '@angular/core';
import { IonButton } from '@ionic/angular/ion-button';
import { IonButtons } from '@ionic/angular/ion-buttons';
import { IonContent } from '@ionic/angular/ion-content';
import { IonHeader } from '@ionic/angular/ion-header';
import { IonIcon } from '@ionic/angular/ion-icon';
import { IonItem } from '@ionic/angular/ion-item';
import { IonLabel } from '@ionic/angular/ion-label';
import { IonList } from '@ionic/angular/ion-list';
import { IonListHeader } from '@ionic/angular/ion-list-header';
import { IonNav } from '@ionic/angular/ion-nav';
import { IonTitle } from '@ionic/angular/ion-title';
import { IonToolbar } from '@ionic/angular/ion-toolbar';
import { ModalController } from '@ionic/angular/modal-controller';
import { closeOutline } from 'ionicons/icons';
import { AuthService } from '../../core/auth.service';
import { PrivacyPolicy } from '../../legal/privacy-policy/privacy-policy';
import { TermsOfUse } from '../../legal/terms-of-use/terms-of-use';
import { HouseholdService } from '../../core/household.service';
import { ChildRow } from '../../database/database-rows';
import { ConfirmDialog } from '../../shared/confirm-dialog';
import { AppearanceSetting } from '../appearance-setting/appearance-setting';
import { BabyCardSettings } from '../baby-card-settings/baby-card-settings';
import { ChangePasswordPage } from '../change-password-page/change-password-page';
import { HouseholdPage } from '../household-page/household-page';

/** The Profile's first page: Appearance, the baby cards, the household, the legal pages and the account. */
@Component({
  selector: 'app-profile-page',
  imports: [
    AppearanceSetting,
    BabyCardSettings,
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonIcon,
    IonItem,
    IonLabel,
    IonList,
    IonListHeader,
    IonTitle,
    IonToolbar,
  ],
  templateUrl: './profile-page.html',
  host: { class: 'ion-page' },
})
export class ProfilePage {
  protected readonly authService: AuthService = inject(AuthService);
  private readonly householdService: HouseholdService = inject(HouseholdService);
  private readonly confirmDialog: ConfirmDialog = inject(ConfirmDialog);
  private readonly modalController: ModalController = inject(ModalController);
  private readonly nav: IonNav = inject(IonNav);

  protected readonly closeIcon: string = closeOutline;

  protected readonly signedInEmail: Signal<string> = computed(
    () => this.authService.session()?.user.email ?? '',
  );

  /** "Ava, Ben · 2 members" */
  protected readonly householdSummary: Signal<string> = computed(() => {
    const babyNames: string = this.householdService
      .children()
      .map((child: ChildRow) => child.name)
      .join(', ');
    const memberCount: number = this.householdService.memberCount();
    return `${babyNames} · ${memberCount} ${memberCount === 1 ? 'member' : 'members'}`;
  });

  protected close(): void {
    void this.modalController.dismiss();
  }

  protected openHouseholdPage(): void {
    void this.nav.push(HouseholdPage);
  }

  protected openPrivacyPolicyPage(): void {
    void this.nav.push(PrivacyPolicy);
  }

  protected openTermsOfUsePage(): void {
    void this.nav.push(TermsOfUse);
  }

  protected openChangePasswordPage(): void {
    void this.nav.push(ChangePasswordPage);
  }

  protected async signOut(): Promise<void> {
    await this.modalController.dismiss();
    await this.authService.signOut();
  }

  protected async deleteAccount(): Promise<void> {
    const isConfirmed: boolean = await this.confirmDialog.ask({
      header: 'Delete your account?',
      message:
        "This deletes your login and takes you out of your household. If you're its only member, " +
        "the household and everything logged in it are deleted too. This can't be undone.",
      confirmText: 'Delete Account',
    });
    if (isConfirmed && (await this.authService.deleteAccount())) {
      await this.modalController.dismiss();
    }
  }
}
