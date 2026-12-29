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
  max,
  PathKind,
  SchemaPathTree,
  validate,
  ValidationError,
} from '@angular/forms/signals';
import { IonItem } from '@ionic/angular/ion-item';
import { IonLabel } from '@ionic/angular/ion-label';
import { IonList } from '@ionic/angular/ion-list';
import { BreastfeedService, getMaxBreastfeedMinutes } from '../../core/breastfeed.service';
import { ChildColors, getChildColorsInHousehold, getSaveLabel } from '../../core/child-display';
import { ClockService } from '../../core/clock.service';
import { HouseholdService } from '../../core/household.service';
import { EditedBreastfeed, TimeSpan, UnsavedBreastfeed } from '../../core/models';
import { TimelineService } from '../../core/timeline.service';
import { ChildRow, RunningBreastfeedRow, TimelineEntryRow } from '../../database/database-rows';
import { ChildCardGrid } from '../../shared/child-card-grid/child-card-grid';
import { isOverlapping } from '../../core/time';
import { getChildAmount } from '../../shared/controls/child-amount-picker';
import { getChildTime } from '../../shared/controls/child-date-time-picker';
import { AmountPicker } from '../../shared/controls/amount-picker';
import { DateTimePicker } from '../../shared/controls/date-time-picker';
import { SaveBar } from '../../shared/save-bar/save-bar';
import { applyIncludedBabyRules } from '../../core/form-rules';
import { ADD_CONTENT, SheetContent } from '../add-sheet.model';
import { getEditedChildren, getEntryForChild, getEditedEntryIds } from '../edited-entries';
import { PastFeedChildCard } from './past-feed-child-card';
import {
  createEditedPastFeedModel,
  createNewPastFeedModel,
  PastFeedEntryModel,
  PastFeedFormModel,
} from './past-feed-form.model';
import { DeleteEntryButton } from '../delete-entry-button/delete-entry-button';
import { EditedEntryHistory } from '../edited-entry-history/edited-entry-history';

/**
 * Past feed: a breastfeed that already happened, for every baby side by side, with one shared
 * Started time each baby follows unless theirs is changed. Each needs a start and how long. Opened
 * on a timeline line, it shows that line's feeds to edit.
 */
@Component({
  selector: 'app-past-feed-form',
  imports: [
    DeleteEntryButton,
    EditedEntryHistory,
    AmountPicker,
    ChildCardGrid,
    DateTimePicker,
    FormField,
    FormRoot,
    IonItem,
    IonLabel,
    IonList,
    PastFeedChildCard,
    SaveBar,
  ],
  templateUrl: './past-feed-form.html',
})
export class PastFeedForm {
  private readonly householdService: HouseholdService = inject(HouseholdService);
  private readonly breastfeedService: BreastfeedService = inject(BreastfeedService);
  private readonly timelineService: TimelineService = inject(TimelineService);
  private readonly clock: ClockService = inject(ClockService);

  /** The tabs (new past feeds), or a timeline line's feeds to edit. */
  readonly content: InputSignal<SheetContent> = input<SheetContent>(ADD_CONTENT);
  /** Emitted after a successful save (the sheet closes). */
  readonly saved: OutputEmitterRef<void> = output<void>();

  protected readonly isEditing: Signal<boolean> = computed(() => this.content().view === 'edit');
  /** The feeds being edited (none when adding), as loaded now. */
  protected readonly editedBreastfeeds: Signal<TimelineEntryRow[]> = computed(() =>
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
   * the form opens, so a reload of the saved feeds doesn't undo what's been changed.
   */
  private readonly model: WritableSignal<PastFeedFormModel> = linkedSignal(() =>
    untracked(() => this.createModel()),
  );

  /** The Signal Form over `model`: validation, plus what Save does (runs only when valid). */
  protected readonly pastFeedForm: FieldTree<PastFeedFormModel> = form(
    this.model,
    (path: SchemaPathTree<PastFeedFormModel>) => {
      // The shared How long fits in the limit and ends by now.
      max(path.sharedMinutes, ({ valueOf }: FieldContext<number, PathKind.Child>) =>
        getMaxBreastfeedMinutes(
          getStartedAtOrNull(valueOf(path.sharedStartedAt)),
          this.clock.nowMs(),
        ),
      );
      // Each baby's feed: how long fits in the limit and ends by now, and getPastFeedError.
      applyEach(path.children, (entry: SchemaPathTree<PastFeedEntryModel, PathKind.Item>) => {
        max(entry.minutes, ({ valueOf }: FieldContext<number | null, PathKind.Child>) =>
          getMaxBreastfeedMinutes(
            getStartedAtOrNull(
              getChildTime(valueOf(entry.startedAt), valueOf(path.sharedStartedAt)),
            ),
            this.clock.nowMs(),
          ),
        );
        validate(entry, ({ value, valueOf }: FieldContext<PastFeedEntryModel, PathKind.Item>) =>
          this.getPastFeedError(
            value(),
            valueOf(path.sharedStartedAt),
            valueOf(path.sharedMinutes),
          ),
        );
      });
      // The whole form.
      applyIncludedBabyRules(path.children);
    },
    { submission: { action: () => this.save() } },
  );

  protected readonly saveBlockedMessage: Signal<string | null> = computed(
    () => this.pastFeedForm().errorSummary()[0]?.message ?? null,
  );

  protected getChildColors(child: ChildRow): ChildColors {
    return getChildColorsInHousehold(child, this.householdService.children());
  }

  /** Adding: every baby. Editing: the babies on the line. */
  private getChildren(): ChildRow[] {
    const children: ChildRow[] = this.householdService.children();
    if (this.isEditing()) return getEditedChildren(children, this.editedBreastfeeds());
    return children;
  }

  private createModel(): PastFeedFormModel {
    if (this.isEditing()) {
      return createEditedPastFeedModel(
        this.children(),
        this.editedBreastfeeds(),
        this.clock.nowMs(),
      );
    }
    return createNewPastFeedModel(this.children());
  }

  private getEditedBreastfeed(childId: string): TimelineEntryRow | null {
    return getEntryForChild(this.editedBreastfeeds(), childId);
  }

  /**
   * An included baby's feed has a start and how long, and can't overlap their feed going or their
   * last finished one (unless it's the one being edited).
   */
  private getPastFeedError(
    entry: PastFeedEntryModel,
    sharedStartedAt: string,
    sharedMinutes: number,
  ): ValidationError | null {
    const startedAt: string = getChildTime(entry.startedAt, sharedStartedAt);
    const minutes: number = getChildAmount(entry.minutes, sharedMinutes);
    const hasStart: boolean = startedAt !== '';
    const startMs: number = Date.parse(startedAt);
    const feedSpan: TimeSpan = { startMs, endMs: startMs + minutes * 60000 };
    const isOverlappingOtherFeed: boolean =
      hasStart &&
      this.getOtherFeedSpans(entry.childId).some((otherFeedSpan: TimeSpan) =>
        isOverlapping(feedSpan, otherFeedSpan),
      );

    if (entry.isIncluded && !hasStart) {
      return { kind: 'noStart', message: 'Pick when it started' };
    }
    if (entry.isIncluded && minutes === 0) {
      return { kind: 'noMinutes', message: 'Pick how long' };
    }
    if (entry.isIncluded && isOverlappingOtherFeed) {
      return { kind: 'overlapsFeed', message: 'Overlaps an existing feed' };
    }
    return null;
  }

  /** The baby's feed going and their last finished feed, unless it's the one being edited. */
  private getOtherFeedSpans(childId: string): TimeSpan[] {
    const runningBreastfeed: RunningBreastfeedRow | null =
      this.breastfeedService.getRunningBreastfeedForChild(childId);
    const lastFeed: TimelineEntryRow | null = this.timelineService.getLastFeedForChild(childId);
    const lastBreastfeedEndedAt: string | null = lastFeed?.breastfeeds?.ended_at ?? null;
    const isLastFeedEdited: boolean =
      lastFeed !== null && this.getEditedBreastfeed(childId)?.id === lastFeed.id;
    const otherFeedSpans: TimeSpan[] = [];
    if (runningBreastfeed) {
      otherFeedSpans.push({ startMs: Date.parse(runningBreastfeed.happened_at), endMs: Infinity });
    }
    if (lastFeed && lastBreastfeedEndedAt !== null && !isLastFeedEdited) {
      otherFeedSpans.push({
        startMs: Date.parse(lastFeed.happened_at),
        endMs: Date.parse(lastBreastfeedEndedAt),
      });
    }
    return otherFeedSpans;
  }

  private async save(): Promise<void> {
    const { sharedStartedAt, sharedMinutes, children }: PastFeedFormModel = this.model();
    if (this.isEditing()) {
      await this.saveEditedBreastfeeds(children);
      return;
    }
    const pastBreastfeeds: UnsavedBreastfeed[] = children
      .filter((entry: PastFeedEntryModel) => entry.isIncluded)
      .map((entry: PastFeedEntryModel): UnsavedBreastfeed => ({
        childId: entry.childId,
        unsavedStartedAt: new Date(getChildTime(entry.startedAt, sharedStartedAt)).toISOString(),
        unsavedMinutes: getChildAmount(entry.minutes, sharedMinutes),
      }));
    // On failure the sheet stays open and shows breastfeedService.error in a toast.
    if (await this.breastfeedService.savePastBreastfeeds(pastBreastfeeds)) this.saved.emit();
  }

  /** Editing: each card has its own start and how long (there are no shared rows). */
  private async saveEditedBreastfeeds(children: PastFeedEntryModel[]): Promise<void> {
    const editedBreastfeeds: EditedBreastfeed[] = [];
    for (const entry of children) {
      const editedBreastfeed: TimelineEntryRow | null = this.getEditedBreastfeed(entry.childId);
      if (editedBreastfeed?.breastfeeds && entry.startedAt !== null && entry.minutes !== null) {
        editedBreastfeeds.push({
          timelineEntryId: editedBreastfeed.id,
          startedAt: entry.startedAt,
          minutes: entry.minutes,
          pausedSeconds: editedBreastfeed.breastfeeds.paused_seconds,
        });
      }
    }
    if (await this.breastfeedService.setFinishedBreastfeeds(editedBreastfeeds)) this.saved.emit();
  }
}

/** A picked start, or null while none is picked. */
function getStartedAtOrNull(startedAt: string): string | null {
  if (startedAt === '') return null;
  return startedAt;
}
