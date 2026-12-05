import { Component, inject, signal, WritableSignal } from '@angular/core';
import { Router } from '@angular/router';
import { FieldTree, form, SchemaPathTree } from '@angular/forms/signals';
import { IonButton } from '@ionic/angular/ion-button';
import { IonContent } from '@ionic/angular/ion-content';
import { HouseholdService } from '../core/household.service';
import { AuthService } from '../core/auth.service';
import { applyDisplayNameRules } from '../core/form-rules';
import { ConfirmDialog } from '../shared/confirm-dialog';
import { Tab, TabSwitcher } from '../shared/controls/tab-switcher';
import { CreateHouseholdForm } from './create-household-form/create-household-form';
import { JoinHouseholdForm } from './join-household-form/join-household-form';
import { WelcomeTab } from './welcome.model';

/** A new account starts here: create a household, or join one with an invite code. */
@Component({
  selector: 'app-welcome',
  imports: [CreateHouseholdForm, IonButton, IonContent, JoinHouseholdForm, TabSwitcher],
  templateUrl: './welcome.html',
  host: { class: 'ion-page' },
})
export class Welcome {
  protected readonly authService: AuthService = inject(AuthService);
  protected readonly householdService: HouseholdService = inject(HouseholdService);
  private readonly router: Router = inject(Router);
  private readonly confirmDialog: ConfirmDialog = inject(ConfirmDialog);

  protected readonly tab: WritableSignal<WelcomeTab> = signal<WelcomeTab>('create');
  protected readonly tabs: Tab<WelcomeTab>[] = [
    { id: 'create', label: 'Create a household' },
    { id: 'join', label: 'Join with a code' },
  ];

  /** "Your name", shared by both tabs' forms. */
  private readonly displayNameModel: WritableSignal<string> = signal<string>('');
  protected readonly displayNameForm: FieldTree<string> = form(
    this.displayNameModel,
    (path: SchemaPathTree<string>) => applyDisplayNameRules(path),
  );

  protected async openHome(): Promise<void> {
    await this.router.navigate(['/']);
  }

  protected async signOut(): Promise<void> {
    await this.authService.signOut();
  }

  protected async deleteAccount(): Promise<void> {
    const isConfirmed: boolean = await this.confirmDialog.ask({
      header: 'Delete your account?',
      message: "This deletes your login. This can't be undone.",
      confirmText: 'Delete account',
    });
    if (isConfirmed) await this.authService.deleteAccount();
  }
}
