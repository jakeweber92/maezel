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
 * Breast: one card per baby, with a stopwatch.
 * - Adding (the tabs): a new feed for each baby, started now or picked after the fact (its start
 *   and how long). Start goes on to editing the feeds going; Save saves the feeds picked.
 * - Editing (a timeline line, or the Breastfeeding banner's feeds going now): those feeds. A feed
 *   going has its stopwatch, and picks on it are saved right away; a finished one shows its start
 *   and how long, and Resume starts it again from where it ended. Save saves the changes and ends
 *   every feed going.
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

  /** The tabs (new feeds), or feeds to edit. */
  readonly content: InputSignal<SheetContent> = input<SheetContent>(ADD_CONTENT);
  readonly saved: OutputEmitterRef<void> = output<void>();
  readonly breastfeedDiscarded: OutputEmitterRef<void> = output<void>();
  /** A Start when adding: the sheet goes on to editing the feeds going. */
  readonly stopwatchStarted: OutputEmitterRef<void> = output<void>();

  protected readonly isAdding: Signal<boolean> = computed(() => this.content().view === 'add');
  /** The finished feeds being edited (none when adding), as loaded now. */
  private readonly editedFinishedBreastfeeds: Signal<TimelineEntryRow[]> = computed(() => {
    const content: SheetContent = this.content();
    if (content.view !== 'edit') return [];
    return this.timelineService.getFinishedEntries(content.entryIds);
  });
  /** The feeds being edited that are going now (a Resume adds to them). */
  private readonly editedRunningBreastfeeds: Signal<RunningBreastfeedRow[]> = computed(() => {
    const content: SheetContent = this.content();
    if (content.view !== 'edit') return [];
    return this.breastfeedService
      .runningBreastfeeds()
      .filter((runningBreastfeed: RunningBreastfeedRow) =>
        content.entryIds.includes(runningBreastfeed.id),
      );
  });
  protected readonly hasRunningCard: Signal<boolean> = computed(
    () => this.editedRunningBreastfeeds().length > 0,
  );

  // Taken once when the sheet opens (Add is disabled until the household has loaded).
  protected readonly children: Signal<ChildRow[]> = computed(() =>
    untracked(() => this.getChildren()),
  );
  /** The cards that show: every one, except an edited feed that's been removed. */
  protected readonly shownChildren: Signal<ChildRow[]> = computed(() =>
    this.children().filter((child: ChildRow) => this.isCardShown(child.id)),
  );
  /** Start Both when adding several babies; Pause Both or Resume Both on several feeds going. */
  protected readonly isStartAllShown: Signal<boolean> = computed(() => {
    const isAddingSeveralBabies: boolean = this.isAdding() && this.children().length > 1;
    const hasSeveralRunningCards: boolean = this.editedRunningBreastfeeds().length > 1;
    return isAddingSeveralBabies || hasSeveralRunningCards;
  });
  protected readonly startAllLabel: Signal<string> = computed(() => {
    const isAnyCounting: boolean = this.editedRunningBreastfeeds().some(
      (runningBreastfeed: RunningBreastfeedRow) =>
        this.breastfeedService.isStopwatchCountingForChild(runningBreastfeed.breastfeeds.child_id),
    );
    const allChildrenWord: string = getAllChildrenWord(this.shownChildren().length);
    if (isAnyCounting) return `Pause ${allChildrenWord}`;
    if (this.hasRunningCard()) return `Resume ${allChildrenWord}`;
    return `Start ${allChildrenWord}`;
  });
  /** Four babies sit two by two, with no room for the circles. */
  protected readonly hasStopwatchCircles: Signal<boolean> = computed(
    () => this.children().length < 4,
  );
  /** "Resume" on a finished feed, to start it again. */
  protected readonly startLabel: Signal<string> = computed(() => {
    if (this.isAdding()) return 'Start';
    return 'Resume';
  });
  protected readonly saveLabel: Signal<string> = computed(() => {
    if (this.hasRunningCard()) return 'Done & Save';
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
        if (this.isAdding() && !hasPickedMinutes) {
          return { kind: 'nothingToSave', message: 'Start a timer or pick how long' };
        }
        return null;
      });
      validate(path.children, () => {
        const isEveryCardRunning: boolean =
          this.hasRunningCard() &&
          this.shownChildren().every(
            (child: ChildRow) => this.getRunningBreastfeed(child.id) !== null,
          );
        const isEveryRunningFeedUnderAMinute: boolean =
          isEveryCardRunning &&
          this.editedRunningBreastfeeds().every(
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

  /** The edited feed on this card, if it's going now (never when adding). */
  protected getRunningBreastfeed(childId: string): RunningBreastfeedRow | null {
    return (
      this.editedRunningBreastfeeds().find(
        (runningBreastfeed: RunningBreastfeedRow) =>
          runningBreastfeed.breastfeeds.child_id === childId,
      ) ?? null
    );
  }

  protected isCardShown(childId: string): boolean {
    if (this.isAdding()) return true;
    const hasRunningFeed: boolean = this.getRunningBreastfeed(childId) !== null;
    const hasFinishedFeed: boolean = this.getFinishedBreastfeed(childId) !== null;
    return hasRunningFeed || hasFinishedFeed;
  }

  /** Adding, × clears what's picked; editing, it removes a feed going. */
  protected hasRemoveButton(childId: string): boolean {
    const hasRunningFeed: boolean = this.getRunningBreastfeed(childId) !== null;
    return this.isAdding() || hasRunningFeed;
  }

  /** Adding: every baby. Editing: the babies whose feeds are edited. */
  private getChildren(): ChildRow[] {
    const children: ChildRow[] = this.householdService.children();
    if (this.isAdding()) return children;
    return children.filter((child: ChildRow) => this.isCardShown(child.id));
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

  /** Adding: Start. Editing: Pause or Resume on a feed going, and Resume on a finished one. */
  protected async toggleStopwatch(entry: FieldTree<UnsavedBreastfeed>): Promise<void> {
    const finishedBreastfeed: TimelineEntryRow | null = this.getFinishedBreastfeed(
      entry.childId().value(),
    );
    if (this.isAdding()) {
      await this.startStopwatches([entry().value()]);
      return;
    }
    if (finishedBreastfeed) {
      await this.breastfeedService.reopenBreastfeed(finishedBreastfeed);
      return;
    }
    await this.breastfeedService.toggleStopwatch(this.getUnsavedBreastfeed(entry().value()));
  }

  /** Adding: Start Both. Editing: Pause Both or Resume Both, on the feeds going. */
  protected async toggleAllStopwatches(): Promise<void> {
    if (this.isAdding()) {
      await this.startStopwatches(this.model().children);
      return;
    }
    await this.breastfeedService.toggleAllStopwatches(
      this.editedRunningBreastfeeds(),
      this.getUnsavedBreastfeeds().filter(
        (unsavedBreastfeed: UnsavedBreastfeed) =>
          this.getRunningBreastfeed(unsavedBreastfeed.childId) !== null,
      ),
    );
  }

  /** Adding: starts each baby's stopwatch from what's picked, then edits the feeds going. */
  private async startStopwatches(unsavedBreastfeeds: UnsavedBreastfeed[]): Promise<void> {
    const isStarted: boolean = await this.breastfeedService.startStopwatches(
      unsavedBreastfeeds.map((unsavedBreastfeed: UnsavedBreastfeed) =>
        this.getUnsavedBreastfeed(unsavedBreastfeed),
      ),
    );
    if (isStarted) this.stopwatchStarted.emit();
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
    const runningBreastfeedIds: string[] = this.editedRunningBreastfeeds().map(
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
      this.clearPicks(entry);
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
    const isRemoved: boolean = await this.breastfeedService.deleteBreastfeeds([
      runningBreastfeed.id,
    ]);
    if (isRemoved && this.shownChildren().length === 0) this.breastfeedDiscarded.emit();
  }

  protected async discardRunningBreastfeeds(): Promise<void> {
    const isConfirmed: boolean = await this.confirmDialog.ask({
      header: 'Discard this feed?',
      message: "The timer is thrown away and nothing is saved. This can't be undone.",
      confirmText: 'Discard',
    });
    if (!isConfirmed) return;
    const runningBreastfeedIds: string[] = this.editedRunningBreastfeeds().map(
      (runningBreastfeed: RunningBreastfeedRow) => runningBreastfeed.id,
    );
    if (await this.breastfeedService.deleteBreastfeeds(runningBreastfeedIds)) {
      this.breastfeedDiscarded.emit();
    }
  }

  private clearPicks(entry: FieldTree<UnsavedBreastfeed>): void {
    entry.unsavedStartedAt().value.set(null);
    entry.unsavedMinutes().value.set(0);
  }
}
