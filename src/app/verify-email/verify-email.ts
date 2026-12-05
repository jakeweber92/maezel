import { Component, inject, signal, WritableSignal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FieldTree, form, FormField, FormRoot, SchemaPathTree } from '@angular/forms/signals';
import { IonBackButton } from '@ionic/angular/ion-back-button';
import { IonButton } from '@ionic/angular/ion-button';
import { IonContent } from '@ionic/angular/ion-content';
import { IonToolbar } from '@ionic/angular/ion-toolbar';
import { IonTitle } from '@ionic/angular/ion-title';
import { IonHeader } from '@ionic/angular/ion-header';
import { IonButtons } from '@ionic/angular/ion-buttons';
import { IonInput } from '@ionic/angular/ion-input';
import { IonItem } from '@ionic/angular/ion-item';
import { IonList } from '@ionic/angular/ion-list';
import { applyEmailedCodeRules, applyEmailRules } from '../core/form-rules';
import { getErrorMessage } from '../core/run-save';
import { AuthService } from '../core/auth.service';
import { ResendCodeResult, VerifyEmailFormModel } from './verify-email.model';

@Component({
  selector: 'app-verify-email',
  imports: [
    FormField,
    FormRoot,
    IonBackButton,
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonInput,
    IonItem,
    IonList,
    IonTitle,
    IonToolbar,
  ],
  templateUrl: './verify-email.html',
  host: { class: 'ion-page' },
})
export class VerifyEmail {
  private readonly authService: AuthService = inject(AuthService);
  private readonly router: Router = inject(Router);
  private readonly route: ActivatedRoute = inject(ActivatedRoute);

  /** The email comes from `?email=` (set by sign-up and the login page). */
  private readonly model: WritableSignal<VerifyEmailFormModel> = signal<VerifyEmailFormModel>({
    email: this.route.snapshot.queryParamMap.get('email') ?? '',
    code: '',
  });

  protected readonly verifyEmailForm: FieldTree<VerifyEmailFormModel> = form(
    this.model,
    (path: SchemaPathTree<VerifyEmailFormModel>) => {
      applyEmailRules(path.email);
      applyEmailedCodeRules(path.code);
    },
    { submission: { action: () => this.verifyCode() } },
  );

  protected readonly verifyCodeError: WritableSignal<string | null> = signal<string | null>(null);

  protected readonly isResendingCode: WritableSignal<boolean> = signal<boolean>(false);
  protected readonly resendCodeResult: WritableSignal<ResendCodeResult | null> =
    signal<ResendCodeResult | null>(null);

  private async verifyCode(): Promise<void> {
    const { email, code }: VerifyEmailFormModel = this.model();
    this.verifyCodeError.set(null);
    try {
      await this.authService.verifySignUpCode(email.trim(), code);
    } catch (err) {
      this.verifyCodeError.set(getErrorMessage(err));
      return;
    }
    await this.router.navigate(['/']);
  }

  protected async resendCode(): Promise<void> {
    const trimmedEmail: string = this.model().email.trim();
    this.isResendingCode.set(true);
    this.resendCodeResult.set(null);
    this.verifyCodeError.set(null);
    try {
      await this.authService.resendSignUpCode(trimmedEmail);
      this.resendCodeResult.set({
        kind: 'sent',
        message: `Sent a new code to ${trimmedEmail}. Use the newest email.`,
      });
    } catch (err) {
      this.resendCodeResult.set({ kind: 'failed', message: getErrorMessage(err) });
    } finally {
      this.isResendingCode.set(false);
    }
  }
}
