import { Component, computed, inject, Signal, signal, WritableSignal } from '@angular/core';
import { Router } from '@angular/router';
import { FieldTree, form, FormField, FormRoot, SchemaPathTree } from '@angular/forms/signals';
import { IonBackButton } from '@ionic/angular/ion-back-button';
import { IonButton } from '@ionic/angular/ion-button';
import { IonContent } from '@ionic/angular/ion-content';
import { IonToolbar } from '@ionic/angular/ion-toolbar';
import { IonTitle } from '@ionic/angular/ion-title';
import { IonHeader } from '@ionic/angular/ion-header';
import { IonButtons } from '@ionic/angular/ion-buttons';
import { IonInput } from '@ionic/angular/ion-input';
import { IonInputPasswordToggle } from '@ionic/angular/ion-input-password-toggle';
import { IonItem } from '@ionic/angular/ion-item';
import { IonList } from '@ionic/angular/ion-list';
import {
  applyEmailedCodeRules,
  applyEmailRules,
  applyNewPasswordRules,
  NEW_PASSWORD_HINT,
} from '../core/form-rules';
import { getErrorMessage } from '../core/run-save';
import { AuthService } from '../core/auth.service';
import {
  EnterResetCodeFormModel,
  NewPasswordFormModel,
  ResetPasswordStep,
  SendResetCodeFormModel,
} from './reset-password.model';

/** Forgot password: email a code, enter it, then choose a new password. Works signed in or out. */
@Component({
  selector: 'app-reset-password',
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
    IonTitle,
    IonToolbar,
  ],
  templateUrl: './reset-password.html',
  host: { class: 'ion-page' },
})
export class ResetPassword {
  private readonly authService: AuthService = inject(AuthService);
  private readonly router: Router = inject(Router);

  protected readonly newPasswordHint: string = NEW_PASSWORD_HINT;
  protected readonly step: WritableSignal<ResetPasswordStep> =
    signal<ResetPasswordStep>('sendCode');
  protected readonly stepError: WritableSignal<string | null> = signal<string | null>(null);

  private readonly sendCodeModel: WritableSignal<SendResetCodeFormModel> =
    signal<SendResetCodeFormModel>({ email: '' });

  protected readonly sendCodeForm: FieldTree<SendResetCodeFormModel> = form(
    this.sendCodeModel,
    (path: SchemaPathTree<SendResetCodeFormModel>) => applyEmailRules(path.email),
    { submission: { action: () => this.sendCode() } },
  );

  private readonly enterCodeModel: WritableSignal<EnterResetCodeFormModel> =
    signal<EnterResetCodeFormModel>({ code: '' });

  protected readonly enterCodeForm: FieldTree<EnterResetCodeFormModel> = form(
    this.enterCodeModel,
    (path: SchemaPathTree<EnterResetCodeFormModel>) => applyEmailedCodeRules(path.code),
    { submission: { action: () => this.verifyCode() } },
  );

  private readonly newPasswordModel: WritableSignal<NewPasswordFormModel> =
    signal<NewPasswordFormModel>({ newPassword: '', confirmPassword: '' });

  protected readonly newPasswordForm: FieldTree<NewPasswordFormModel> = form(
    this.newPasswordModel,
    (path: SchemaPathTree<NewPasswordFormModel>) =>
      applyNewPasswordRules(path.newPassword, path.confirmPassword),
    { submission: { action: () => this.setPassword() } },
  );

  protected readonly resetEmail: Signal<string> = computed(() => this.sendCodeModel().email.trim());

  protected showSendCodeStep(): void {
    this.enterCodeModel.set({ code: '' });
    this.stepError.set(null);
    this.step.set('sendCode');
  }

  /** Supabase doesn't say whether the address has an account, so the code step always follows. */
  private async sendCode(): Promise<void> {
    this.stepError.set(null);
    try {
      await this.authService.sendPasswordResetCode(this.resetEmail());
    } catch (err) {
      this.stepError.set(getErrorMessage(err));
      return;
    }
    this.step.set('enterCode');
  }

  /** An accepted code signs the user in, so the next step can set the password. */
  private async verifyCode(): Promise<void> {
    this.stepError.set(null);
    try {
      await this.authService.verifyPasswordResetCode(this.resetEmail(), this.enterCodeModel().code);
    } catch (err) {
      this.stepError.set(getErrorMessage(err));
      return;
    }
    this.step.set('chooseNewPassword');
  }

  private async setPassword(): Promise<void> {
    this.stepError.set(null);
    try {
      await this.authService.setPassword(this.newPasswordModel().newPassword);
    } catch (err) {
      this.stepError.set(getErrorMessage(err));
      return;
    }
    await this.router.navigate(['/']);
  }
}
