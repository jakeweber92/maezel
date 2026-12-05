import { Component, inject } from '@angular/core';
import { IonItem } from '@ionic/angular/ion-item';
import { IonList } from '@ionic/angular/ion-list';
import { IonListHeader } from '@ionic/angular/ion-list-header';
import { IonLabel } from '@ionic/angular/ion-label';
import { IonSelect } from '@ionic/angular/ion-select';
import { IonSelectOption } from '@ionic/angular/ion-select-option';
import { AccountSettingsService } from '../../core/account-settings.service';
import { Appearance } from '../../core/models';
import { Choice } from '../../shared/controls/choice-chips';
import { APPEARANCE_CHOICES } from './appearance-setting.model';

/**
 * Light or dark mode for this parent: System (follow the phone), Light or Dark. It switches right
 * away and is saved to their account, so it follows them to any phone.
 */
@Component({
  selector: 'app-appearance-setting',
  imports: [IonItem, IonLabel, IonList, IonListHeader, IonSelect, IonSelectOption],
  template: `
    <ion-list-header>
      <ion-label>Appearance</ion-label>
    </ion-list-header>
    <ion-list [inset]="true">
      <ion-item>
        <ion-select
          label="Appearance"
          interface="popover"
          [value]="accountSettingsService.appearance()"
          [disabled]="accountSettingsService.isSaving()"
          (ionChange)="saveAppearance($event.detail.value)"
        >
          @for (choice of appearanceChoices; track choice.id) {
            <ion-select-option [value]="choice.id">{{ choice.label }}</ion-select-option>
          }
        </ion-select>
      </ion-item>
    </ion-list>
  `,
  host: { class: 'block' },
})
export class AppearanceSetting {
  protected readonly accountSettingsService: AccountSettingsService =
    inject(AccountSettingsService);
  protected readonly appearanceChoices: Choice<Appearance>[] = APPEARANCE_CHOICES;

  protected saveAppearance(appearance: Appearance): void {
    void this.accountSettingsService.saveAppearance(appearance); // accountSettingsService.error shows why if it fails
  }
}
