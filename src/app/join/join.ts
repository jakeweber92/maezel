import { Component, computed, inject, Signal, signal, WritableSignal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FieldTree, form, SchemaPathTree } from '@angular/forms/signals';
import { IonButton } from '@ionic/angular/ion-button';
import { IonContent } from '@ionic/angular/ion-content';
import { AuthService } from '../core/auth.service';
import { applyDisplayNameRules } from '../core/form-rules';
import { HouseholdService } from '../core/household.service';
import { HouseholdInviteDetailsRow } from '../database/database-rows';
import { JoinHouseholdForm } from '../welcome/join-household-form/join-household-form';
import { JoinStep } from './join.model';

/** Where an invite link lands: create an account or sign in, then join the household. */
@Component({
  selector: 'app-join',
  imports: [IonButton, IonContent, JoinHouseholdForm, RouterLink],
  templateUrl: './join.html',
  host: { class: 'ion-page' },
})
export class Join {
  private readonly authService: AuthService = inject(AuthService);
  protected readonly householdService: HouseholdService = inject(HouseholdService);
  private readonly router: Router = inject(Router);
  private readonly route: ActivatedRoute = inject(ActivatedRoute);

  private readonly isCheckingSession: WritableSignal<boolean> = signal<boolean>(true);

  private readonly displayNameModel: WritableSignal<string> = signal<string>('');
  protected readonly displayNameForm: FieldTree<string> = form(
    this.displayNameModel,
    (path: SchemaPathTree<string>) => applyDisplayNameRules(path),
  );

  protected readonly step: Signal<JoinStep> = computed((): JoinStep => {
    if (this.isCheckingSession()) return 'loading';
    if (!this.authService.session()) return 'signed-out';
    const invitedHousehold: HouseholdInviteDetailsRow | null =
      this.householdService.invitedHousehold();
    if (!invitedHousehold) return this.householdService.error() ? 'load-failed' : 'loading';
    if (invitedHousehold.error) return 'invite-unusable';
    if (invitedHousehold.is_in_this_household) return 'already-in-this-household';
    if (invitedHousehold.is_in_other_household) return 'in-other-household';
    return 'join';
  });

  protected readonly joinHeading: Signal<string> = computed((): string => {
    const inviterName: string | null | undefined =
      this.householdService.invitedHousehold()?.inviter_name;
    return inviterName ? `Join ${inviterName}'s household` : 'Join this household';
  });

  /** The server's reason only when it's "Too many tries"; otherwise it can't tell expired, used and deleted apart. */
  protected readonly inviteUnusableMessage: Signal<string> = computed((): string => {
    const error: string | null | undefined = this.householdService.invitedHousehold()?.error;
    return error?.startsWith('Too many tries')
      ? error
      : "This invite link doesn't work. It may have expired, been used or been deleted. Ask for a new link.";
  });

  constructor() {
    this.householdService.saveInvitedCode(this.route.snapshot.paramMap.get('inviteCode') ?? '');
    void this.loadInvitedHousehold();
  }

  protected async loadInvitedHousehold(): Promise<void> {
    const isSignedIn: boolean = (await this.authService.getSession()) !== null;
    this.isCheckingSession.set(false);
    if (isSignedIn) await this.householdService.loadInvitedHousehold();
  }

  protected async openHome(): Promise<void> {
    await this.router.navigate(['/']);
  }

  protected async openWelcome(): Promise<void> {
    this.householdService.deleteInvitedCode();
    await this.router.navigate(['/welcome']);
  }
}
