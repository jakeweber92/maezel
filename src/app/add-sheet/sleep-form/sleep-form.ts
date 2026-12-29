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
  signal,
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
import {
  ChildColors,
  getAllChildrenWord,
  getChildColorsInHousehold,
} from '../../core/child-display';
import { ClockService } from '../../core/clock.service';
import { HouseholdService } from '../../core/household.service';
import { SleepService } from '../../core/sleep.service';
import { TimelineService } from '../../core/timeline.service';
import { toDateTimeValue, toMinute } from '../../core/time';
import { ChildRow, SleepEntryRow, TimelineEntryRow } from '../../database/database-rows';
import { ChildCardGrid } from '../../shared/child-card-grid/child-card-grid';
import { ConfirmDialog } from '../../shared/confirm-dialog';
import { getChildTime } from '../../shared/controls/child-date-time-picker';
import { DateTimePicker } from '../../shared/controls/date-time-picker';
import { SaveBar } from '../../shared/save-bar/save-bar';
import { ADD_CONTENT, SheetContent } from '../add-sheet.model';
import { getEditedChildren } from '../edited-entries';
import { getWokeUpTime, SleepChildCard } from './sleep-child-card';
import { SleepEntryModel, SleepFormModel } from './sleep-form.model';

/** A picked time, or now when none was picked. */
function getPickedTimeOrNow(pickedTime: string): string {
  if (pickedTime === '') return new Date().toISOString();
  return new Date(pickedTime).toISOString();
}

/** When the sleep started: the running sleep's start, or else the picked Fell asleep time. */
function getSleepStartTime(runningSleep: SleepEntryRow | null, fellAsleepTime: string): string {
  if (runningSleep) return runningSleep.happened_at;
  return fellAsleepTime;
}

/** A picked time, or null when none was picked. */
function getPickedTimeOrNull(pickedTime: string): string | null {
  if (pickedTime === '') return null;
  return new Date(pickedTime).toISOString();
}

/**
 * Sleep: one card per baby, with a shared Fell asleep and Woke up time that each baby follows
 * unless theirs is changed. A time left empty means now.
 * - Adding (the tabs): every baby, each card a new sleep, started at Fell asleep or finished with
 *   both times. With several babies, each starts off, and is turned on with their switch or by
 *   changing a time. Save saves every baby included and closes the sheet.
 * - Editing (a timeline line, or the Sleeping banner's sleeps going now): those sleeps, with their
 *   times, each with its own Save, and Save Both for all. On a sleep still going, a new Fell asleep
 *   time is saved right away and Save ends it at Woke up. The sheet closes once every card is saved.
 */
@Component({
  selector: 'app-sleep-form',
  imports: [
    ChildCardGrid,
    DateTimePicker,
    FormField,
    FormRoot,
    IonItem,
    IonLabel,
    IonList,
    SaveBar,
    SleepChildCard,
  ],
  templateUrl: './sleep-form.html',
})
export class SleepForm {
  private readonly householdService: HouseholdService = inject(HouseholdService);
  protected readonly sleepService: SleepService = inject(SleepService);
  private readonly timelineService: TimelineService = inject(TimelineService);
  private readonly confirmDialog: ConfirmDialog = inject(ConfirmDialog);
  private readonly clock: ClockService = inject(ClockService);

  /** The tabs (new sleeps), the running sleeps, or a timeline line's sleeps to edit. */
  readonly content: InputSignal<SheetContent> = input<SheetContent>(ADD_CONTENT);
  /** Emitted after a save that's done with the sheet (it closes). */
  readonly saved: OutputEmitterRef<void> = output<void>();

  private readonly isEditing: Signal<boolean> = computed(() => this.content().view === 'edit');
  /** The sleeps being edited (none otherwise), as loaded now: a sleep still going is in both lists. */
  private readonly editedSleeps: Signal<TimelineEntryRow[]> = computed(() => {
    const content: SheetContent = this.content();
    if (content.view !== 'edit') return [];
    return this.timelineService.getFinishedEntries(content.entryIds);
  });
  // Taken once when the sheet opens (Add is disabled until the household has loaded).
  protected readonly children: Signal<ChildRow[]> = computed(() =>
    untracked(() => this.getChildren()),
  );

  /** The cards that show: every one, except an edited sleep that's been removed. */
  protected readonly shownChildren: Signal<ChildRow[]> = computed(() =>
    this.children().filter((child: ChildRow) => this.isCardShown(child.id)),
  );
  private readonly runningCardChildren: Signal<ChildRow[]> = computed(() =>
    this.shownChildren().filter((child: ChildRow) => this.getRunningSleep(child.id) !== null),
  );
  // Only new sleeps follow a shared Fell asleep.
  protected readonly isSharedFellAsleepShown: Signal<boolean> = computed(() => {
    const isAdding: boolean = this.content().view === 'add';
    return isAdding && this.children().length > 1;
  });
  // Shown for two or more sleeps going, or once a shared Fell asleep is picked.
  protected readonly isSharedWokeUpShown: Signal<boolean> = computed(() => {
    const hasSeveralRunningCards: boolean = this.runningCardChildren().length > 1;
    const hasSharedFellAsleep: boolean =
      this.isSharedFellAsleepShown() && this.model().sharedFellAsleepAt !== '';
    return hasSeveralRunningCards || hasSharedFellAsleep;
  });

  // With two or more sleeps going an empty Woke up ends them now; otherwise it shows a shared
  // Fell asleep, and empty leaves the sleeps running.
  protected readonly sharedWokeUpPlaceholder: Signal<string> = computed(() => {
    const hasSeveralRunningCards: boolean = this.runningCardChildren().length > 1;
    if (hasSeveralRunningCards) return 'Now';
    return 'Still asleep';
  });

  /**
   * Made once, when the form opens, so a reload of the saved sleeps doesn't undo what's been
   * changed.
   */
  private readonly model: WritableSignal<SleepFormModel> = linkedSignal(() =>
    untracked(() => this.createModel()),
  );

  protected readonly sleepForm: FieldTree<SleepFormModel> = form(
    this.model,
    (path: SchemaPathTree<SleepFormModel>) => {
      applyEach(path.children, (entry: SchemaPathTree<SleepEntryModel, PathKind.Item>) => {
        validate(entry, ({ value, valueOf }: FieldContext<SleepEntryModel, PathKind.Item>) =>
          this.getSleepError(
            value(),
            valueOf(path.sharedFellAsleepAt),
            valueOf(path.sharedWokeUpAt),
          ),
        );
      });
      validate(path.children, ({ value }: FieldContext<SleepEntryModel[], PathKind.Child>) => {
        const isAnyBabyIncluded: boolean = value().some(
          (entry: SleepEntryModel) => entry.isIncluded,
        );
        if (!isAnyBabyIncluded) {
          return { kind: 'noChildIncluded', message: 'Include at least one baby' };
        }
        return null;
      });
    },
    { submission: { action: () => this.saveAllSleeps() } },
  );

  /** Adding several babies: each has a switch to include them. */
  protected readonly hasIncludeSwitch: Signal<boolean> = computed(() => {
    const hasSeveralBabies: boolean = this.children().length > 1;
    return !this.isEditing() && hasSeveralBabies;
  });
  /** Adding, the one Save saves every baby included; editing, each card has its own Save. */
  protected readonly hasCardSaveButtons: Signal<boolean> = computed(() => this.isEditing());
  protected readonly isSaveBarShown: Signal<boolean> = computed(() => {
    const hasSeveralCards: boolean = this.shownChildren().length > 1;
    return !this.isEditing() || hasSeveralCards;
  });
  protected readonly saveAllLabel: Signal<string> = computed(() => {
    if (!this.isEditing()) return 'Save';
    return `Save ${getAllChildrenWord(this.shownChildren().length)}`;
  });
  /** The edited cards saved so far: once every one is, the sheet closes. */
  private readonly savedChildIds: WritableSignal<string[]> = signal<string[]>([]);
  protected readonly saveBlockedMessage: Signal<string | null> = computed(() => {
    const firstError: ValidationError | undefined = this.sleepForm().errorSummary()[0];
    if (firstError) return firstError.message ?? null;
    return null;
  });
  protected readonly isSaveAllDisabled: Signal<boolean> = computed(() => {
    const isBusy: boolean = this.sleepForm().submitting() || this.sleepService.isSaving();
    const isInvalid: boolean = this.sleepForm().invalid();
    return isInvalid || isBusy;
  });

  protected getChildColors(child: ChildRow): ChildColors {
    return getChildColorsInHousehold(child, this.householdService.children());
  }

  /** The edited sleep on this card, if it's still going (never when adding). */
  protected getRunningSleep(childId: string): SleepEntryRow | null {
    const content: SheetContent = this.content();
    const runningSleep: SleepEntryRow | null = this.sleepService.getRunningSleepForChild(childId);
    const isEditedSleep: boolean =
      content.view === 'edit' &&
      runningSleep !== null &&
      content.entryIds.includes(runningSleep.id);
    if (isEditedSleep) return runningSleep;
    return null;
  }

  protected isCardShown(childId: string): boolean {
    if (this.isEditing()) return this.getEditedSleep(childId) !== null;
    return true;
  }

  /** Adding: every baby. Editing: the babies whose sleeps are edited. */
  private getChildren(): ChildRow[] {
    const children: ChildRow[] = this.householdService.children();
    if (this.isEditing()) return getEditedChildren(children, this.editedSleeps());
    return children;
  }

  /** Empty, except when editing: each sleep's saved times, as the baby's own. */
  private createModel(): SleepFormModel {
    return {
      sharedFellAsleepAt: '',
      sharedWokeUpAt: '',
      children: this.children().map((child: ChildRow): SleepEntryModel => {
        const editedSleep: TimelineEntryRow | null = this.getEditedSleep(child.id);
        const endedAt: string | null = editedSleep?.sleeps?.ended_at ?? null;
        return {
          childId: child.id,
          isIncluded: this.isEditing() || this.children().length === 1,
          fellAsleepAt: editedSleep ? toDateTimeValue(new Date(editedSleep.happened_at)) : null,
          wokeUpAt: endedAt ? toDateTimeValue(new Date(endedAt)) : null,
        };
      }),
    };
  }

  private getEditedSleep(childId: string): TimelineEntryRow | null {
    return (
      this.editedSleeps().find((entry: TimelineEntryRow) => entry.child_id === childId) ?? null
    );
  }

  /**
   * A sleep ends in a later minute than it started, so it never shows as 0m. Without a picked Woke
   * up time, ending a sleep ends it now: that waits for the next minute. A sleep can't overlap the
   * baby's other sleep going, or their last finished one (a sleep with no Woke up runs until now).
   */
  private getSleepError(
    entry: SleepEntryModel,
    sharedFellAsleepAt: string,
    sharedWokeUpAt: string,
  ): ValidationError | null {
    const isSavedCard: boolean = this.isCardShown(entry.childId) && entry.isIncluded;
    const runningSleep: SleepEntryRow | null = this.getRunningSleep(entry.childId);
    const editedSleepId: string | null = this.getEditedSleep(entry.childId)?.id ?? null;
    const otherRunningSleep: SleepEntryRow | null = getOtherSleep(
      this.sleepService.getRunningSleepForChild(entry.childId),
      editedSleepId,
    );
    const lastFinishedSleep: SleepEntryRow | null = getOtherSleep(
      this.sleepService.getLastFinishedSleepForChild(entry.childId),
      editedSleepId,
    );
    const fellAsleepTime: string = getChildTime(entry.fellAsleepAt, sharedFellAsleepAt);
    const wokeUpTime: string = getWokeUpTime(
      runningSleep !== null,
      fellAsleepTime,
      entry.wokeUpAt,
      sharedWokeUpAt,
    );
    const startTime: string = getSleepStartTime(runningSleep, fellAsleepTime);
    const startMs: number = startTime === '' ? this.clock.nowMs() : Date.parse(startTime);
    const hasStartTime: boolean = startTime !== '';
    const hasWokeUpTime: boolean = wokeUpTime !== '';
    const wokeUpMs: number | null = hasWokeUpTime ? Date.parse(wokeUpTime) : null;
    const endMs: number = getSleepEndMs(wokeUpMs);
    const lastSleepEndedAt: string | null = lastFinishedSleep?.sleeps.ended_at ?? null;

    const isWokeUpTooSoon: boolean =
      isSavedCard && hasStartTime && wokeUpMs !== null && toMinute(wokeUpMs) <= toMinute(startMs);
    const isRunningSleepUnderAMinute: boolean =
      isSavedCard &&
      runningSleep !== null &&
      !hasWokeUpTime &&
      toMinute(this.clock.nowMs()) <= toMinute(startMs);
    const isNewOrEditedSleep: boolean = isSavedCard && runningSleep === null;
    const isOverlappingRunningSleep: boolean =
      isNewOrEditedSleep &&
      otherRunningSleep !== null &&
      endMs > Date.parse(otherRunningSleep.happened_at);
    const isOverlappingLastSleep: boolean =
      isNewOrEditedSleep &&
      lastFinishedSleep !== null &&
      lastSleepEndedAt !== null &&
      startMs < Date.parse(lastSleepEndedAt) &&
      endMs > Date.parse(lastFinishedSleep.happened_at);

    if (isWokeUpTooSoon) {
      return { kind: 'wokeUpBeforeFellAsleep', message: 'Woke up must be after Fell asleep' };
    }
    if (isRunningSleepUnderAMinute) {
      return { kind: 'asleepUnderAMinute', message: 'Save works once a minute has passed' };
    }
    if (isOverlappingRunningSleep || isOverlappingLastSleep) {
      return { kind: 'overlapsSleep', message: 'Overlaps an existing sleep' };
    }
    return null;
  }

  private getFellAsleepTime(entry: FieldTree<SleepEntryModel>): string {
    return getChildTime(entry.fellAsleepAt().value(), this.model().sharedFellAsleepAt);
  }

  private getWokeUpTime(entry: FieldTree<SleepEntryModel>): string {
    return getWokeUpTime(
      this.getRunningSleep(entry.childId().value()) !== null,
      this.getFellAsleepTime(entry),
      entry.wokeUpAt().value(),
      this.model().sharedWokeUpAt,
    );
  }

  // A shared time is used up by the first save that follows it. Only a new sleep follows the
  // shared Fell asleep.
  protected async saveSleep(entry: FieldTree<SleepEntryModel>): Promise<void> {
    const isNewSleep: boolean = this.getRunningSleep(entry.childId().value()) === null;
    const isFollowingSharedFellAsleep: boolean =
      isNewSleep && entry.fellAsleepAt().value() === null;
    const isFollowingSharedWokeUp: boolean =
      entry.wokeUpAt().value() === null && this.getWokeUpTime(entry) !== '';
    const isSaved: boolean = await this.saveSleepForEntry(entry);
    if (isSaved && isFollowingSharedFellAsleep) this.sleepForm.sharedFellAsleepAt().value.set('');
    if (isSaved && isFollowingSharedWokeUp) this.sleepForm.sharedWokeUpAt().value.set('');
    if (isSaved && this.isEditing()) this.closeOnceEveryCardIsSaved(entry.childId().value());
  }

  private async saveAllSleeps(): Promise<void> {
    for (const entry of this.sleepForm.children) {
      const isShown: boolean = this.isCardShown(entry.childId().value());
      const isIncluded: boolean = entry.isIncluded().value();
      const isSaved: boolean = isShown && isIncluded ? await this.saveSleepForEntry(entry) : true;
      if (!isSaved) return;
    }
    this.saved.emit();
  }

  private closeOnceEveryCardIsSaved(savedChildId: string): void {
    this.savedChildIds.update((childIds: string[]) => [...childIds, savedChildId]);
    const isEveryCardSaved: boolean = this.shownChildren().every((child: ChildRow) =>
      this.savedChildIds().includes(child.id),
    );
    if (isEveryCardSaved) this.saved.emit();
  }

  private async saveSleepForEntry(entry: FieldTree<SleepEntryModel>): Promise<boolean> {
    if (this.isEditing()) return this.saveEditedSleep(entry);
    const childId: string = entry.childId().value();
    const fellAsleepTime: string = this.getFellAsleepTime(entry);
    const wokeUpTime: string = this.getWokeUpTime(entry);
    let isSaved: boolean;
    if (this.getRunningSleep(childId)) {
      isSaved = await this.sleepService.setSleepsEndedAt([childId], getPickedTimeOrNow(wokeUpTime));
    } else {
      isSaved = await this.sleepService.saveSleeps(
        [childId],
        getPickedTimeOrNow(fellAsleepTime),
        getPickedTimeOrNull(wokeUpTime),
      );
    }
    if (isSaved) {
      entry.fellAsleepAt().value.set(null);
      entry.wokeUpAt().value.set(null);
    }
    return isSaved;
  }

  /** The card's times; a sleep still going ends at Woke up (now, if it's empty). */
  private async saveEditedSleep(entry: FieldTree<SleepEntryModel>): Promise<boolean> {
    const childId: string = entry.childId().value();
    const editedSleep: TimelineEntryRow | null = this.getEditedSleep(childId);
    if (!editedSleep) return true;
    const runningSleep: SleepEntryRow | null = this.getRunningSleep(childId);
    const fellAsleepAt: string = getPickedTimeOrNow(
      getSleepStartTime(runningSleep, this.getFellAsleepTime(entry)),
    );
    const wokeUpAt: string = getPickedTimeOrNow(this.getWokeUpTime(entry));
    const isSaved: boolean = await this.sleepService.setSleeps([
      { timelineEntryId: editedSleep.id, fellAsleepAt, wokeUpAt },
    ]);
    if (isSaved) {
      entry.fellAsleepAt().value.set(toDateTimeValue(new Date(fellAsleepAt)));
      entry.wokeUpAt().value.set(toDateTimeValue(new Date(wokeUpAt)));
    }
    return isSaved;
  }

  protected async removeSleep(child: ChildRow): Promise<void> {
    const isConfirmed: boolean = await this.confirmDialog.ask({
      header: `Remove ${child.name}'s sleep?`,
      message: 'This sleep is thrown away.',
      confirmText: 'Remove',
    });
    if (!isConfirmed) return;
    const isRemoved: boolean = await this.sleepService.deleteRunningSleepForChild(child.id);
    const isLastCard: boolean = this.shownChildren().length === 0;
    if (isRemoved && this.isEditing() && isLastCard) this.saved.emit();
  }
}

/** When the sleep ends: at Woke up, or (still going) never. */
function getSleepEndMs(wokeUpMs: number | null): number {
  if (wokeUpMs === null) return Number.POSITIVE_INFINITY;
  return wokeUpMs;
}

/** The baby's sleep, unless it's the one being edited. */
function getOtherSleep(
  sleep: SleepEntryRow | null,
  editedSleepId: string | null,
): SleepEntryRow | null {
  if (sleep && sleep.id === editedSleepId) return null;
  return sleep;
}
