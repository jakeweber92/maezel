import { Component, inject } from '@angular/core';
import { AccountSettingsService } from '../../core/account-settings.service';
import { BABY_CARD_LINE_CHOICES, BabyCardLineChoice } from './baby-card-settings.model';
import { IonItem } from '@ionic/angular/ion-item';
import { IonLabel } from '@ionic/angular/ion-label';
import { IonList } from '@ionic/angular/ion-list';
import { IonListHeader } from '@ionic/angular/ion-list-header';
import { IonToggle } from '@ionic/angular/ion-toggle';

/**
 * Which lines this parent's baby cards show: Last feed, Last wet diaper and Last dirty diaper. Each switch applies
 * right away and is saved to their account, so it follows them to any phone.
 */
@Component({
  selector: 'app-baby-card-settings',
  imports: [IonItem, IonLabel, IonList, IonListHeader, IonToggle],
  // A list header over an inset list, as in a phone's Settings.
  template: `
    <ion-list-header>
      <ion-label>Baby cards</ion-label>
    </ion-list-header>
    <ion-list [inset]="true">
      @for (choice of lineChoices; track choice.setting) {
        <ion-item>
          <ion-toggle
            [checked]="accountSettingsService.babyCardSettings()[choice.setting]"
            [disabled]="accountSettingsService.isSaving()"
            (ionChange)="saveBabyCardSetting(choice, $event.detail.checked)"
            >{{ choice.label }}</ion-toggle
          >
        </ion-item>
      }
    </ion-list>
  `,
  host: { class: 'block' },
})
export class BabyCardSettings {
  protected readonly accountSettingsService: AccountSettingsService =
    inject(AccountSettingsService);
  protected readonly lineChoices: BabyCardLineChoice[] = BABY_CARD_LINE_CHOICES;

  protected saveBabyCardSetting(choice: BabyCardLineChoice, isShown: boolean): void {
    void this.accountSettingsService.saveBabyCardSetting(choice.setting, isShown); // accountSettingsService.error shows why if it fails
  }
}
