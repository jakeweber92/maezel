import { Component, inject, signal, WritableSignal } from '@angular/core';
import { Router } from '@angular/router';
import { FieldTree, form, FormField, FormRoot, SchemaPathTree } from '@angular/forms/signals';
import { isAuthError } from '@supabase/supabase-js';
import { IonBackButton } from '@ionic/angular/ion-back-button';
import { IonButton } from '@ionic/angular/ion-button';
import { IonButtons } from '@ionic/angular/ion-buttons';
import { IonContent } from '@ionic/angular/ion-content';
import { IonHeader } from '@ionic/angular/ion-header';
import { IonInput } from '@ionic/angular/ion-input';
import { IonInputPasswordToggle } from '@ionic/angular/ion-input-password-toggle';
import { IonItem } from '@ionic/angular/ion-item';
import { IonList } from '@ionic/angular/ion-list';
import { IonModal } from '@ionic/angular/ion-modal';
import { IonTitle } from '@ionic/angular/ion-title';
import { IonToolbar } from '@ionic/angular/ion-toolbar';
import { applyEmailRules, applyNewPasswordRules, NEW_PASSWORD_HINT } from '../core/form-rules';
import { getErrorMessage } from '../core/run-save';
import { AuthService } from '../core/auth.service';
import { PrivacyPolicy } from '../legal/privacy-policy/privacy-policy';
import { TermsOfUse } from '../legal/terms-of-use/terms-of-use';
import { LegalPageId, SignUpFormModel } from './sign-up.model';

@Component({
  selector: 'app-sign-up',
  imports: [
    FormField,
    FormRoot,
    IonBackButton,
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonInput,
    IonInputPasswordToggle,
    IonItem,
    IonList,
    IonModal,
    IonTitle,
    IonToolbar,
    PrivacyPolicy,
    TermsOfUse,
  ],
  templateUrl: './sign-up.html',
  host: { class: 'ion-page' },
})
export class SignUp {
  private readonly authService: AuthService = inject(AuthService);
  private readonly router: Router = inject(Router);

  protected readonly newPasswordHint: string = NEW_PASSWORD_HINT;

  private readonly model: WritableSignal<SignUpFormModel> = signal<SignUpFormModel>({
    email: '',
    password: '',
    confirmPassword: '',
  });

  protected readonly signUpForm: FieldTree<SignUpFormModel> = form(
    this.model,
    (path: SchemaPathTree<SignUpFormModel>) => {
      applyEmailRules(path.email);
      applyNewPasswordRules(path.password, path.confirmPassword);
    },
    { submission: { action: () => this.signUp() } },
  );

  protected readonly signUpError: WritableSignal<string | null> = signal<string | null>(null);

  /** The legal page shown over the form, so the form keeps what's typed. */
  protected readonly openLegalPageId: WritableSignal<LegalPageId | null> =
    signal<LegalPageId | null>(null);

  protected openLegalPage(event: MouseEvent, legalPageId: LegalPageId): void {
    event.preventDefault();
    this.openLegalPageId.set(legalPageId);
  }

  /** Supabase doesn't say whether the address already had an account, so the next page doesn't either. */
  private async signUp(): Promise<void> {
    const details: SignUpFormModel = this.model();
    const trimmedEmail: string = details.email.trim();
    this.signUpError.set(null);
    try {
      await this.authService.signUp(trimmedEmail, details.password);
    } catch (err) {
      this.signUpError.set(
        isAuthError(err) && err.code === 'user_already_exists'
          ? "There's already an account for this email. Sign in, or reset your password."
          : getErrorMessage(err),
      );
      return;
    }
    await this.router.navigate(['/verify-email'], { queryParams: { email: trimmedEmail } });
  }
}
