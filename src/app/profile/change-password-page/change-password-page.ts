import { Component, inject, signal, WritableSignal } from '@angular/core';
import {
  FieldTree,
  form,
  FormField,
  FormRoot,
  required,
  SchemaPathTree,
  TreeValidationResult,
} from '@angular/forms/signals';
import { isAuthError } from '@supabase/supabase-js';
import { IonBackButton } from '@ionic/angular/ion-back-button';
import { IonButtons } from '@ionic/angular/ion-buttons';
import { IonContent } from '@ionic/angular/ion-content';
import { IonHeader } from '@ionic/angular/ion-header';
import { IonInput } from '@ionic/angular/ion-input';
import { IonInputPasswordToggle } from '@ionic/angular/ion-input-password-toggle';
import { IonItem } from '@ionic/angular/ion-item';
import { IonList } from '@ionic/angular/ion-list';
import { IonNav } from '@ionic/angular/ion-nav';
import { IonTitle } from '@ionic/angular/ion-title';
import { IonToolbar } from '@ionic/angular/ion-toolbar';
import { AuthService } from '../../core/auth.service';
import { applyNewPasswordRules, NEW_PASSWORD_HINT } from '../../core/form-rules';
import { getErrorMessage } from '../../core/run-save';
import { SaveBar } from '../../shared/save-bar/save-bar';
import { ChangePasswordFormModel } from './change-password-page.model';

/** Profile › Change password: the current password, then the new one twice. Saving goes back to Profile. */
@Component({
  selector: 'app-change-password-page',
  imports: [
    FormField,
    FormRoot,
    IonBackButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonInput,
    IonInputPasswordToggle,
    IonItem,
    IonList,
    IonTitle,
    IonToolbar,
    SaveBar,
  ],
  templateUrl: './change-password-page.html',
  host: { class: 'ion-page' },
})
export class ChangePasswordPage {
  private readonly authService: AuthService = inject(AuthService);
  private readonly nav: IonNav = inject(IonNav);

  protected readonly newPasswordHint: string = NEW_PASSWORD_HINT;
  protected readonly saveError: WritableSignal<string | null> = signal<string | null>(null);

  private readonly model: WritableSignal<ChangePasswordFormModel> = signal<ChangePasswordFormModel>(
    { currentPassword: '', newPassword: '', confirmPassword: '' },
  );

  protected readonly changePasswordForm: FieldTree<ChangePasswordFormModel> = form(
    this.model,
    (path: SchemaPathTree<ChangePasswordFormModel>) => {
      required(path.currentPassword, { message: 'Enter your current password' });
      applyNewPasswordRules(path.newPassword, path.confirmPassword);
    },
    { submission: { action: () => this.savePassword() } },
  );

  /** A wrong current password shows under that field; anything else under the form. */
  private async savePassword(): Promise<TreeValidationResult> {
    const { currentPassword, newPassword }: ChangePasswordFormModel = this.model();
    this.saveError.set(null);
    try {
      await this.authService.changePassword(currentPassword, newPassword);
    } catch (err) {
      if (isAuthError(err) && err.code === 'current_password_invalid') {
        return {
          kind: 'wrongCurrentPassword',
          message: "That isn't your current password",
          fieldTree: this.changePasswordForm.currentPassword,
        };
      }
      this.saveError.set(getErrorMessage(err));
      return undefined;
    }
    await this.nav.pop();
    return undefined;
  }
}
