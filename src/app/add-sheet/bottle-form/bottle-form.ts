import {
  Component,
  computed,
  inject,
  output,
  OutputEmitterRef,
  Signal,
  signal,
  WritableSignal,
} from '@angular/core';
import {
  applyEach,
  FieldContext,
  FieldTree,
  form,
  FormField,
  FormRoot,
  max,
  PathKind,
  SchemaPathTree,
  validate,
} from '@angular/forms/signals';
import { TimelineService } from '../../core/timeline.service';
import { HouseholdService } from '../../core/household.service';
import { getChildColors } from '../../core/child-display';
import { toDateTimeValue } from '../../core/time';
import { BottleToSave } from '../../core/models';
import { BottleFeedRow, ChildRow } from '../../database/database-rows';
import { ChildCardGrid } from '../../shared/child-card-grid/child-card-grid';
import { DateTimePicker } from '../../shared/controls/date-time-picker';
import { getFollowedTime } from '../../shared/controls/following-date-time-picker';
import { BottleChildCard } from './bottle-child-card';
import { SaveBar } from '../../shared/save-bar/save-bar';
import { BottleEntryModel, BottleFormModel } from './bottle-form.model';
import { IonItem } from '@ionic/angular/ion-item';
import { IonLabel } from '@ionic/angular/ion-label';
import { IonList } from '@ionic/angular/ion-list';

/** The most a single bottle can be, in ounces (the amount list goes up to this, in half ounces). */
const MAX_BOTTLE_OZ: number = 10;

/**
 * Bottle: every child side by side, one shared time that each child follows unless theirs is changed. Each child starts off, and is turned on with
 * their switch or by changing their milk or amount (an only child starts on, with no switch). Each
 * included child is saved as their own entry.
 */
@Component({
  selector: 'app-bottle-form',
  imports: [
    BottleChildCard,
    ChildCardGrid,
    DateTimePicker,
    FormField,
    FormRoot,
    SaveBar,
    IonItem,
    IonLabel,
    IonList,
  ],
  templateUrl: './bottle-form.html',
})
export class BottleForm {
  private readonly householdService: HouseholdService = inject(HouseholdService);
  private readonly timelineService: TimelineService = inject(TimelineService);
  /** Emitted after a successful save (the sheet closes). */
  readonly saved: OutputEmitterRef<void> = output<void>();

  protected readonly getChildColors: typeof getChildColors = getChildColors;
  // Built once when the form opens (the Add button is disabled until data has loaded).
  protected readonly children: ChildRow[] = this.householdService.children();
  protected readonly hasSeveralBabies: boolean = this.children.length > 1;

  /** The form's data. Signal Forms reads and writes this signal as the user edits. */
  private readonly model: WritableSignal<BottleFormModel> = signal<BottleFormModel>({
    happenedAt: toDateTimeValue(new Date()),
    children: this.children.map((child: ChildRow) => this.createEntryForChild(child)),
  });

  /** The Signal Form over `model`: validation, plus what Save does (runs only when valid). */
  protected readonly bottleForm: FieldTree<BottleFormModel> = form(
    this.model,
    (path: SchemaPathTree<BottleFormModel>) => {
      applyEach(path.children, (entry: SchemaPathTree<BottleEntryModel, PathKind.Item>) => {
        max(entry.oz, MAX_BOTTLE_OZ);
      });
      validate(path.children, ({ value }: FieldContext<BottleEntryModel[], PathKind.Child>) => {
        if (!value().some((entry: BottleEntryModel) => entry.isIncluded)) {
          return { kind: 'noChildIncluded', message: 'Include at least one baby' };
        }
        return null;
      });
    },
    { submission: { action: () => this.save() } },
  );

  protected readonly saveBlockedMessage: Signal<string | null> = computed(
    () => this.bottleForm().errorSummary()[0]?.message ?? null,
  );

  /** Pre-fill: their last bottle's milk and amount (or breast milk, 3 oz). */
  private createEntryForChild(child: ChildRow): BottleEntryModel {
    const lastBottle: BottleFeedRow | null = this.timelineService.getLastBottleForChild(child.id);
    return {
      childId: child.id,
      isIncluded: !this.hasSeveralBabies,
      milk: lastBottle?.milk ?? 'breast_milk',
      oz: lastBottle?.oz ?? 3,
      happenedAt: null,
    };
  }

  private async save(): Promise<void> {
    const { happenedAt, children }: BottleFormModel = this.model();
    const bottles: BottleToSave[] = children
      .filter((entry: BottleEntryModel) => entry.isIncluded)
      .map((entry: BottleEntryModel): BottleToSave => ({
        child_id: entry.childId,
        milk: entry.milk,
        oz: entry.oz,
        happened_at: new Date(getFollowedTime(entry.happenedAt, happenedAt)).toISOString(),
      }));
    // On failure the sheet stays open and shows timelineService.error in a toast.
    if (await this.timelineService.saveBottles(bottles)) this.saved.emit();
  }
}
