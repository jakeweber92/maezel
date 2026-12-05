import { Component, computed, inject, linkedSignal, Signal, WritableSignal } from '@angular/core';
import { Router } from '@angular/router';
import {
  applyEach,
  FieldTree,
  form,
  FormField,
  PathKind,
  SchemaPathTree,
  submit,
  TreeValidationResult,
} from '@angular/forms/signals';
import { IonBackButton } from '@ionic/angular/ion-back-button';
import { IonButtons } from '@ionic/angular/ion-buttons';
import { IonContent } from '@ionic/angular/ion-content';
import { IonHeader } from '@ionic/angular/ion-header';
import { IonInput } from '@ionic/angular/ion-input';
import { IonItem } from '@ionic/angular/ion-item';
import { IonLabel } from '@ionic/angular/ion-label';
import { IonList } from '@ionic/angular/ion-list';
import { IonListHeader } from '@ionic/angular/ion-list-header';
import { IonTitle } from '@ionic/angular/ion-title';
import { IonToolbar } from '@ionic/angular/ion-toolbar';
import { ModalController } from '@ionic/angular/modal-controller';
import { AuthService } from '../../core/auth.service';
import {
  CHILD_COLOR_CHOICES,
  getChildColorName,
  getChildSlotLetter,
  getNewBabyNameAndColor,
  getNextSlot,
  MAXIMUM_BABIES,
} from '../../core/child-display';
import { applyNameRules } from '../../core/form-rules';
import { HouseholdService } from '../../core/household.service';
import { ChildNameAndColor } from '../../core/models';
import { ChildRow } from '../../database/database-rows';
import { ColorChoice, ColorPicker } from '../../shared/controls/color-picker';
import { ConfirmDialog } from '../../shared/confirm-dialog';
import { HouseholdInvite } from '../household-invite/household-invite';
import { HouseholdBabyEntry, HouseholdPageFormModel } from './household-page.model';

/**
 * The household, pushed inside the Profile: its babies (each name saves when the field is left,
 * each color when it's picked), adding and removing a baby, its members, invite links, and leaving.
 */
@Component({
  selector: 'app-household-page',
  imports: [
    ColorPicker,
    FormField,
    HouseholdInvite,
    IonBackButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonInput,
    IonItem,
    IonLabel,
    IonList,
    IonListHeader,
    IonTitle,
    IonToolbar,
  ],
  templateUrl: './household-page.html',
  host: { class: 'ion-page' },
})
export class HouseholdPage {
  protected readonly householdService: HouseholdService = inject(HouseholdService);
  private readonly authService: AuthService = inject(AuthService);
  private readonly confirmDialog: ConfirmDialog = inject(ConfirmDialog);
  private readonly modalController: ModalController = inject(ModalController);
  private readonly router: Router = inject(Router);

  protected readonly getChildSlotLetter: typeof getChildSlotLetter = getChildSlotLetter;
  protected readonly colorChoices: ColorChoice[] = CHILD_COLOR_CHOICES;

  /**
   * Refilled from the household whenever its babies change (here or on the other phone), except a
   * name that's still being typed (it differs from what was saved), so a reload doesn't wipe it.
   */
  private readonly model: WritableSignal<HouseholdPageFormModel> = linkedSignal<
    ChildRow[],
    HouseholdPageFormModel
  >({
    source: () => this.householdService.children(),
    computation: (
      children: ChildRow[],
      previous?: { source: ChildRow[]; value: HouseholdPageFormModel },
    ): HouseholdPageFormModel => ({
      babies: children.map((child: ChildRow, index: number): HouseholdBabyEntry => ({
        childId: child.id,
        name: this.getTypedName(child.id, previous) ?? child.name,
        color: getEditableColor(child, index),
      })),
    }),
  });

  protected readonly householdForm: FieldTree<HouseholdPageFormModel> = form(
    this.model,
    (path: SchemaPathTree<HouseholdPageFormModel>) => {
      applyEach(path.babies, (baby: SchemaPathTree<HouseholdBabyEntry, PathKind.Item>) =>
        applyNameRules(baby.name, 'Enter a name'),
      );
    },
  );

  protected readonly canAddBaby: Signal<boolean> = computed(
    () => this.householdService.children().length < MAXIMUM_BABIES,
  );
  protected readonly canRemoveBaby: Signal<boolean> = computed(
    () => this.householdService.children().length > 1,
  );

  /** Each member's name, with "(you)" after the signed-in parent's. */
  protected readonly memberNames: Signal<string[]> = computed(() => {
    const signedInUserId: string | undefined = this.authService.session()?.user.id;
    return Object.entries(this.householdService.memberNamesByUserId()).map(
      ([userId, name]: [string, string]): string =>
        userId === signedInUserId ? `${name} (you)` : name,
    );
  });

  /** A blank or too long name isn't saved: the field says why. A failed save shows under it too. */
  protected async saveBabyName(baby: FieldTree<HouseholdBabyEntry>): Promise<void> {
    await submit(baby.name, async (): Promise<TreeValidationResult> => {
      const { childId, name }: HouseholdBabyEntry = baby().value();
      const isSaved: boolean = await this.householdService.saveChildNamesAndColors({
        [childId]: { name },
      });
      return isSaved ? undefined : { kind: 'save', message: this.householdService.error() ?? '' };
    });
  }

  /** A failed save puts the saved color back (householdService.error shows why). */
  protected async saveBabyColor(child: ChildRow, index: number): Promise<void> {
    const colorField: FieldTree<string> = this.householdForm.babies[index].color;
    const isSaved: boolean = await this.householdService.saveChildNamesAndColors({
      [child.id]: { color: colorField().value() },
    });
    if (!isSaved) colorField().value.set(getEditableColor(child, index));
  }

  protected saveNewBaby(): void {
    const slot: number = getNextSlot(
      this.householdService.children().map((child: ChildRow) => child.slot),
    );
    const { name, color }: ChildNameAndColor = getNewBabyNameAndColor(slot);
    void this.householdService.saveBaby(name, color); // householdService.error shows why if it fails
  }

  protected async deleteBaby(child: ChildRow): Promise<void> {
    const isConfirmed: boolean = await this.confirmDialog.ask({
      header: `Remove ${child.name}?`,
      message: `This also deletes all of ${child.name}'s feeds, diapers and notes.`,
      confirmText: 'Remove',
    });
    if (isConfirmed) await this.householdService.deleteBaby(child.id); // householdService.error shows why if it fails
  }

  /** After leaving, the welcome page offers to create or join a household. */
  protected async leaveHousehold(): Promise<void> {
    const isLastMember: boolean = this.householdService.memberCount() <= 1;
    const isConfirmed: boolean = await this.confirmDialog.ask({
      header: 'Leave household?',
      message: isLastMember
        ? "You're its only member, so this also deletes the household, its babies and all their entries."
        : "You'll stop seeing this household. You can come back with a new invite.",
      confirmText: 'Leave',
    });
    if (!isConfirmed || !(await this.householdService.leaveHousehold())) return;
    await this.modalController.dismiss();
    await this.router.navigate(['/welcome']);
  }

  /** The name typed for this baby before the reload, if it hadn't been saved yet. */
  private getTypedName(
    childId: string,
    previous?: { source: ChildRow[]; value: HouseholdPageFormModel },
  ): string | null {
    const typedName: string | undefined = previous?.value.babies.find(
      (baby: HouseholdBabyEntry) => baby.childId === childId,
    )?.name;
    const savedName: string | undefined = previous?.source.find(
      (child: ChildRow) => child.id === childId,
    )?.name;
    return typedName !== undefined && typedName !== savedName ? typedName : null;
  }
}

function getEditableColor(child: ChildRow, index: number): string {
  return getChildColorName(child, index) ?? child.color ?? '';
}
