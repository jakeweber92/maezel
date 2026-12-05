import {
  Component,
  inject,
  input,
  InputSignal,
  output,
  OutputEmitterRef,
  signal,
  WritableSignal,
} from '@angular/core';
import {
  FieldTree,
  form,
  FormField,
  FormRoot,
  pattern,
  required,
  SchemaPathTree,
  TreeValidationResult,
} from '@angular/forms/signals';
import { IonButton } from '@ionic/angular/ion-button';
import { IonInput } from '@ionic/angular/ion-input';
import { IonItem } from '@ionic/angular/ion-item';
import { IonList } from '@ionic/angular/ion-list';
import { HouseholdService } from '../../core/household.service';
import { NETWORK_FAILURE_MESSAGE } from '../../core/run-save';
import { DisplayNameField } from '../display-name-field/display-name-field';
import { JoinHouseholdFormModel } from './join-household-form.model';

@Component({
  selector: 'app-join-household-form',
  imports: [DisplayNameField, FormField, FormRoot, IonButton, IonInput, IonItem, IonList],
  templateUrl: './join-household-form.html',
  host: { class: 'block' },
})
export class JoinHouseholdForm {
  protected readonly householdService: HouseholdService = inject(HouseholdService);
  /** "Your name", owned by the page so it's shared with the page's other form. */
  readonly displayName: InputSignal<FieldTree<string>> = input.required<FieldTree<string>>();
  readonly saved: OutputEmitterRef<void> = output<void>();

  private readonly model: WritableSignal<JoinHouseholdFormModel> = signal<JoinHouseholdFormModel>({
    inviteCode: this.householdService.invitedCode() ?? '',
  });

  protected readonly joinHouseholdForm: FieldTree<JoinHouseholdFormModel> = form(
    this.model,
    (path: SchemaPathTree<JoinHouseholdFormModel>) => {
      required(path.inviteCode, { message: 'Enter the code you were sent' });
      pattern(path.inviteCode, /^\s*[A-Za-z0-9]{4}-?[A-Za-z0-9]{4}\s*$/, {
        message: 'The code has 8 letters and numbers, like ABCD-EFGH',
      });
    },
    { submission: { action: () => this.acceptInvite() } },
  );

  /**
   * A wrong code shows under the invite code field. A lost connection, or an invite link (no field),
   * shows on the page via householdService.error, so Join can be tapped again.
   */
  private async acceptInvite(): Promise<TreeValidationResult> {
    const inviteCode: string = this.model().inviteCode;
    if (await this.householdService.acceptInvite(inviteCode, this.displayName()().value())) {
      this.saved.emit();
      return undefined;
    }
    const message: string = this.householdService.error() ?? '';
    if (this.householdService.invitedCode() || message === NETWORK_FAILURE_MESSAGE)
      return undefined;
    this.householdService.clearError();
    return { kind: 'acceptInviteFailed', message, fieldTree: this.joinHouseholdForm.inviteCode };
  }
}
