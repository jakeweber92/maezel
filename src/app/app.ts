import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { IonApp } from '@ionic/angular/ion-app';
import { SwUpdate, VersionEvent } from '@angular/service-worker';
import { AccountSettingsService } from './core/account-settings.service';
import { KeyboardService } from './keyboard.service';
import { AuthService } from './core/auth.service';

@Component({
  selector: 'app-root',
  imports: [IonApp, RouterOutlet],
  // ion-app is Ionic's root: it sizes the screen and is where alerts and toasts are shown.
  template: '<ion-app><router-outlet /></ion-app>',
})
export class App {
  constructor() {
    // Signed out anywhere: back to login. See AuthService.
    inject(AuthService);

    // Light or dark mode, from the phone and the parent's Appearance setting: see AccountSettingsService.
    inject(AccountSettingsService);

    // Typing a note with the on-screen keyboard: see KeyboardService.
    inject(KeyboardService).start();

    // New deploys: check on launch and whenever the app comes back to the foreground,
    // and reload as soon as the new version is downloaded (otherwise phones keep the old one).
    const swUpdate: SwUpdate = inject(SwUpdate);
    if (swUpdate.isEnabled) {
      swUpdate.versionUpdates.subscribe((e: VersionEvent) => {
        if (e.type === 'VERSION_READY') document.location.reload();
      });
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible')
          void swUpdate.checkForUpdate().catch(() => undefined);
      });
    }
  }
}
