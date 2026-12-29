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
  FormRoot,
  max,
  PathKind,
  SchemaPathTree,
  validate,
  ValidationError,
} from '@angular/forms/signals';
import { IonButton } from '@ionic/angular/ion-button';
import { IonItem } from '@ionic/angular/ion-item';
import { IonLabel } from '@ionic/angular/ion-label';
import { IonList } from '@ionic/angular/ion-list';
import {
  BreastfeedService,
  getBreastfeedMinutes,
  getMaxBreastfeedMinutes,
  getUnsavedStartMs,
} from '../../core/breastfeed.service';
import {
  ChildColors,
  getAllChildrenWord,
  getChildColorsInHousehold,
} from '../../core/child-display';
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
import { BreastfeedChildCard } from './breastfeed-child-card';
import { BreastfeedFormModel, FeedTimes } from './breastfeed-form.model';

/** Whether two feeds share any time. */
function isOverlappingFeed(feedTimes: FeedTimes, otherFeedTimes: FeedTimes): boolean {
  return feedTimes.startMs < otherFeedTimes.endMs && otherFeedTimes.startMs < feedTimes.endMs;
}

/**
 * Breast: one card per baby, with their feed's start and how long, and one shared start each baby
 * follows unless theirs is picked.
 * - Adding (the tabs): every baby's new feed. Start starts the stopwatch from what's picked and the
 *   sheet goes on to the feeds going; Save saves the feeds picked, after the fact.
 * - Editing (a timeline line): that line's finished feeds. Resume starts one again from where it
 *   ended, and the sheet goes on to the feeds going; Save saves the changes.
 */
@Component({
  selector: 'app-breastfeed-form',
  imports: [
    BreastfeedChildCard,
    ChildCardGrid,
    DateTimePicker,
    FormRoot,
    IonButton,
    IonItem,
    IonLabel,
    IonList,
    SaveBar,
  ],
  templateUrl: './breastfeed-form.html',
})
export class BreastfeedForm {
  private readonly householdService: HouseholdService = inject(HouseholdService);
  protected readonly breastfeedService: BreastfeedService = inject(BreastfeedService);
  private readonly timelineService: TimelineService = inject(TimelineService);
  private readonly clock: ClockService = inject(ClockService);

  /** The tabs (new feeds), or a timeline line's feeds to edit. */
  readonly content: InputSignal<SheetContent> = input<SheetContent>(ADD_CONTENT);
  readonly saved: OutputEmitterRef<void> = output<void>();
  /** A Start or Resume: the sheet goes on to the feeds going. */
  readonly stopwatchStarted: OutputEmitterRef<void> = output<void>();

  protected readonly isEditing: Signal<boolean> = computed(() => this.content().view === 'edit');
  /** The feeds being edited (none when adding), as loaded now. */
  private readonly editedBreastfeeds: Signal<TimelineEntryRow[]> = computed(() => {
    const content: SheetContent = this.content();
    if (content.view !== 'edit') return [];
    return this.timelineService.getFinishedEntries(content.entryIds);
  });
  // Taken once when the sheet opens (Add is disabled until the household has loaded).
  protected readonly children: Signal<ChildRow[]> = computed(() =>
    untracked(() => this.getChildren()),
  );
  /** Adding several babies: the shared Started row, and Start Both. */
  protected readonly isAddingSeveralBabies: Signal<boolean> = computed(() => {
    const hasSeveralBabies: boolean = this.children().length > 1;
    return !this.isEditing() && hasSeveralBabies;
  });
  protected readonly allChildrenWord: Signal<string> = computed(() =>
    getAllChildrenWord(this.children().length),
  );
  /** Four babies sit two by two, with no room for the circles. */
  protected readonly hasStopwatchCircles: Signal<boolean> = computed(
    () => this.children().length < 4,
  );
  /** "Resume" on a finished feed, to start it again. */
  protected readonly startLabel: Signal<string> = computed(() => {
    if (this.isEditing()) return 'Resume';
    return 'Start';
  });

  /**
   * Made once, when the form opens, so a reload of the saved feeds doesn't undo what's been
   * changed.
   */
  private readonly model: WritableSignal<BreastfeedFormModel> = linkedSignal(() =>
    untracked(() => this.createModel()),
  );

  protected readonly breastfeedForm: FieldTree<BreastfeedFormModel> = form(
    this.model,
    (path: SchemaPathTree<BreastfeedFormModel>) => {
      applyEach(path.children, (entry: SchemaPathTree<UnsavedBreastfeed, PathKind.Item>) => {
        max(entry.unsavedMinutes, ({ valueOf }: FieldContext<number, PathKind.Child>) =>
          getMaxBreastfeedMinutes(
            getChildTime(valueOf(entry.unsavedStartedAt), valueOf(path.sharedStartedAt)),
            this.clock.nowMs(),
          ),
        );
        validate(entry, ({ value, valueOf }: FieldContext<UnsavedBreastfeed, PathKind.Item>) =>
          this.getBreastfeedError(value(), valueOf(path.sharedStartedAt)),
        );
      });
      validate(path.children, ({ value }: FieldContext<UnsavedBreastfeed[], PathKind.Child>) => {
        const hasPickedMinutes: boolean = value().some(
          (entry: UnsavedBreastfeed) => entry.unsavedMinutes > 0,
        );
        if (!hasPickedMinutes) {
          return { kind: 'nothingToSave', message: 'Start a timer or pick how long' };
        }
        return null;
      });
    },
    { submission: { action: () => this.save() } },
  );

  protected readonly sharedStartedValue: Signal<string> = computed(() => {
    const sharedStartedAt: string | null = this.model().sharedStartedAt;
    if (sharedStartedAt === null) return '';
    return toDateTimeValue(new Date(sharedStartedAt));
  });
  protected readonly saveBlockedMessage: Signal<string | null> = computed(
    () => this.breastfeedForm().errorSummary()[0]?.message ?? null,
  );
  /** Start Both is off while any baby's feed has a problem (e.g. an overlap). */
  protected readonly isStartAllBlocked: Signal<boolean> = computed(() =>
    [...this.breastfeedForm.children].some((entry: FieldTree<UnsavedBreastfeed>) =>
      entry().invalid(),
    ),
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

  /** Nothing picked, except when editing: each feed's start and how long, as saved. */
  private createModel(): BreastfeedFormModel {
    return {
      sharedStartedAt: null,
      children: this.children().map((child: ChildRow): UnsavedBreastfeed => {
        const editedBreastfeed: TimelineEntryRow | null = this.getEditedBreastfeed(child.id);
        if (editedBreastfeed?.breastfeeds) {
          return {
            childId: child.id,
            unsavedStartedAt: editedBreastfeed.happened_at,
            unsavedMinutes: getBreastfeedMinutes(
              editedBreastfeed.happened_at,
              editedBreastfeed.breastfeeds,
              this.clock.nowMs(),
            ),
          };
        }
        return { childId: child.id, unsavedStartedAt: null, unsavedMinutes: 0 };
      }),
    };
  }

  private getEditedBreastfeed(childId: string): TimelineEntryRow | null {
    return getEntryForChild(this.editedBreastfeeds(), childId);
  }

  /**
   * An edited feed lasts at least a minute. A feed can't overlap the baby's feed going or their
   * last finished one: with how long picked, from its start for that long; with nothing picked,
   * from now on, as Start would run it.
   */
  private getBreastfeedError(
    unsavedBreastfeed: UnsavedBreastfeed,
    sharedStartedAt: string | null,
  ): ValidationError | null {
    const feedTimes: FeedTimes = this.getFeedTimes(unsavedBreastfeed, sharedStartedAt);
    const isEditedWithoutMinutes: boolean =
      this.isEditing() && unsavedBreastfeed.unsavedMinutes === 0;
    const isOverlapping: boolean = this.getOtherFeedTimes(unsavedBreastfeed.childId).some(
      (otherFeedTimes: FeedTimes) => isOverlappingFeed(feedTimes, otherFeedTimes),
    );

    if (isEditedWithoutMinutes) {
      return { kind: 'noMinutes', message: 'Pick how long' };
    }
    if (isOverlapping) {
      return { kind: 'overlapsFeed', message: 'Overlaps an existing feed' };
    }
    return null;
  }

  /** The card's feed: its picked times, or from now on with nothing picked. */
  private getFeedTimes(
    unsavedBreastfeed: UnsavedBreastfeed,
    sharedStartedAt: string | null,
  ): FeedTimes {
    const minutes: number = unsavedBreastfeed.unsavedMinutes;
    const startMs: number = getUnsavedStartMs(
      this.getUnsavedBreastfeed(unsavedBreastfeed, sharedStartedAt),
      this.clock.nowMs(),
    );
    if (minutes === 0) return { startMs, endMs: Infinity };
    return { startMs, endMs: startMs + minutes * 60000 };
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

  /** The baby's own picks, with the shared start for a baby whose start isn't picked. */
  private getUnsavedBreastfeed(
    unsavedBreastfeed: UnsavedBreastfeed,
    sharedStartedAt: string | null,
  ): UnsavedBreastfeed {
    return {
      ...unsavedBreastfeed,
      unsavedStartedAt: getChildTime(unsavedBreastfeed.unsavedStartedAt, sharedStartedAt),
    };
  }

  private getUnsavedBreastfeeds(): UnsavedBreastfeed[] {
    const { sharedStartedAt, children }: BreastfeedFormModel = this.model();
    return children.map((unsavedBreastfeed: UnsavedBreastfeed) =>
      this.getUnsavedBreastfeed(unsavedBreastfeed, sharedStartedAt),
    );
  }

  /** As a card's own pick does: fills in how long on each card that follows it, if still 0:00. */
  protected pickSharedStart(sharedStartedAt: string): void {
    const sharedStartedAtIso: string = new Date(sharedStartedAt).toISOString();
    this.breastfeedForm.sharedStartedAt().value.set(sharedStartedAtIso);
    for (const entry of this.breastfeedForm.children) {
      const isFollowingSharedStart: boolean = entry.unsavedStartedAt().value() === null;
      if (isFollowingSharedStart && entry.unsavedMinutes().value() === 0) {
        entry
          .unsavedMinutes()
          .value.set(getMaxBreastfeedMinutes(sharedStartedAtIso, this.clock.nowMs()));
      }
    }
  }

  /** Adding: Start. Editing: Resume. Either way the sheet goes on to the feeds going. */
  protected async startStopwatch(entry: FieldTree<UnsavedBreastfeed>): Promise<void> {
    const editedBreastfeed: TimelineEntryRow | null = this.getEditedBreastfeed(
      entry.childId().value(),
    );
    let isStarted: boolean;
    if (editedBreastfeed) {
      isStarted = await this.breastfeedService.reopenBreastfeed(editedBreastfeed);
    } else {
      isStarted = await this.breastfeedService.startStopwatches([
        this.getUnsavedBreastfeed(entry().value(), this.model().sharedStartedAt),
      ]);
    }
    if (isStarted) this.stopwatchStarted.emit();
  }

  /** Start Both: every baby's stopwatch, from what's picked. */
  protected async startAllStopwatches(): Promise<void> {
    const isStarted: boolean = await this.breastfeedService.startStopwatches(
      this.getUnsavedBreastfeeds(),
    );
    if (isStarted) this.stopwatchStarted.emit();
  }

  protected clearPicks(entry: FieldTree<UnsavedBreastfeed>): void {
    entry.unsavedStartedAt().value.set(null);
    entry.unsavedMinutes().value.set(0);
  }

  private async save(): Promise<void> {
    if (this.isEditing()) {
      await this.saveEditedBreastfeeds();
      return;
    }
    const isSaved: boolean = await this.breastfeedService.savePastBreastfeeds(
      this.getUnsavedBreastfeeds(),
    );
    if (isSaved) this.saved.emit();
  }

  private async saveEditedBreastfeeds(): Promise<void> {
    const editedBreastfeeds: EditedBreastfeed[] = [];
    for (const unsavedBreastfeed of this.model().children) {
      const editedBreastfeed: TimelineEntryRow | null = this.getEditedBreastfeed(
        unsavedBreastfeed.childId,
      );
      if (editedBreastfeed?.breastfeeds && unsavedBreastfeed.unsavedStartedAt !== null) {
        editedBreastfeeds.push({
          timelineEntryId: editedBreastfeed.id,
          startedAt: unsavedBreastfeed.unsavedStartedAt,
          minutes: unsavedBreastfeed.unsavedMinutes,
          pausedSeconds: editedBreastfeed.breastfeeds.paused_seconds,
        });
      }
    }
    const isSaved: boolean = await this.breastfeedService.setFinishedBreastfeeds(editedBreastfeeds);
    if (isSaved) this.saved.emit();
  }
}
