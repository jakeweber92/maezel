import {
  Component,
  computed,
  inject,
  input,
  InputSignal,
  linkedSignal,
  output,
  OutputEmitterRef,
  Signal,
  untracked,
  WritableSignal,
} from '@angular/core';
import {
  applyEach,
  FieldTree,
  form,
  FormField,
  FormRoot,
  max,
  PathKind,
  SchemaPathTree,
} from '@angular/forms/signals';
import { TimelineService } from '../../core/timeline.service';
import { HouseholdService } from '../../core/household.service';
import { ChildColors, getChildColorsInHousehold, getSaveLabel } from '../../core/child-display';
import { toDateTimeValue } from '../../core/time';
import { BottleToSave, EditedBottle } from '../../core/models';
import { BottleFeedRow, ChildRow, TimelineEntryRow } from '../../database/database-rows';
import { applyIncludedBabyRules } from '../../core/form-rules';
import { ADD_CONTENT, SheetContent } from '../add-sheet.model';
import { getEditedChildren, getEntryForChild, getEditedEntryIds } from '../edited-entries';
import { ChildCardGrid } from '../../shared/child-card-grid/child-card-grid';
import { DateTimePicker } from '../../shared/controls/date-time-picker';
import { getChildTime } from '../../shared/controls/child-date-time-picker';
import { BottleChildCard } from './bottle-child-card';
import { SaveBar } from '../../shared/save-bar/save-bar';
import { BottleEntryModel, BottleFormModel } from './bottle-form.model';
import { IonItem } from '@ionic/angular/ion-item';
import { IonLabel } from '@ionic/angular/ion-label';
import { IonList } from '@ionic/angular/ion-list';
import { DeleteEntryButton } from '../delete-entry-button/delete-entry-button';
import { EditedEntryHistory } from '../edited-entry-history/edited-entry-history';

/** The most a single bottle can be, in ounces (the amount list goes up to this, in half ounces). */
const MAX_BOTTLE_OZ: number = 10;

/**
 * Bottle: every child side by side, one shared time that each child follows unless theirs is
 * changed. Each child starts off, and is turned on with their switch or by changing their time, milk
 * or amount (an only child starts on, with no switch). Each included child is saved as their own
 * entry. Opened on a timeline line, it shows that line's babies' bottles to change.
 */
@Component({
  selector: 'app-bottle-form',
  imports: [
    DeleteEntryButton,
    EditedEntryHistory,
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
  /** The tabs (a new bottle), or a timeline line's bottles to edit. */
  readonly content: InputSignal<SheetContent> = input<SheetContent>(ADD_CONTENT);
  /** Emitted after a successful save (the sheet closes). */
  readonly saved: OutputEmitterRef<void> = output<void>();

  protected readonly isEditing: Signal<boolean> = computed(() => this.content().view === 'edit');
  /** The bottles being edited (none when adding), as loaded now. */
  protected readonly editedBottles: Signal<TimelineEntryRow[]> = computed(() =>
    this.timelineService.getFinishedEntries(getEditedEntryIds(this.content())),
  );
  // Taken once when the form opens (the Add button is disabled until data has loaded).
  protected readonly children: Signal<ChildRow[]> = computed(() =>
    untracked(() => this.getChildren()),
  );
  /** Adding with several babies: each has a switch to include them. */
  protected readonly hasIncludeSwitch: Signal<boolean> = computed(() => {
    const hasSeveralBabies: boolean = this.children().length > 1;
    return !this.isEditing() && hasSeveralBabies;
  });
  protected readonly saveLabel: Signal<string> = computed(() =>
    getSaveLabel(this.hasIncludeSwitch()),
  );

  /**
   * The form's data. Signal Forms reads and writes this signal as the user edits. Made once, when
   * the form opens, so a reload of the saved bottles doesn't undo what's been changed.
   */
  private readonly model: WritableSignal<BottleFormModel> = linkedSignal(() =>
    untracked(() => this.createModel()),
  );

  /** The Signal Form over `model`: validation, plus what Save does (runs only when valid). */
  protected readonly bottleForm: FieldTree<BottleFormModel> = form(
    this.model,
    (path: SchemaPathTree<BottleFormModel>) => {
      // Each baby's bottle.
      applyEach(path.children, (entry: SchemaPathTree<BottleEntryModel, PathKind.Item>) => {
        max(entry.oz, MAX_BOTTLE_OZ);
      });
      // The whole form.
      applyIncludedBabyRules(path.children);
    },
    { submission: { action: () => this.save() } },
  );

  protected readonly saveBlockedMessage: Signal<string | null> = computed(
    () => this.bottleForm().errorSummary()[0]?.message ?? null,
  );

  protected getChildColors(child: ChildRow): ChildColors {
    return getChildColorsInHousehold(child, this.householdService.children());
  }

  /** Adding: every baby. Editing: the babies on the line. */
  private getChildren(): ChildRow[] {
    const children: ChildRow[] = this.householdService.children();
    if (this.isEditing()) return getEditedChildren(children, this.editedBottles());
    return children;
  }

  private createModel(): BottleFormModel {
    const editedBottles: TimelineEntryRow[] = this.editedBottles();
    if (this.isEditing()) {
      const happenedAt: string = toDateTimeValue(new Date(editedBottles[0].happened_at));
      return {
        happenedAt,
        children: this.children().map((child: ChildRow) => this.createEditedEntryForChild(child)),
      };
    }
    return {
      happenedAt: toDateTimeValue(new Date()),
      children: this.children().map((child: ChildRow) => this.createEntryForChild(child)),
    };
  }

  /** Pre-fill: their last bottle's milk and amount (or breast milk, 3 oz). */
  private createEntryForChild(child: ChildRow): BottleEntryModel {
    const lastBottle: BottleFeedRow | null = this.timelineService.getLastBottleForChild(child.id);
    return {
      childId: child.id,
      isIncluded: this.children().length === 1,
      milk: lastBottle?.milk ?? 'breast_milk',
      oz: lastBottle?.oz ?? 3,
      happenedAt: null,
    };
  }

  /** Their bottle as it was saved. */
  private createEditedEntryForChild(child: ChildRow): BottleEntryModel {
    const editedBottle: TimelineEntryRow | null = getEntryForChild(this.editedBottles(), child.id);
    return {
      childId: child.id,
      isIncluded: true,
      milk: editedBottle?.bottle_feeds?.milk ?? 'breast_milk',
      oz: editedBottle?.bottle_feeds?.oz ?? 3,
      // A timeline line's entries are in the same minute, so each follows the shared time.
      happenedAt: null,
    };
  }

  private async save(): Promise<void> {
    if (this.isEditing()) {
      await this.saveEditedBottles();
      return;
    }
    const { happenedAt, children }: BottleFormModel = this.model();
    const bottles: BottleToSave[] = children
      .filter((entry: BottleEntryModel) => entry.isIncluded)
      .map((entry: BottleEntryModel): BottleToSave => ({
        child_id: entry.childId,
        milk: entry.milk,
        oz: entry.oz,
        happened_at: new Date(getChildTime(entry.happenedAt, happenedAt)).toISOString(),
      }));
    // On failure the sheet stays open and shows timelineService.error in a toast.
    if (await this.timelineService.saveBottles(bottles)) this.saved.emit();
  }

  private async saveEditedBottles(): Promise<void> {
    const { happenedAt, children }: BottleFormModel = this.model();
    const bottles: EditedBottle[] = [];
    for (const entry of children) {
      const editedBottle: TimelineEntryRow | null = getEntryForChild(
        this.editedBottles(),
        entry.childId,
      );
      if (editedBottle) {
        bottles.push({
          timelineEntryId: editedBottle.id,
          happenedAt: getChildTime(entry.happenedAt, happenedAt),
          milk: entry.milk,
          oz: entry.oz,
        });
      }
    }
    if (await this.timelineService.setBottles(bottles)) this.saved.emit();
  }
}
