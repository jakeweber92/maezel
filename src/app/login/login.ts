import { Component, inject, signal, WritableSignal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  FieldTree,
  form,
  FormField,
  FormRoot,
  required,
  SchemaPathTree,
} from '@angular/forms/signals';
import { isAuthError } from '@supabase/supabase-js';
import { applyEmailRules } from '../core/form-rules';
import { getErrorMessage } from '../core/run-save';
import { AuthService } from '../core/auth.service';
import { SupabaseService } from '../database/supabase.service';
import { IonButton } from '@ionic/angular/ion-button';
import { IonContent } from '@ionic/angular/ion-content';
import { IonInput } from '@ionic/angular/ion-input';
import { IonInputPasswordToggle } from '@ionic/angular/ion-input-password-toggle';
import { LoginFormModel, SignInError } from './login.model';
import { IonItem } from '@ionic/angular/ion-item';
import { IonList } from '@ionic/angular/ion-list';

@Component({
  selector: 'app-login',
  imports: [
    FormField,
    FormRoot,
    IonButton,
    IonContent,
    IonInput,
    IonInputPasswordToggle,
    IonItem,
    IonList,
    RouterLink,
  ],
  templateUrl: './login.html',
  host: { class: 'ion-page' },
})
export class Login {
  private readonly authService: AuthService = inject(AuthService);
  private readonly router: Router = inject(Router);

  protected readonly isConfigured: boolean = inject(SupabaseService).isConfigured;

  /** The form's data. Signal Forms reads and writes this signal as the user types. */
  private readonly model: WritableSignal<LoginFormModel> = signal<LoginFormModel>({
    email: '',
    password: '',
  });

  /** The Signal Form over `model`: validation, plus what Sign in does (runs only when valid). */
  protected readonly loginForm: FieldTree<LoginFormModel> = form(
    this.model,
    (path: SchemaPathTree<LoginFormModel>) => {
      applyEmailRules(path.email);
      required(path.password);
    },
    { submission: { action: () => this.signIn() } },
  );

  /**
   * Why the last sign-in failed, shown under the fields. Kept out of the form's errors on purpose:
   * a form error would make the form invalid until a field changes, so Sign in couldn't be retried.
   */
  protected readonly signInError: WritableSignal<SignInError | null> = signal<SignInError | null>(
    null,
  );

  private async signIn(): Promise<void> {
    const credentials: LoginFormModel = this.model();
    this.signInError.set(null);
    try {
      await this.authService.signIn(credentials.email.trim(), credentials.password);
    } catch (err) {
      if (isAuthError(err) && err.code === 'email_not_confirmed') {
        this.signInError.set({
          kind: 'emailNotConfirmed',
          message: 'Confirm your email address before signing in.',
        });
      } else if (isAuthError(err) && err.code === 'invalid_credentials') {
        this.signInError.set({ kind: 'signInFailed', message: 'Wrong email or password.' });
      } else {
        this.signInError.set({ kind: 'signInFailed', message: getErrorMessage(err) });
      }
      return;
    }
    await this.router.navigate(['/']);
  }

  protected async openEmailConfirmation(): Promise<void> {
    await this.router.navigate(['/verify-email'], {
      queryParams: { email: this.model().email.trim() },
    });
  }
}
