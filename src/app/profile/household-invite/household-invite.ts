import { Component, inject, signal, WritableSignal } from '@angular/core';
import { IonButton } from '@ionic/angular/ion-button';
import { IonItem } from '@ionic/angular/ion-item';
import { IonLabel } from '@ionic/angular/ion-label';
import { IonList } from '@ionic/angular/ion-list';
import { IonListHeader } from '@ionic/angular/ion-list-header';
import { ClockService } from '../../core/clock.service';
import { HouseholdService } from '../../core/household.service';
import { formatDayAndTime } from '../../core/time';
import { HouseholdInviteRow } from '../../database/database-rows';
import { ConfirmDialog } from '../../shared/confirm-dialog';

/** Invite people to this household: make a link per person, copy it, or delete it. */
@Component({
  selector: 'app-household-invite',
  imports: [IonButton, IonItem, IonLabel, IonList, IonListHeader],
  template: `
    <ion-list-header>
      <ion-label>Invite to household</ion-label>
    </ion-list-header>
    <ion-list [inset]="true">
      @for (invite of householdService.openInvites(); track invite.code) {
        <ion-item>
          <ion-label class="ion-text-wrap">
            <h2 [attr.aria-label]="'Invite code ' + getSpokenInviteCode(invite.code)">
              {{ formatInviteCode(invite.code) }}
            </h2>
            <p>Works for one person, until {{ getInviteExpiry(invite) }}.</p>
          </ion-label>
          <ion-button slot="end" fill="clear" (click)="copyInviteLink(invite.code)">
            {{ copiedInviteCode() === invite.code ? 'Link copied' : 'Copy invite link' }}
          </ion-button>
          <ion-button
            slot="end"
            fill="clear"
            [disabled]="householdService.isSaving()"
            (click)="deleteHouseholdInvite(invite.code)"
          >
            Delete
          </ion-button>
        </ion-item>
      }
      <ion-item
        [button]="true"
        [disabled]="householdService.isSaving()"
        (click)="saveHouseholdInvite()"
      >
        <ion-label>Create invite link</ion-label>
      </ion-item>
    </ion-list>
    <p class="muted ion-padding-horizontal text-sm">Send a link to each person you're inviting.</p>
  `,
  host: { class: 'block' },
})
export class HouseholdInvite {
  protected readonly householdService: HouseholdService = inject(HouseholdService);
  private readonly clock: ClockService = inject(ClockService);
  private readonly confirmDialog: ConfirmDialog = inject(ConfirmDialog);

  protected readonly copiedInviteCode: WritableSignal<string | null> = signal<string | null>(null);

  /** ABCDEFGH is shown as ABCD-EFGH. */
  protected formatInviteCode(code: string): string {
    return `${code.slice(0, 4)}-${code.slice(4)}`;
  }

  /** Read out one character at a time. */
  protected getSpokenInviteCode(code: string): string {
    return code.split('').join(' ');
  }

  protected getInviteExpiry(invite: HouseholdInviteRow): string {
    return formatDayAndTime(invite.expires_at, this.clock.nowMs());
  }

  protected saveHouseholdInvite(): void {
    void this.householdService.saveHouseholdInvite(); // householdService.error shows why if it fails
  }

  protected async deleteHouseholdInvite(inviteCode: string): Promise<void> {
    const isConfirmed: boolean = await this.confirmDialog.ask({
      header: `Delete ${this.formatInviteCode(inviteCode)}?`,
      message: "Anyone you've sent this link to won't be able to join with it.",
      confirmText: 'Delete',
    });
    if (isConfirmed) await this.householdService.deleteHouseholdInvite(inviteCode); // householdService.error shows why if it fails
  }

  protected async copyInviteLink(inviteCode: string): Promise<void> {
    const inviteLink: string = `${window.location.origin}/join/${inviteCode}`;
    await navigator.clipboard.writeText(inviteLink);
    this.copiedInviteCode.set(inviteCode);
  }
}
