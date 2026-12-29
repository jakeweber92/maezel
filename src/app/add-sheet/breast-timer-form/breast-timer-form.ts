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
} from '@angular/forms/signals';
import { IonButton } from '@ionic/angular/ion-button';
import { IonItem } from '@ionic/angular/ion-item';
import { IonLabel } from '@ionic/angular/ion-label';
import { IonList } from '@ionic/angular/ion-list';
import {
  BreastfeedService,
  getBreastfeedMinutes,
  isStopwatchCounting,
  getMaxBreastfeedMinutes,
  MAX_BREASTFEED_MINUTES,
} from '../../core/breastfeed.service';
import {
  ChildColors,
  getAllChildrenWord,
  getChildColorsInHousehold,
} from '../../core/child-display';
import { ClockService } from '../../core/clock.service';
import { ChildRow, RunningBreastfeedRow, TimelineEntryRow } from '../../database/database-rows';
import { HouseholdService } from '../../core/household.service';
import { EditedBreastfeed, UnsavedBreastfeed } from '../../core/models';
import { TimelineService } from '../../core/timeline.service';
import { toDateTimeValue } from '../../core/time';
import { ChildCardGrid } from '../../shared/child-card-grid/child-card-grid';
import { ConfirmDialog } from '../../shared/confirm-dialog';
import { getChildTime } from '../../shared/controls/child-date-time-picker';
import { DateTimePicker } from '../../shared/controls/date-time-picker';
import { SaveBar } from '../../shared/save-bar/save-bar';
import { BreastTimerChildCard } from './breast-timer-child-card';
import { ADD_CONTENT, SheetContent } from '../add-sheet.model';
import { getEntryForChild } from '../edited-entries';
import { BreastTimerFormModel } from './breast-timer-form.model';

/**
 * Breast: one card per baby, with a stopwatch. A feed going has its stopwatch, and picks on it are
 * saved right away; a baby with no feed has a new one, started now or picked after the fact (its
 * start and how long).
 * - Adding (the tabs): every baby's new feed. Start goes on to the feeds going; Save saves the feeds
 *   picked.
 * - The feeds going (the Breastfeeding banner, or a Start): every baby, so a second baby can start
 *   while the first feeds. Done & Save ends every feed going.
 * - Editing (a timeline line): that line's finished feeds, their start and how long. Resume starts
 *   one again from where it ended; Save saves the changes (and ends a feed resumed).
 */
@Component({
  selector: 'app-breast-timer-form',
  imports: [
    BreastTimerChildCard,
    ChildCardGrid,
    DateTimePicker,
    FormRoot,
    IonButton,
    SaveBar,
    IonItem,
    IonLabel,
    IonList,
  ],
  templateUrl: './breast-timer-form.html',
})
export class BreastTimerForm {
  private readonly householdService: HouseholdService = inject(HouseholdService);
  protected readonly breastfeedService: BreastfeedService = inject(BreastfeedService);
  private readonly timelineService: TimelineService = inject(TimelineService);
  private readonly confirmDialog: ConfirmDialog = inject(ConfirmDialog);
  private readonly clock: ClockService = inject(ClockService);

  /** The tabs (new feeds), the feeds going, or a timeline line's feeds to edit. */
  readonly content: InputSignal<SheetContent> = input<SheetContent>(ADD_CONTENT);
  readonly saved: OutputEmitterRef<void> = output<void>();
  readonly breastfeedDiscarded: OutputEmitterRef<void> = output<void>();
  /** A Start when adding: the sheet goes on to editing the feeds going. */
  readonly stopwatchStarted: OutputEmitterRef<void> = output<void>();

  protected readonly isAdding: Signal<boolean> = computed(() => this.content().view === 'add');
  private readonly isShowingFeedsGoing: Signal<boolean> = computed(
    () => this.content().view === 'feeding',
  );
  private readonly isEditing: Signal<boolean> = computed(() => this.content().view === 'edit');
  /** The finished feeds being edited (only on a timeline line's), as loaded now. */
  private readonly editedFinishedBreastfeeds: Signal<TimelineEntryRow[]> = computed(() => {
    const content: SheetContent = this.content();
    if (content.view !== 'edit') return [];
    return this.timelineService.getFinishedEntries(content.entryIds);
  });
  /**
   * The feeds going on the cards, live: every one while showing the feeds going; on a timeline
   * line's, the ones resumed; none when adding.
   */
  private readonly runningBreastfeeds: Signal<RunningBreastfeedRow[]> = computed(() => {
    const content: SheetContent = this.content();
    const runningBreastfeeds: RunningBreastfeedRow[] = this.breastfeedService.runningBreastfeeds();
    if (content.view === 'feeding') return runningBreastfeeds;
    if (content.view === 'edit') {
      return runningBreastfeeds.filter((runningBreastfeed: RunningBreastfeedRow) =>
        content.entryIds.includes(runningBreastfeed.id),
      );
    }
    return [];
  });
  protected readonly hasRunningCard: Signal<boolean> = computed(
    () => this.runningBreastfeeds().length > 0,
  );

  // Taken once when the sheet opens (Add is disabled until the household has loaded).
  protected readonly children: Signal<ChildRow[]> = computed(() =>
    untracked(() => this.getChildren()),
  );
  /** The cards that show: every one, except an edited feed that's been removed. */
  protected readonly shownChildren: Signal<ChildRow[]> = computed(() =>
    this.children().filter((child: ChildRow) => this.isCardShown(child.id)),
  );
  /** Adding: why Start Both can't start, while any baby is already feeding (their feed is on the banner). */
  protected readonly startAllBlockedMessage: Signal<string | null> = computed(() => {
    const feedingChild: ChildRow | undefined = this.children().find(
      (child: ChildRow) => this.getStartBlockedMessage(child.id) !== null,
    );
    if (feedingChild) return this.breastfeedService.getAlreadyFeedingMessage(feedingChild.id);
    return null;
  });
  /** Start Both / Pause Both, for several babies (on a timeline line's, several feeds resumed). */
  protected readonly isStartAllShown: Signal<boolean> = computed(() => {
    const hasSeveralBabies: boolean = this.children().length > 1;
    const hasSeveralRunningCards: boolean = this.runningBreastfeeds().length > 1;
    if (this.isEditing()) return hasSeveralRunningCards;
    return hasSeveralBabies;
  });
  protected readonly startAllLabel: Signal<string> = computed(() => {
    const isAnyCounting: boolean = this.runningBreastfeeds().some(isStopwatchCounting);
    const allChildrenWord: string = getAllChildrenWord(this.shownChildren().length);
    if (isAnyCounting) return `Pause ${allChildrenWord}`;
    return `Start ${allChildrenWord}`;
  });
  /** Four babies sit two by two, with no room for the circles. */
  protected readonly hasStopwatchCircles: Signal<boolean> = computed(
    () => this.children().length < 4,
  );
  /** Done & Save ends the feeds going; Save saves new or edited ones. */
  protected readonly saveLabel: Signal<string> = computed(() => {
    const isEndingFeeds: boolean = this.isShowingFeedsGoing() || this.hasRunningCard();
    if (isEndingFeeds) return 'Done & Save';
    return 'Save';
  });

  // The shared Started row shows when adding for two or more babies.
  protected readonly isSharedStartShown: Signal<boolean> = computed(() => {
    const hasSeveralBabies: boolean = this.children().length > 1;
    return this.isAdding() && hasSeveralBabies;
  });

  /**
   * Made once, when the form opens, so a reload of the saved feeds doesn't undo what's been
   * changed.
   */
  private readonly model: WritableSignal<BreastTimerFormModel> = linkedSignal(() =>
    untracked(() => this.createModel()),
  );

  protected readonly timerForm: FieldTree<BreastTimerFormModel> = form(
    this.model,
    (path: SchemaPathTree<BreastTimerFormModel>) => {
      applyEach(path.children, (entry: SchemaPathTree<UnsavedBreastfeed, PathKind.Item>) => {
        max(entry.unsavedMinutes, ({ valueOf }: FieldContext<number, PathKind.Child>) =>
          getMaxBreastfeedMinutes(
            getChildTime(valueOf(entry.unsavedStartedAt), valueOf(path.sharedStartedAt)),
            this.clock.nowMs(),
          ),
        );
        validate(entry, ({ value }: FieldContext<UnsavedBreastfeed, PathKind.Item>) => {
          const childId: string = value().childId;
          const isFinishedCardWithoutMinutes: boolean =
            this.getFinishedBreastfeed(childId) !== null && value().unsavedMinutes === 0;
          if (this.getRunningMinutes(childId) > MAX_BREASTFEED_MINUTES) {
            return { kind: 'tooLong', message: this.breastfeedService.getTooLongMessage(childId) };
          }
          if (isFinishedCardWithoutMinutes) {
            return { kind: 'noMinutes', message: 'Pick how long' };
          }
          return null;
        });
      });
      validate(path.children, ({ value }: FieldContext<UnsavedBreastfeed[], PathKind.Child>) => {
        const hasPickedMinutes: boolean = value().some(
          (entry: UnsavedBreastfeed) => entry.unsavedMinutes > 0,
        );
        const hasNoFeedGoing: boolean = this.isShowingFeedsGoing() && !this.hasRunningCard();
        if (this.isAdding() && !hasPickedMinutes) {
          return { kind: 'nothingToSave', message: 'Start a timer or pick how long' };
        }
        if (hasNoFeedGoing) {
          return { kind: 'nothingToSave', message: 'Start a timer' };
        }
        return null;
      });
      validate(path.children, () => {
        const hasFinishedCard: boolean = this.editedFinishedBreastfeeds().length > 0;
        const isEveryRunningFeedUnderAMinute: boolean =
          this.hasRunningCard() &&
          !hasFinishedCard &&
          this.runningBreastfeeds().every(
            (runningBreastfeed: RunningBreastfeedRow) =>
              this.getRunningMinutes(runningBreastfeed.breastfeeds.child_id) === 0,
          );
        if (isEveryRunningFeedUnderAMinute) {
          return { kind: 'underAMinute', message: "Feeds under a minute aren't saved." };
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
    () => this.timerForm().errorSummary()[0]?.message ?? null,
  );

  protected getChildColors(child: ChildRow): ChildColors {
    return getChildColorsInHousehold(child, this.householdService.children());
  }

  /** The feed going on this card, if any. */
  protected getRunningBreastfeed(childId: string): RunningBreastfeedRow | null {
    return (
      this.runningBreastfeeds().find(
        (runningBreastfeed: RunningBreastfeedRow) =>
          runningBreastfeed.breastfeeds.child_id === childId,
      ) ?? null
    );
  }

  /** Every card, except on a timeline line's: a feed removed there takes its card away. */
  protected isCardShown(childId: string): boolean {
    const hasRunningFeed: boolean = this.getRunningBreastfeed(childId) !== null;
    const hasFinishedFeed: boolean = this.getFinishedBreastfeed(childId) !== null;
    if (this.isEditing()) return hasRunningFeed || hasFinishedFeed;
    return true;
  }

  /** × removes a feed going, or clears a new feed's picks; a finished feed has none. */
  protected hasRemoveButton(childId: string): boolean {
    return this.getFinishedBreastfeed(childId) === null;
  }

  /** Adding: a baby already feeding can't start a second feed (a past one can still be picked). */
  protected getStartBlockedMessage(childId: string): string | null {
    const isAlreadyFeeding: boolean =
      this.breastfeedService.getRunningBreastfeedForChild(childId) !== null;
    if (this.isAdding() && isAlreadyFeeding) {
      return this.breastfeedService.getAlreadyFeedingMessage(childId);
    }
    return null;
  }

  /** "Resume" on a finished feed, to start it again; "Start" on a new one. */
  protected getStartLabel(childId: string): string {
    if (this.getFinishedBreastfeed(childId)) return 'Resume';
    return 'Start';
  }

  /** Every baby, except on a timeline line's: the babies whose feeds are edited. */
  private getChildren(): ChildRow[] {
    const children: ChildRow[] = this.householdService.children();
    if (this.isEditing()) return children.filter((child: ChildRow) => this.isCardShown(child.id));
    return children;
  }

  /** Nothing picked, except a finished feed being edited: its start and how long, as saved. */
  private createModel(): BreastTimerFormModel {
    return {
      sharedStartedAt: null,
      children: this.children().map((child: ChildRow): UnsavedBreastfeed => {
        const finishedBreastfeed: TimelineEntryRow | null = this.getFinishedBreastfeed(child.id);
        if (finishedBreastfeed?.breastfeeds) {
          return {
            childId: child.id,
            unsavedStartedAt: finishedBreastfeed.happened_at,
            unsavedMinutes: getBreastfeedMinutes(
              finishedBreastfeed.happened_at,
              finishedBreastfeed.breastfeeds,
              this.clock.nowMs(),
            ),
          };
        }
        return { childId: child.id, unsavedStartedAt: null, unsavedMinutes: 0 };
      }),
    };
  }

  /** The edited feed on this card while it's finished (once resumed, it's going). */
  private getFinishedBreastfeed(childId: string): TimelineEntryRow | null {
    const isResumed: boolean = this.getRunningBreastfeed(childId) !== null;
    if (isResumed) return null;
    return getEntryForChild(this.editedFinishedBreastfeeds(), childId);
  }

  /** How long this card's running feed would be saved as, now (0 with none running). */
  private getRunningMinutes(childId: string): number {
    const runningBreastfeed: RunningBreastfeedRow | null = this.getRunningBreastfeed(childId);
    if (!runningBreastfeed) return 0;
    return getBreastfeedMinutes(
      runningBreastfeed.happened_at,
      runningBreastfeed.breastfeeds,
      this.clock.nowMs(),
    );
  }

  /** As a card's own pick does: fills in how long on each card that follows it, if still 0:00. */
  protected pickSharedStart(sharedStartedAt: string): void {
    const sharedStartedAtIso: string = new Date(sharedStartedAt).toISOString();
    this.timerForm.sharedStartedAt().value.set(sharedStartedAtIso);
    for (const entry of this.timerForm.children) {
      const isFollowingSharedStart: boolean = entry.unsavedStartedAt().value() === null;
      if (isFollowingSharedStart && entry.unsavedMinutes().value() === 0) {
        entry
          .unsavedMinutes()
          .value.set(getMaxBreastfeedMinutes(sharedStartedAtIso, this.clock.nowMs()));
      }
    }
  }

  /** The baby's own picks, with the shared start for a baby whose start isn't picked. */
  private getUnsavedBreastfeed(unsavedBreastfeed: UnsavedBreastfeed): UnsavedBreastfeed {
    return {
      ...unsavedBreastfeed,
      unsavedStartedAt: getChildTime(
        unsavedBreastfeed.unsavedStartedAt,
        this.model().sharedStartedAt,
      ),
    };
  }

  private getUnsavedBreastfeeds(): UnsavedBreastfeed[] {
    return this.model().children.map((unsavedBreastfeed: UnsavedBreastfeed) =>
      this.getUnsavedBreastfeed(unsavedBreastfeed),
    );
  }

  /** Pause or Resume on a feed going, Resume on a finished one, and Start on a new one. */
  protected async toggleStopwatch(entry: FieldTree<UnsavedBreastfeed>): Promise<void> {
    const childId: string = entry.childId().value();
    const finishedBreastfeed: TimelineEntryRow | null = this.getFinishedBreastfeed(childId);
    const hasRunningFeed: boolean = this.getRunningBreastfeed(childId) !== null;
    if (finishedBreastfeed) {
      await this.breastfeedService.reopenBreastfeed(finishedBreastfeed);
      return;
    }
    if (hasRunningFeed) {
      await this.breastfeedService.toggleStopwatch(this.getUnsavedBreastfeed(entry().value()));
      return;
    }
    await this.startStopwatches([entry]);
  }

  /** Start Both or Pause Both: if any feed going is counting, they all pause; otherwise all go. */
  protected async toggleAllStopwatches(): Promise<void> {
    const entries: FieldTree<UnsavedBreastfeed>[] = [...this.timerForm.children].filter(
      (entry: FieldTree<UnsavedBreastfeed>) =>
        this.getFinishedBreastfeed(entry.childId().value()) === null,
    );
    if (this.isAdding()) {
      await this.startStopwatches(entries);
      return;
    }
    const isStarting: boolean = !this.runningBreastfeeds().some(isStopwatchCounting);
    const isSaved: boolean = await this.breastfeedService.toggleAllStopwatches(
      this.runningBreastfeeds(),
      entries.map((entry: FieldTree<UnsavedBreastfeed>) =>
        this.getUnsavedBreastfeed(entry().value()),
      ),
    );
    if (isSaved && isStarting) this.clearPicks(entries);
  }

  /**
   * Starts each baby's stopwatch from what's picked. A shared start is used up by it. Adding, the
   * sheet then goes on to the feeds going.
   */
  private async startStopwatches(entries: FieldTree<UnsavedBreastfeed>[]): Promise<void> {
    const isStarted: boolean = await this.breastfeedService.startStopwatches(
      entries.map((entry: FieldTree<UnsavedBreastfeed>) =>
        this.getUnsavedBreastfeed(entry().value()),
      ),
    );
    if (!isStarted) return;
    this.clearPicks(entries);
    this.timerForm.sharedStartedAt().value.set(null);
    if (this.isAdding()) this.stopwatchStarted.emit();
  }

  private async save(): Promise<void> {
    if (this.isAdding()) {
      const isSaved: boolean = await this.breastfeedService.savePastBreastfeeds(
        this.getUnsavedBreastfeeds(),
      );
      if (isSaved) this.saved.emit();
      return;
    }
    await this.saveEditedBreastfeeds();
  }

  /** Ends each feed going, and saves each finished one's start and how long. */
  private async saveEditedBreastfeeds(): Promise<void> {
    const editedBreastfeeds: EditedBreastfeed[] = [];
    for (const unsavedBreastfeed of this.model().children) {
      const finishedBreastfeed: TimelineEntryRow | null = this.getFinishedBreastfeed(
        unsavedBreastfeed.childId,
      );
      if (finishedBreastfeed?.breastfeeds && unsavedBreastfeed.unsavedStartedAt !== null) {
        editedBreastfeeds.push({
          timelineEntryId: finishedBreastfeed.id,
          startedAt: unsavedBreastfeed.unsavedStartedAt,
          minutes: unsavedBreastfeed.unsavedMinutes,
          pausedSeconds: finishedBreastfeed.breastfeeds.paused_seconds,
        });
      }
    }
    const runningBreastfeedIds: string[] = this.runningBreastfeeds().map(
      (runningBreastfeed: RunningBreastfeedRow) => runningBreastfeed.id,
    );
    const isFinished: boolean =
      await this.breastfeedService.finishBreastfeeds(runningBreastfeedIds);
    if (!isFinished) return;
    const isSaved: boolean = await this.breastfeedService.setFinishedBreastfeeds(editedBreastfeeds);
    if (isSaved) this.saved.emit();
  }

  protected async removeChild(entry: FieldTree<UnsavedBreastfeed>): Promise<void> {
    const childId: string = entry.childId().value();
    const runningBreastfeed: RunningBreastfeedRow | null = this.getRunningBreastfeed(childId);
    if (!runningBreastfeed) {
      this.clearPicks([entry]);
      return;
    }
    const name: string =
      this.children().find((child: ChildRow) => child.id === childId)?.name ?? '';
    const isConfirmed: boolean = await this.confirmDialog.ask({
      header: `Remove ${name}'s timer?`,
      message: 'Their time in this feed is thrown away.',
      confirmText: 'Remove',
    });
    if (!isConfirmed) return;
    await this.breastfeedService.deleteBreastfeeds([runningBreastfeed.id]);
  }

  protected async discardRunningBreastfeeds(): Promise<void> {
    const isConfirmed: boolean = await this.confirmDialog.ask({
      header: 'Discard this feed?',
      message: "The timer is thrown away and nothing is saved. This can't be undone.",
      confirmText: 'Discard',
    });
    if (!isConfirmed) return;
    const runningBreastfeedIds: string[] = this.runningBreastfeeds().map(
      (runningBreastfeed: RunningBreastfeedRow) => runningBreastfeed.id,
    );
    if (await this.breastfeedService.deleteBreastfeeds(runningBreastfeedIds)) {
      this.breastfeedDiscarded.emit();
    }
  }

  private clearPicks(entries: FieldTree<UnsavedBreastfeed>[]): void {
    for (const entry of entries) {
      entry.unsavedStartedAt().value.set(null);
      entry.unsavedMinutes().value.set(0);
    }
  }
}
