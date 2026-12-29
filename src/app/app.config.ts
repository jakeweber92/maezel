import { ApplicationConfig, provideBrowserGlobalErrorListeners, isDevMode } from '@angular/core';
import { FormFieldBinding, provideSignalFormsConfig } from '@angular/forms/signals';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { provideRouter } from '@angular/router';

import { routes } from './app.routes';
import { provideServiceWorker } from '@angular/service-worker';
import { provideIonicAngular } from '@ionic/angular/provide';
import { KEYBOARD_HEIGHT_PX } from './keyboard.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    // The Analytics page's charts (ngx-charts) need Angular's animations, loaded when first used.
    provideAnimationsAsync(),
    // Ionic inputs show errorText when they have ion-touched and ion-invalid. Ionic copies those from
    // ng-touched / ng-invalid, but only on typing or blur, so an error that arrives after a save
    // (a wrong code or password) never showed. Setting the ion-* classes here keeps them current.
    provideSignalFormsConfig({
      classes: {
        'ng-touched': (field: FormFieldBinding): boolean => field.state().touched(),
        'ng-invalid': (field: FormFieldBinding): boolean => field.state().invalid(),
        'ion-touched': (field: FormFieldBinding): boolean => field.state().touched(),
        'ion-invalid': (field: FormFieldBinding): boolean => field.state().invalid(),
      },
    }),
    // Ionic components draw themselves iPhone-style on iPhones and Android-style on Android.
    // The keyboard height: see KeyboardService.
    provideIonicAngular({ keyboardHeight: KEYBOARD_HEIGHT_PX }),
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000',
    }),
  ],
};
