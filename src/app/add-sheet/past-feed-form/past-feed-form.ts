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
import {
  BreastfeedService,
  getBreastfeedMinutes,
  getMaxBreastfeedMinutes,
} from '../../core/breastfeed.service';
import { ChildColors, getChildColorsInHousehold } from '../../core/child-display';
import { ClockService } from '../../core/clock.service';
import { HouseholdService } from '../../core/household.service';
import { EditedBreastfeed, UnsavedBreastfeed } from '../../core/models';
import { TimelineService } from '../../core/timeline.service';
import { toDateTimeValue } from '../../core/time';
import { ChildRow, RunningBreastfeedRow, TimelineEntryRow } from '../../database/database-rows';
import { ChildCardGrid } from '../../shared/child-card-grid/child-card-grid';
import { getChildTime } from '../../shared/controls/child-date-time-picker';
import { DateTimePicker } from '../../shared/controls/date-time-picker';
import { SaveBar } from '../../shared/save-bar/save-bar';
import { ADD_CONTENT, SheetContent } from '../add-sheet.model';
import { getEditedChildren, getEntryForChild } from '../edited-entries';
import { PastFeedChildCard } from './past-feed-child-card';
import { FeedTimes, PastFeedEntryModel, PastFeedFormModel } from './past-feed-form.model';

/** Whether two feeds share any time. */
function isOverlappingFeed(feedTimes: FeedTimes, otherFeedTimes: FeedTimes): boolean {
  return feedTimes.startMs < otherFeedTimes.endMs && otherFeedTimes.startMs < feedTimes.endMs;
}

/**
 * Past feed: a breastfeed that already happened, for every baby side by side, with one shared
 * Started time each baby follows unless theirs is changed. Each needs a start and how long. Opened
 * on a timeline line, it shows that line's feeds to edit.
 */
@Component({
  selector: 'app-past-feed-form',
  imports: [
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

  private readonly isEditing: Signal<boolean> = computed(() => this.content().view === 'edit');
  /** The feeds being edited (none when adding), as loaded now. */
  private readonly editedBreastfeeds: Signal<TimelineEntryRow[]> = computed(() => {
    const content: SheetContent = this.content();
    if (content.view !== 'edit') return [];
    return this.timelineService.getFinishedEntries(content.entryIds);
  });
  // Taken once when the form opens (the Add button is disabled until data has loaded).
  protected readonly children: Signal<ChildRow[]> = computed(() =>
    untracked(() => this.getChildren()),
  );
  /** Adding with several babies: each has a switch to include them. */
  protected readonly hasIncludeSwitch: Signal<boolean> = computed(() => {
    const hasSeveralBabies: boolean = this.children().length > 1;
    return !this.isEditing() && hasSeveralBabies;
  });

  /**
   * The form's data. Signal Forms reads and writes this signal as the user edits. Made once, when
   * the form opens, so a reload of the saved feeds doesn't undo what's been changed.
   */
  private readonly model: WritableSignal<PastFeedFormModel> = linkedSignal(() =>
    untracked(() => this.createModel()),
  );

  /** The Signal Form over `model`: each baby's rules and the form's, plus what Save does. */
  protected readonly pastFeedForm: FieldTree<PastFeedFormModel> = form(
    this.model,
    (path: SchemaPathTree<PastFeedFormModel>) => {
      applyEach(path.children, (entry: SchemaPathTree<PastFeedEntryModel, PathKind.Item>) =>
        this.applyEachBabyRules(entry, path),
      );
      this.applyFormRules(path);
    },
    { submission: { action: () => this.save() } },
  );

  protected readonly saveBlockedMessage: Signal<string | null> = computed(
    () => this.pastFeedForm().errorSummary()[0]?.message ?? null,
  );

  /**
   * Each baby's feed: how long fits in the limit and ends by now, and it has a start and how long
   * that don't overlap another feed (getPastFeedError).
   */
  private applyEachBabyRules(
    entry: SchemaPathTree<PastFeedEntryModel, PathKind.Item>,
    path: SchemaPathTree<PastFeedFormModel>,
  ): void {
    max(entry.minutes, ({ valueOf }: FieldContext<number, PathKind.Child>) =>
      getMaxBreastfeedMinutes(
        getStartedAtOrNull(getChildTime(valueOf(entry.startedAt), valueOf(path.sharedStartedAt))),
        this.clock.nowMs(),
      ),
    );
    validate(entry, ({ value, valueOf }: FieldContext<PastFeedEntryModel, PathKind.Item>) =>
      this.getPastFeedError(value(), valueOf(path.sharedStartedAt)),
    );
  }

  /** The whole form: at least one baby is included. */
  private applyFormRules(path: SchemaPathTree<PastFeedFormModel>): void {
    validate(path.children, ({ value }: FieldContext<PastFeedEntryModel[], PathKind.Child>) => {
      const isAnyBabyIncluded: boolean = value().some(
        (entry: PastFeedEntryModel) => entry.isIncluded,
      );
      if (!isAnyBabyIncluded) {
        return { kind: 'noChildIncluded', message: 'Include at least one baby' };
      }
      return null;
    });
  }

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
    const editedBreastfeeds: TimelineEntryRow[] = this.editedBreastfeeds();
    if (this.isEditing()) {
      return {
        sharedStartedAt: toDateTimeValue(new Date(editedBreastfeeds[0].happened_at)),
        children: this.children().map((child: ChildRow) => this.createEditedEntryForChild(child)),
      };
    }
    return {
      sharedStartedAt: '',
      children: this.children().map((child: ChildRow): PastFeedEntryModel => ({
        childId: child.id,
        isIncluded: this.children().length === 1,
        startedAt: null,
        minutes: 0,
      })),
    };
  }

  /** Their feed as it was saved. A timeline line's feeds start in the same minute, so each follows the shared start. */
  private createEditedEntryForChild(child: ChildRow): PastFeedEntryModel {
    const editedBreastfeed: TimelineEntryRow | null = this.getEditedBreastfeed(child.id);
    let minutes: number = 0;
    if (editedBreastfeed?.breastfeeds) {
      minutes = getBreastfeedMinutes(
        editedBreastfeed.happened_at,
        editedBreastfeed.breastfeeds,
        this.clock.nowMs(),
      );
    }
    return { childId: child.id, isIncluded: true, startedAt: null, minutes };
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
  ): ValidationError | null {
    const startedAt: string = getChildTime(entry.startedAt, sharedStartedAt);
    const hasStart: boolean = startedAt !== '';
    const startMs: number = Date.parse(startedAt);
    const feedTimes: FeedTimes = { startMs, endMs: startMs + entry.minutes * 60000 };
    const isOverlapping: boolean =
      hasStart &&
      this.getOtherFeedTimes(entry.childId).some((otherFeedTimes: FeedTimes) =>
        isOverlappingFeed(feedTimes, otherFeedTimes),
      );

    if (entry.isIncluded && !hasStart) {
      return { kind: 'noStart', message: 'Pick when it started' };
    }
    if (entry.isIncluded && entry.minutes === 0) {
      return { kind: 'noMinutes', message: 'Pick how long' };
    }
    if (entry.isIncluded && isOverlapping) {
      return { kind: 'overlapsFeed', message: 'Overlaps an existing feed' };
    }
    return null;
  }

  /** The baby's feed going and their last finished feed, unless it's the one being edited. */
  private getOtherFeedTimes(childId: string): FeedTimes[] {
    const runningBreastfeed: RunningBreastfeedRow | null =
      this.breastfeedService.getRunningBreastfeedForChild(childId);
    const lastFeed: TimelineEntryRow | null = this.timelineService.getLastFeedForChild(childId);
    const lastBreastfeedEndedAt: string | null = lastFeed?.breastfeeds?.ended_at ?? null;
    const isLastFeedEdited: boolean =
      lastFeed !== null && this.getEditedBreastfeed(childId)?.id === lastFeed.id;
    const otherFeedTimes: FeedTimes[] = [];
    if (runningBreastfeed) {
      otherFeedTimes.push({ startMs: Date.parse(runningBreastfeed.happened_at), endMs: Infinity });
    }
    if (lastFeed && lastBreastfeedEndedAt !== null && !isLastFeedEdited) {
      otherFeedTimes.push({
        startMs: Date.parse(lastFeed.happened_at),
        endMs: Date.parse(lastBreastfeedEndedAt),
      });
    }
    return otherFeedTimes;
  }

  private async save(): Promise<void> {
    const { sharedStartedAt, children }: PastFeedFormModel = this.model();
    if (this.isEditing()) {
      await this.saveEditedBreastfeeds(sharedStartedAt, children);
      return;
    }
    const pastBreastfeeds: UnsavedBreastfeed[] = children
      .filter((entry: PastFeedEntryModel) => entry.isIncluded)
      .map((entry: PastFeedEntryModel): UnsavedBreastfeed => ({
        childId: entry.childId,
        unsavedStartedAt: new Date(getChildTime(entry.startedAt, sharedStartedAt)).toISOString(),
        unsavedMinutes: entry.minutes,
      }));
    // On failure the sheet stays open and shows breastfeedService.error in a toast.
    if (await this.breastfeedService.savePastBreastfeeds(pastBreastfeeds)) this.saved.emit();
  }

  private async saveEditedBreastfeeds(
    sharedStartedAt: string,
    children: PastFeedEntryModel[],
  ): Promise<void> {
    const editedBreastfeeds: EditedBreastfeed[] = [];
    for (const entry of children) {
      const editedBreastfeed: TimelineEntryRow | null = this.getEditedBreastfeed(entry.childId);
      if (editedBreastfeed?.breastfeeds) {
        editedBreastfeeds.push({
          timelineEntryId: editedBreastfeed.id,
          startedAt: getChildTime(entry.startedAt, sharedStartedAt),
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
