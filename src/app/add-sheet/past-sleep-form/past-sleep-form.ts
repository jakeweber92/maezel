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
  ValidationError,
} from '@angular/forms/signals';
import { IonItem } from '@ionic/angular/ion-item';
import { IonLabel } from '@ionic/angular/ion-label';
import { IonList } from '@ionic/angular/ion-list';
import { ChildColors, getChildColorsInHousehold, getSaveLabel } from '../../core/child-display';
import { HouseholdService } from '../../core/household.service';
import { EditedSleep, TimeSpan } from '../../core/models';
import { SleepService } from '../../core/sleep.service';
import { TimelineService } from '../../core/timeline.service';
import { isOverlapping, toMinute } from '../../core/time';
import { ChildRow, SleepEntryRow, TimelineEntryRow } from '../../database/database-rows';
import { ChildCardGrid } from '../../shared/child-card-grid/child-card-grid';
import { getChildTime } from '../../shared/controls/child-date-time-picker';
import { DateTimePicker } from '../../shared/controls/date-time-picker';
import { SaveBar } from '../../shared/save-bar/save-bar';
import { applyIncludedBabyRules } from '../../core/form-rules';
import { ADD_CONTENT, SheetContent } from '../add-sheet.model';
import { getEditedChildren, getEntryForChild, getEditedEntryIds } from '../edited-entries';
import { PastSleepChildCard } from './past-sleep-child-card';
import {
  createEditedPastSleepModel,
  createNewPastSleepModel,
  PastSleepEntryModel,
  PastSleepFormModel,
} from './past-sleep-form.model';
import { DeleteEntryButton } from '../delete-entry-button/delete-entry-button';
import { EditedEntryHistory } from '../edited-entry-history/edited-entry-history';

/**
 * Past sleep: a sleep that already happened, for every baby side by side, with shared Fell asleep
 * and Woke up times each baby follows unless theirs is changed. Each needs both times. Opened on a
 * timeline line, it shows that line's sleeps to edit.
 */
@Component({
  selector: 'app-past-sleep-form',
  imports: [
    DeleteEntryButton,
    EditedEntryHistory,
    ChildCardGrid,
    DateTimePicker,
    FormField,
    FormRoot,
    IonItem,
    IonLabel,
    IonList,
    PastSleepChildCard,
    SaveBar,
  ],
  templateUrl: './past-sleep-form.html',
})
export class PastSleepForm {
  private readonly householdService: HouseholdService = inject(HouseholdService);
  private readonly sleepService: SleepService = inject(SleepService);
  private readonly timelineService: TimelineService = inject(TimelineService);

  /** The tabs (new past sleeps), or a timeline line's sleeps to edit. */
  readonly content: InputSignal<SheetContent> = input<SheetContent>(ADD_CONTENT);
  /** Emitted after a successful save (the sheet closes). */
  readonly saved: OutputEmitterRef<void> = output<void>();

  protected readonly isEditing: Signal<boolean> = computed(() => this.content().view === 'edit');
  /** The sleeps being edited (none when adding), as loaded now. */
  protected readonly editedSleeps: Signal<TimelineEntryRow[]> = computed(() =>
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
   * the form opens, so a reload of the saved sleeps doesn't undo what's been changed.
   */
  private readonly model: WritableSignal<PastSleepFormModel> = linkedSignal(() =>
    untracked(() => this.createModel()),
  );

  /** The Signal Form over `model`: validation, plus what Save does (runs only when valid). */
  protected readonly pastSleepForm: FieldTree<PastSleepFormModel> = form(
    this.model,
    (path: SchemaPathTree<PastSleepFormModel>) => {
      // Each baby's sleep: getPastSleepError.
      applyEach(path.children, (entry: SchemaPathTree<PastSleepEntryModel, PathKind.Item>) => {
        validate(entry, ({ value, valueOf }: FieldContext<PastSleepEntryModel, PathKind.Item>) =>
          this.getPastSleepError(
            value(),
            valueOf(path.sharedFellAsleepAt),
            valueOf(path.sharedWokeUpAt),
          ),
        );
      });
      // The whole form.
      applyIncludedBabyRules(path.children);
    },
    { submission: { action: () => this.save() } },
  );

  protected readonly saveBlockedMessage: Signal<string | null> = computed(
    () => this.pastSleepForm().errorSummary()[0]?.message ?? null,
  );

  protected getChildColors(child: ChildRow): ChildColors {
    return getChildColorsInHousehold(child, this.householdService.children());
  }

  /** Adding: every baby. Editing: the babies on the line. */
  private getChildren(): ChildRow[] {
    const children: ChildRow[] = this.householdService.children();
    if (this.isEditing()) return getEditedChildren(children, this.editedSleeps());
    return children;
  }

  private createModel(): PastSleepFormModel {
    if (this.isEditing()) return createEditedPastSleepModel(this.children(), this.editedSleeps());
    return createNewPastSleepModel(this.children());
  }

  private getEditedSleep(childId: string): TimelineEntryRow | null {
    return getEntryForChild(this.editedSleeps(), childId);
  }

  /**
   * An included baby's sleep has both times, ends in a later minute than it started (so it never
   * shows as 0m), and can't overlap their sleep going or their last finished one (unless it's the
   * one being edited).
   */
  private getPastSleepError(
    entry: PastSleepEntryModel,
    sharedFellAsleepAt: string,
    sharedWokeUpAt: string,
  ): ValidationError | null {
    const fellAsleepAt: string = getChildTime(entry.fellAsleepAt, sharedFellAsleepAt);
    const wokeUpAt: string = getChildTime(entry.wokeUpAt, sharedWokeUpAt);
    const hasFellAsleep: boolean = fellAsleepAt !== '';
    const hasWokeUp: boolean = wokeUpAt !== '';
    const startMs: number = Date.parse(fellAsleepAt);
    const endMs: number = Date.parse(wokeUpAt);
    const isWokeUpTooSoon: boolean =
      hasFellAsleep && hasWokeUp && toMinute(endMs) <= toMinute(startMs);
    const sleepSpan: TimeSpan = { startMs, endMs };
    const isOverlappingOtherSleep: boolean =
      hasFellAsleep &&
      hasWokeUp &&
      this.getOtherSleepSpans(entry.childId).some((otherSleepSpan: TimeSpan) =>
        isOverlapping(sleepSpan, otherSleepSpan),
      );

    if (entry.isIncluded && !hasFellAsleep) {
      return { kind: 'noFellAsleep', message: 'Pick when they fell asleep' };
    }
    if (entry.isIncluded && !hasWokeUp) {
      return { kind: 'noWokeUp', message: 'Pick when they woke up' };
    }
    if (entry.isIncluded && isWokeUpTooSoon) {
      return { kind: 'wokeUpBeforeFellAsleep', message: 'Woke up must be after Fell asleep' };
    }
    if (entry.isIncluded && isOverlappingOtherSleep) {
      return { kind: 'overlapsSleep', message: 'Overlaps an existing sleep' };
    }
    return null;
  }

  /** The baby's sleep going and their last finished sleep, unless it's the one being edited. */
  private getOtherSleepSpans(childId: string): TimeSpan[] {
    const runningSleep: SleepEntryRow | null = this.sleepService.getRunningSleepForChild(childId);
    const lastFinishedSleep: SleepEntryRow | null =
      this.sleepService.getLastFinishedSleepForChild(childId);
    const lastSleepEndedAt: string | null = lastFinishedSleep?.sleeps.ended_at ?? null;
    const isLastSleepEdited: boolean =
      lastFinishedSleep !== null && this.getEditedSleep(childId)?.id === lastFinishedSleep.id;
    const otherSleepSpans: TimeSpan[] = [];
    if (runningSleep) {
      otherSleepSpans.push({ startMs: Date.parse(runningSleep.happened_at), endMs: Infinity });
    }
    if (lastFinishedSleep && lastSleepEndedAt !== null && !isLastSleepEdited) {
      otherSleepSpans.push({
        startMs: Date.parse(lastFinishedSleep.happened_at),
        endMs: Date.parse(lastSleepEndedAt),
      });
    }
    return otherSleepSpans;
  }

  private async save(): Promise<void> {
    if (this.isEditing()) {
      await this.saveEditedSleeps();
      return;
    }
    const { sharedFellAsleepAt, sharedWokeUpAt, children }: PastSleepFormModel = this.model();
    for (const entry of children) {
      if (entry.isIncluded) {
        const isSaved: boolean = await this.sleepService.saveSleeps(
          [entry.childId],
          new Date(getChildTime(entry.fellAsleepAt, sharedFellAsleepAt)).toISOString(),
          new Date(getChildTime(entry.wokeUpAt, sharedWokeUpAt)).toISOString(),
        );
        // On failure the sheet stays open and shows sleepService.error in a toast.
        if (!isSaved) return;
      }
    }
    this.saved.emit();
  }

  private async saveEditedSleeps(): Promise<void> {
    const { sharedFellAsleepAt, sharedWokeUpAt, children }: PastSleepFormModel = this.model();
    const sleeps: EditedSleep[] = [];
    for (const entry of children) {
      const editedSleep: TimelineEntryRow | null = this.getEditedSleep(entry.childId);
      if (editedSleep) {
        sleeps.push({
          timelineEntryId: editedSleep.id,
          fellAsleepAt: getChildTime(entry.fellAsleepAt, sharedFellAsleepAt),
          wokeUpAt: getChildTime(entry.wokeUpAt, sharedWokeUpAt),
        });
      }
    }
    if (await this.sleepService.setSleeps(sleeps)) this.saved.emit();
  }
}
