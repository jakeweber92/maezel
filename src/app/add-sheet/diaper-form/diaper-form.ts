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
  FieldContext,
  FieldTree,
  form,
  FormField,
  FormRoot,
  PathKind,
  SchemaPathTree,
  validate,
} from '@angular/forms/signals';
import { TimelineService } from '../../core/timeline.service';
import { HouseholdService } from '../../core/household.service';
import { ChildColors, getChildColorsInHousehold, getSaveLabel } from '../../core/child-display';
import { toDateTimeValue } from '../../core/time';
import { DiaperChangeToSave, EditedDiaperChange } from '../../core/models';
import { ChildRow, TimelineEntryRow } from '../../database/database-rows';
import { applyIncludedBabyRules } from '../../core/form-rules';
import { ADD_CONTENT, SheetContent } from '../add-sheet.model';
import { getEditedChildren, getEntryForChild, getEditedEntryIds } from '../edited-entries';
import { ChildCardGrid } from '../../shared/child-card-grid/child-card-grid';
import { DateTimePicker } from '../../shared/controls/date-time-picker';
import { getChildTime } from '../../shared/controls/child-date-time-picker';
import { DiaperChildCard } from './diaper-child-card';
import { SaveBar } from '../../shared/save-bar/save-bar';
import { DiaperChangeEntryModel, DiaperFormModel } from './diaper-form.model';
import { IonItem } from '@ionic/angular/ion-item';
import { IonLabel } from '@ionic/angular/ion-label';
import { IonList } from '@ionic/angular/ion-list';
import { DeleteEntryButton } from '../delete-entry-button/delete-entry-button';
import { EditedEntryHistory } from '../edited-entry-history/edited-entry-history';

/**
 * Diaper: every child side by side, one shared time that each child follows unless theirs is
 * changed. Each child starts off, and is turned on with their switch or by changing their time or
 * picking what was in it (an only child starts on, with no switch). Each included child is saved as
 * their own entry. Opened on a timeline line, it shows that line's babies' changes to edit.
 */
@Component({
  selector: 'app-diaper-form',
  imports: [
    DeleteEntryButton,
    EditedEntryHistory,
    ChildCardGrid,
    DateTimePicker,
    DiaperChildCard,
    FormField,
    FormRoot,
    SaveBar,
    IonItem,
    IonLabel,
    IonList,
  ],
  templateUrl: './diaper-form.html',
})
export class DiaperForm {
  private readonly householdService: HouseholdService = inject(HouseholdService);
  private readonly timelineService: TimelineService = inject(TimelineService);
  /** The tabs (a new change), or a timeline line's changes to edit. */
  readonly content: InputSignal<SheetContent> = input<SheetContent>(ADD_CONTENT);
  /** Emitted after a successful save (the sheet closes). */
  readonly saved: OutputEmitterRef<void> = output<void>();

  protected readonly isEditing: Signal<boolean> = computed(() => this.content().view === 'edit');
  /** The changes being edited (none when adding), as loaded now. */
  protected readonly editedDiaperChanges: Signal<TimelineEntryRow[]> = computed(() =>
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
   * the form opens, so a reload of the saved changes doesn't undo what's been changed.
   */
  private readonly model: WritableSignal<DiaperFormModel> = linkedSignal(() =>
    untracked(() => this.createModel()),
  );

  /** The Signal Form over `model`: validation, plus what Save does (runs only when valid). */
  protected readonly diaperForm: FieldTree<DiaperFormModel> = form(
    this.model,
    (path: SchemaPathTree<DiaperFormModel>) => {
      // Each baby's change.
      applyEach(path.children, (entry: SchemaPathTree<DiaperChangeEntryModel, PathKind.Item>) => {
        validate(entry, ({ value }: FieldContext<DiaperChangeEntryModel, PathKind.Item>) => {
          if (value().isIncluded && value().contents === null) {
            return { kind: 'noContents', message: 'Pick Wet, Dirty or Both' };
          }
          return null;
        });
      });
      // The whole form.
      applyIncludedBabyRules(path.children);
    },
    { submission: { action: () => this.save() } },
  );

  protected readonly saveBlockedMessage: Signal<string | null> = computed(
    () => this.diaperForm().errorSummary()[0]?.message ?? null,
  );

  protected getChildColors(child: ChildRow): ChildColors {
    return getChildColorsInHousehold(child, this.householdService.children());
  }

  /** Adding: every baby. Editing: the babies on the line. */
  private getChildren(): ChildRow[] {
    const children: ChildRow[] = this.householdService.children();
    if (this.isEditing()) {
      return getEditedChildren(children, this.editedDiaperChanges());
    }
    return children;
  }

  private createModel(): DiaperFormModel {
    const editedDiaperChanges: TimelineEntryRow[] = this.editedDiaperChanges();
    if (this.isEditing()) {
      const happenedAt: string = toDateTimeValue(new Date(editedDiaperChanges[0].happened_at));
      return {
        happenedAt,
        children: this.children().map((child: ChildRow) => this.createEditedEntryForChild(child)),
      };
    }
    return {
      happenedAt: toDateTimeValue(new Date()),
      children: this.children().map((child: ChildRow): DiaperChangeEntryModel => ({
        childId: child.id,
        isIncluded: this.children().length === 1,
        contents: null,
        happenedAt: null,
      })),
    };
  }

  /** Their change as it was saved. */
  private createEditedEntryForChild(child: ChildRow): DiaperChangeEntryModel {
    const editedDiaperChange: TimelineEntryRow | null = getEntryForChild(
      this.editedDiaperChanges(),
      child.id,
    );
    return {
      childId: child.id,
      isIncluded: true,
      contents: editedDiaperChange?.diaper_changes?.contents ?? null,
      // A timeline line's entries are in the same minute, so each follows the shared time.
      happenedAt: null,
    };
  }

  private async save(): Promise<void> {
    if (this.isEditing()) {
      await this.saveEditedDiaperChanges();
      return;
    }
    const { happenedAt, children }: DiaperFormModel = this.model();
    const diaperChanges: DiaperChangeToSave[] = [];
    for (const entry of children) {
      if (entry.isIncluded && entry.contents) {
        diaperChanges.push({
          child_id: entry.childId,
          contents: entry.contents,
          happened_at: new Date(getChildTime(entry.happenedAt, happenedAt)).toISOString(),
        });
      }
    }
    // On failure the sheet stays open and shows timelineService.error in a toast.
    if (await this.timelineService.saveDiaperChanges(diaperChanges)) this.saved.emit();
  }

  private async saveEditedDiaperChanges(): Promise<void> {
    const { happenedAt, children }: DiaperFormModel = this.model();
    const diaperChanges: EditedDiaperChange[] = [];
    for (const entry of children) {
      const editedDiaperChange: TimelineEntryRow | null = getEntryForChild(
        this.editedDiaperChanges(),
        entry.childId,
      );
      if (editedDiaperChange && entry.contents) {
        diaperChanges.push({
          timelineEntryId: editedDiaperChange.id,
          happenedAt: getChildTime(entry.happenedAt, happenedAt),
          contents: entry.contents,
        });
      }
    }
    if (await this.timelineService.setDiaperChanges(diaperChanges)) this.saved.emit();
  }
}
