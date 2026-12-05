import {
  Component,
  computed,
  inject,
  input,
  InputSignal,
  output,
  OutputEmitterRef,
  Signal,
  signal,
  WritableSignal,
} from '@angular/core';
import {
  applyEach,
  FieldTree,
  form,
  FormRoot,
  PathKind,
  SchemaPathTree,
} from '@angular/forms/signals';
import { IonButton } from '@ionic/angular/ion-button';
import { IonLabel } from '@ionic/angular/ion-label';
import { IonList } from '@ionic/angular/ion-list';
import { IonListHeader } from '@ionic/angular/ion-list-header';
import { getNewBabyNameAndColor, getSlotLetter, MAXIMUM_BABIES } from '../../core/child-display';
import { applyNameRules } from '../../core/form-rules';
import { HouseholdService } from '../../core/household.service';
import { ChildNameAndColor } from '../../core/models';
import { BabyNameAndColor } from '../../shared/baby-name-and-color/baby-name-and-color';
import { DisplayNameField } from '../display-name-field/display-name-field';
import { CreateHouseholdFormModel } from './create-household-form.model';

@Component({
  selector: 'app-create-household-form',
  imports: [
    BabyNameAndColor,
    DisplayNameField,
    FormRoot,
    IonButton,
    IonLabel,
    IonList,
    IonListHeader,
  ],
  templateUrl: './create-household-form.html',
  host: { class: 'block' },
})
export class CreateHouseholdForm {
  private readonly householdService: HouseholdService = inject(HouseholdService);
  /** "Your name", owned by the page so it's shared with the page's other form. */
  readonly displayName: InputSignal<FieldTree<string>> = input.required<FieldTree<string>>();
  readonly saved: OutputEmitterRef<void> = output<void>();

  protected readonly getSlotLetter: typeof getSlotLetter = getSlotLetter;

  private readonly model: WritableSignal<CreateHouseholdFormModel> =
    signal<CreateHouseholdFormModel>({
      babies: [this.getUnnamedBaby(1), this.getUnnamedBaby(2)],
    });

  protected readonly createHouseholdForm: FieldTree<CreateHouseholdFormModel> = form(
    this.model,
    (path: SchemaPathTree<CreateHouseholdFormModel>) => {
      applyEach(path.babies, (baby: SchemaPathTree<ChildNameAndColor, PathKind.Item>) =>
        applyNameRules(baby.name, 'Enter a name'),
      );
    },
    { submission: { action: () => this.saveHousehold() } },
  );

  protected readonly canAddBaby: Signal<boolean> = computed(
    () => this.model().babies.length < MAXIMUM_BABIES,
  );
  protected readonly canRemoveBaby: Signal<boolean> = computed(
    () => this.model().babies.length > 1,
  );

  protected addBaby(): void {
    this.model.update((current: CreateHouseholdFormModel) => ({
      ...current,
      babies: [...current.babies, this.getUnnamedBaby(current.babies.length + 1)],
    }));
  }

  protected removeBaby(index: number): void {
    this.model.update((current: CreateHouseholdFormModel) => ({
      ...current,
      babies: current.babies.filter(
        (_: ChildNameAndColor, babyIndex: number) => babyIndex !== index,
      ),
    }));
  }

  /** The name starts empty, with "Baby A" as its placeholder. */
  private getUnnamedBaby(slot: number): ChildNameAndColor {
    return { ...getNewBabyNameAndColor(slot), name: '' };
  }

  private async saveHousehold(): Promise<void> {
    const babies: ChildNameAndColor[] = this.model().babies;
    // On failure the welcome page shows householdService.error.
    if (await this.householdService.saveHousehold(this.displayName()().value(), babies)) {
      this.saved.emit();
    }
  }
}
