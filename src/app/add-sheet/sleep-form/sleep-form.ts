import {
  afterNextRender,
  Component,
  computed,
  inject,
  Injector,
  Signal,
  signal,
  viewChild,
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
import { getAllChildrenWord, getChildColors } from '../../core/child-display';
import { ClockService } from '../../core/clock.service';
import { HouseholdService } from '../../core/household.service';
import { SleepService } from '../../core/sleep.service';
import { formatTime, toMinute } from '../../core/time';
import { ChildRow, SleepEntryRow } from '../../database/database-rows';
import { ChildCardGrid } from '../../shared/child-card-grid/child-card-grid';
import { ConfirmDialog } from '../../shared/confirm-dialog';
import { getChildTime } from '../../shared/controls/child-date-time-picker';
import { DateTimePicker } from '../../shared/controls/date-time-picker';
import { SaveBar } from '../../shared/save-bar/save-bar';
import { SleepChildCard } from './sleep-child-card';
import { SleepEntryModel, SleepFormModel } from './sleep-form.model';

/** A picked time, or now when none was picked. */
function getPickedTimeOrNow(pickedTime: string): string {
  if (pickedTime === '') return new Date().toISOString();
  return new Date(pickedTime).toISOString();
}

/** A picked time, or null when none was picked. */
function getPickedTimeOrNull(pickedTime: string): string | null {
  if (pickedTime === '') return null;
  return new Date(pickedTime).toISOString();
}

/**
 * Sleep: every child side by side, with one shared Fell asleep and Woke up time that each baby
 * follows unless theirs is changed. Picking a time only fills the form in: each card's button saves
 * that baby's sleep, and Save All saves every baby with a picked time.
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
  private readonly confirmDialog: ConfirmDialog = inject(ConfirmDialog);
  private readonly clock: ClockService = inject(ClockService);
  private readonly injector: Injector = inject(Injector);

  protected readonly getChildColors: typeof getChildColors = getChildColors;
  // Taken once when the sheet opens (Add is disabled until the household has loaded).
  protected readonly children: ChildRow[] = this.householdService.children();
  protected readonly hasSeveralBabies: boolean = this.children.length > 1;

  private readonly sharedWokeUpPicker: Signal<DateTimePicker | undefined> =
    viewChild<DateTimePicker>('sharedWokeUpPicker');

  protected readonly awakeChildren: Signal<ChildRow[]> = computed(() =>
    this.children.filter((child: ChildRow) => !this.isAsleep(child.id)),
  );
  protected readonly asleepChildren: Signal<ChildRow[]> = computed(() =>
    this.children.filter((child: ChildRow) => this.isAsleep(child.id)),
  );
  protected readonly isSharedFellAsleepShown: Signal<boolean> = computed(
    () => this.awakeChildren().length > 1,
  );
  // Shown for two or more asleep babies, or once a shared Fell asleep is picked.
  protected readonly isSharedWokeUpShown: Signal<boolean> = computed(() => {
    const hasSeveralAsleepBabies: boolean = this.asleepChildren().length > 1;
    const hasSharedFellAsleep: boolean =
      this.isSharedFellAsleepShown() && this.model().sharedFellAsleepAt !== '';
    return hasSeveralAsleepBabies || hasSharedFellAsleep;
  });

  private readonly model: WritableSignal<SleepFormModel> = signal<SleepFormModel>({
    sharedFellAsleepAt: '',
    sharedWokeUpAt: '',
    children: this.children.map((child: ChildRow): SleepEntryModel => ({
      childId: child.id,
      fellAsleepAt: null,
      wokeUpAt: null,
    })),
  });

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
    },
    { submission: { action: () => this.saveAllSleeps() } },
  );

  // Nothing picked saves every baby now, when they're all awake or all asleep.
  protected readonly saveAllLabel: Signal<string> = computed(() => {
    const allChildrenWord: string = getAllChildrenWord(this.children.length);
    const hasPickedTimes: boolean = this.getPickedEntries().length > 0;
    const isEveryBabyAwake: boolean = this.asleepChildren().length === 0;
    const isEveryBabyAsleep: boolean = this.awakeChildren().length === 0;
    if (!hasPickedTimes && isEveryBabyAwake) return `${allChildrenWord} Asleep Now`;
    if (!hasPickedTimes && isEveryBabyAsleep) return `${allChildrenWord} Woke Up Now`;
    return 'Save All';
  });
  protected readonly saveBlockedMessage: Signal<string | null> = computed(() => {
    const firstError: ValidationError | undefined = this.sleepForm().errorSummary()[0];
    if (firstError) return firstError.message ?? null;
    if (this.getEntriesToSave().length === 0) return 'Pick a time first';
    return null;
  });
  protected readonly isSaveAllDisabled: Signal<boolean> = computed(() => {
    const hasNothingToSave: boolean = this.getEntriesToSave().length === 0;
    const isBusy: boolean = this.sleepForm().submitting() || this.sleepService.isSaving();
    const isInvalid: boolean = this.sleepForm().invalid();
    return isInvalid || hasNothingToSave || isBusy;
  });

  /**
   * A sleep ends in a later minute than it started, so it never shows as 0m. A running sleep
   * starts after the baby's last sleep ended. Without a picked Woke up time, ending a sleep ends it
   * now: that waits for the next minute.
   */
  private getSleepError(
    entry: SleepEntryModel,
    sharedFellAsleepAt: string,
    sharedWokeUpAt: string,
  ): ValidationError | null {
    const runningSleep: SleepEntryRow | null = this.sleepService.getRunningSleepForChild(
      entry.childId,
    );
    const lastFinishedSleep: SleepEntryRow | null = this.sleepService.getLastFinishedSleepForChild(
      entry.childId,
    );
    const fellAsleepTime: string = getChildTime(entry.fellAsleepAt, sharedFellAsleepAt);
    const wokeUpTime: string = getChildTime(entry.wokeUpAt, sharedWokeUpAt);
    const hasFellAsleepTime: boolean = fellAsleepTime !== '';
    const hasWokeUpTime: boolean = wokeUpTime !== '';
    const lastSleepEndedAt: string | null = lastFinishedSleep?.sleeps.ended_at ?? null;

    const isRunningSleepEndedTooSoon: boolean =
      runningSleep !== null &&
      hasWokeUpTime &&
      toMinute(Date.parse(wokeUpTime)) <= toMinute(Date.parse(runningSleep.happened_at));
    const isRunningSleepUnderAMinute: boolean =
      runningSleep !== null &&
      !hasWokeUpTime &&
      toMinute(this.clock.nowMs()) <= toMinute(Date.parse(runningSleep.happened_at));
    const isNewSleepEndedTooSoon: boolean =
      runningSleep === null &&
      hasFellAsleepTime &&
      hasWokeUpTime &&
      toMinute(Date.parse(wokeUpTime)) <= toMinute(Date.parse(fellAsleepTime));
    const isNewRunningSleep: boolean = runningSleep === null && hasFellAsleepTime && !hasWokeUpTime;
    const isFellAsleepBeforeLastSleepEnded: boolean =
      lastSleepEndedAt !== null && Date.parse(fellAsleepTime) < Date.parse(lastSleepEndedAt);

    if (isRunningSleepEndedTooSoon) {
      return { kind: 'wokeUpBeforeFellAsleep', message: 'Woke up must be after Fell asleep' };
    }
    if (isRunningSleepUnderAMinute) {
      return { kind: 'asleepUnderAMinute', message: 'End Sleep works once a minute has passed' };
    }
    if (isNewSleepEndedTooSoon) {
      return { kind: 'wokeUpBeforeFellAsleep', message: 'Woke up must be after Fell asleep' };
    }
    if (isNewRunningSleep && isFellAsleepBeforeLastSleepEnded && lastSleepEndedAt !== null) {
      return {
        kind: 'fellAsleepBeforeLastSleepEnded',
        message: `Fell asleep must be after ${this.getChildName(entry.childId)}'s last sleep ended (${formatTime(lastSleepEndedAt)})`,
      };
    }
    return null;
  }

  private getChildName(childId: string): string {
    return this.children.find((child: ChildRow) => child.id === childId)?.name ?? '';
  }

  private isAsleep(childId: string): boolean {
    return this.sleepService.getRunningSleepForChild(childId) !== null;
  }

  private getFellAsleepTime(entry: FieldTree<SleepEntryModel>): string {
    return getChildTime(entry.fellAsleepAt().value(), this.model().sharedFellAsleepAt);
  }

  private getWokeUpTime(entry: FieldTree<SleepEntryModel>): string {
    return getChildTime(entry.wokeUpAt().value(), this.model().sharedWokeUpAt);
  }

  /** Awake babies with a Fell asleep time, and asleep babies with a Woke up time. */
  private getPickedEntries(): FieldTree<SleepEntryModel>[] {
    return [...this.sleepForm.children].filter((entry: FieldTree<SleepEntryModel>) => {
      const isAsleep: boolean = this.isAsleep(entry.childId().value());
      const hasFellAsleepTime: boolean = this.getFellAsleepTime(entry) !== '';
      const hasWokeUpTime: boolean = this.getWokeUpTime(entry) !== '';
      if (isAsleep) return hasWokeUpTime;
      return hasFellAsleepTime;
    });
  }

  /** The babies with a picked time; with none picked, every baby when they're all in one state. */
  private getEntriesToSave(): FieldTree<SleepEntryModel>[] {
    const pickedEntries: FieldTree<SleepEntryModel>[] = this.getPickedEntries();
    const isEveryBabyInOneState: boolean =
      this.awakeChildren().length === 0 || this.asleepChildren().length === 0;
    if (pickedEntries.length > 0) return pickedEntries;
    if (isEveryBabyInOneState) return [...this.sleepForm.children];
    return [];
  }

  /** The first shared Fell asleep picked opens the shared Woke up straight away. */
  protected openSharedWokeUpPicker(): void {
    const isSharedWokeUpEmpty: boolean = this.model().sharedWokeUpAt === '';
    if (isSharedWokeUpEmpty) {
      afterNextRender(() => this.sharedWokeUpPicker()?.open(), { injector: this.injector });
    }
  }

  // A shared time is used up by the first save that follows it.
  protected async saveSleep(entry: FieldTree<SleepEntryModel>): Promise<void> {
    const isFollowingSharedFellAsleep: boolean = entry.fellAsleepAt().value() === null;
    const isFollowingSharedWokeUp: boolean = entry.wokeUpAt().value() === null;
    const isSaved: boolean = await this.saveSleepForEntry(entry);
    if (isSaved && isFollowingSharedFellAsleep && !this.isAsleep(entry.childId().value())) {
      this.sleepForm.sharedFellAsleepAt().value.set('');
    }
    if (isSaved && isFollowingSharedWokeUp) this.sleepForm.sharedWokeUpAt().value.set('');
  }

  private async saveAllSleeps(): Promise<void> {
    for (const entry of this.getEntriesToSave()) {
      const isSaved: boolean = await this.saveSleepForEntry(entry);
      if (!isSaved) return;
    }
    this.sleepForm.sharedFellAsleepAt().value.set('');
    this.sleepForm.sharedWokeUpAt().value.set('');
  }

  private async saveSleepForEntry(entry: FieldTree<SleepEntryModel>): Promise<boolean> {
    const childId: string = entry.childId().value();
    const fellAsleepTime: string = this.getFellAsleepTime(entry);
    const wokeUpTime: string = this.getWokeUpTime(entry);
    let isSaved: boolean;
    if (this.isAsleep(childId)) {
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

  protected async removeSleep(child: ChildRow): Promise<void> {
    const isConfirmed: boolean = await this.confirmDialog.ask({
      header: `Remove ${child.name}'s sleep?`,
      message: 'This sleep is thrown away.',
      confirmText: 'Remove',
    });
    if (!isConfirmed) return;
    await this.sleepService.deleteRunningSleepForChild(child.id);
  }
}
