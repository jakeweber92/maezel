import { Component, computed, inject, Signal, signal, WritableSignal } from '@angular/core';
import {
  applyEach,
  FieldContext,
  FieldTree,
  form,
  FormField,
  PathKind,
  SchemaPathTree,
  validate,
  ValidationError,
} from '@angular/forms/signals';
import { IonButton } from '@ionic/angular/ion-button';
import { IonItem } from '@ionic/angular/ion-item';
import { IonLabel } from '@ionic/angular/ion-label';
import { IonList } from '@ionic/angular/ion-list';
import { getChildColors, joinNames } from '../../core/child-display';
import { ClockService } from '../../core/clock.service';
import { HouseholdService } from '../../core/household.service';
import { SleepService } from '../../core/sleep.service';
import { toMinute } from '../../core/time';
import { ChildRow, SleepEntryRow } from '../../database/database-rows';
import { ChildCardGrid } from '../../shared/child-card-grid/child-card-grid';
import { ConfirmDialog } from '../../shared/confirm-dialog';
import { getChildTime } from '../../shared/controls/child-date-time-picker';
import { DateTimePicker } from '../../shared/controls/date-time-picker';
import { SleepChildCard } from './sleep-child-card';
import { SleepEntryModel, SleepFormModel } from './sleep-form.model';

/** A picked time, or now when none was picked. */
function getPickedTimeOrNow(pickedTime: string): string {
  if (pickedTime === '') return new Date().toISOString();
  return new Date(pickedTime).toISOString();
}

function getAllBabiesLabel(action: string, children: ChildRow[], hasTwoBabies: boolean): string {
  if (hasTwoBabies) return `${action} Both`;
  return `${action} ${joinNames(children.map((child: ChildRow) => child.name))}`;
}

/**
 * The sleep timer: every child side by side. Start Sleep starts an awake baby's sleep, and End
 * Sleep ends an asleep baby's, each right away, at the time picked above it (now, when none is
 * picked). Start Both / End Both do every baby awake or asleep, at the shared times. A sleep that
 * already happened goes on Past sleep.
 */
@Component({
  selector: 'app-sleep-form',
  imports: [
    ChildCardGrid,
    DateTimePicker,
    FormField,
    IonButton,
    IonItem,
    IonLabel,
    IonList,
    SleepChildCard,
  ],
  templateUrl: './sleep-form.html',
})
export class SleepForm {
  private readonly householdService: HouseholdService = inject(HouseholdService);
  protected readonly sleepService: SleepService = inject(SleepService);
  private readonly confirmDialog: ConfirmDialog = inject(ConfirmDialog);
  private readonly clock: ClockService = inject(ClockService);

  protected readonly getChildColors: typeof getChildColors = getChildColors;
  // Taken once when the sheet opens (Add is disabled until the household has loaded).
  protected readonly children: ChildRow[] = this.householdService.children();

  protected readonly awakeChildren: Signal<ChildRow[]> = computed(() =>
    this.children.filter((child: ChildRow) => !this.isAsleep(child.id)),
  );
  protected readonly asleepChildren: Signal<ChildRow[]> = computed(() =>
    this.children.filter((child: ChildRow) => this.isAsleep(child.id)),
  );
  /** The shared Fell asleep and Start Both: for two or more babies awake. */
  protected readonly hasSeveralAwakeBabies: Signal<boolean> = computed(
    () => this.awakeChildren().length > 1,
  );
  /** The shared Woke up and End Both: for two or more babies asleep. */
  protected readonly hasSeveralAsleepBabies: Signal<boolean> = computed(
    () => this.asleepChildren().length > 1,
  );
  /**
   * Two babies: Start Both / End Both, stretched out on their own line under the shared time. More:
   * the button names the babies, beside the time.
   */
  protected readonly hasTwoBabies: boolean = this.children.length === 2;
  /** "Start Both", or "Start Baby B and Baby C": the babies awake, whose sleeps it starts. */
  protected readonly startAllLabel: Signal<string> = computed(() =>
    getAllBabiesLabel('Start', this.awakeChildren(), this.hasTwoBabies),
  );
  /** "End Both", or "End Baby A and Baby D": the babies asleep, whose sleeps it ends. */
  protected readonly endAllLabel: Signal<string> = computed(() =>
    getAllBabiesLabel('End', this.asleepChildren(), this.hasTwoBabies),
  );

  /** What's picked and not saved yet: the times Start Sleep and End Sleep use. */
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
      // Each baby's sleep.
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
  );

  /** Start Both is off while any awake baby's sleep can't start (e.g. an overlap). */
  protected readonly isStartAllBlocked: Signal<boolean> = computed(() =>
    this.isAnyCardInvalid(this.awakeChildren()),
  );
  /** End Both is off while any asleep baby's sleep can't end yet. */
  protected readonly isEndAllBlocked: Signal<boolean> = computed(() =>
    this.isAnyCardInvalid(this.asleepChildren()),
  );

  /**
   * Starting: the sleep can't overlap the baby's last one. Ending: a sleep ends in a later minute
   * than it started, so it never shows as 0m; ending now waits for the next minute.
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
    const lastSleepEndedAt: string | null = lastFinishedSleep?.sleeps.ended_at ?? null;
    const fellAsleepMs: number = Date.parse(
      getPickedTimeOrNow(getChildTime(entry.fellAsleepAt, sharedFellAsleepAt)),
    );
    const wokeUpAt: string = getChildTime(entry.wokeUpAt, sharedWokeUpAt);
    const isWokeUpPicked: boolean = wokeUpAt !== '';
    const wokeUpMs: number = Date.parse(getPickedTimeOrNow(wokeUpAt));

    const isStartingBeforeLastSleepEnded: boolean =
      runningSleep === null &&
      lastSleepEndedAt !== null &&
      fellAsleepMs < Date.parse(lastSleepEndedAt);
    const isEndingTooSoon: boolean =
      runningSleep !== null && toMinute(wokeUpMs) <= toMinute(Date.parse(runningSleep.happened_at));

    if (isStartingBeforeLastSleepEnded) {
      return { kind: 'overlapsSleep', message: 'Overlaps an existing sleep' };
    }
    if (isEndingTooSoon && isWokeUpPicked) {
      return { kind: 'wokeUpBeforeFellAsleep', message: 'Woke up must be after Fell asleep' };
    }
    if (isEndingTooSoon) {
      return { kind: 'endingTooSoon', message: 'End Sleep works once a minute has passed' };
    }
    return null;
  }

  private isAsleep(childId: string): boolean {
    return this.sleepService.getRunningSleepForChild(childId) !== null;
  }

  private getEntry(childId: string): FieldTree<SleepEntryModel> {
    const index: number = this.children.findIndex((child: ChildRow) => child.id === childId);
    return this.sleepForm.children[index];
  }

  private isAnyCardInvalid(children: ChildRow[]): boolean {
    return children.some((child: ChildRow) => this.getEntry(child.id)().invalid());
  }

  /** Start Sleep or End Sleep, by whether the baby is asleep. */
  protected async toggleSleep(entry: FieldTree<SleepEntryModel>): Promise<void> {
    if (this.isAsleep(entry.childId().value())) {
      await this.endSleeps([entry]);
      return;
    }
    await this.startSleeps([entry]);
  }

  /** Start Both: a shared Fell asleep is used up by it. */
  protected async startAllSleeps(): Promise<void> {
    const isStarted: boolean = await this.startSleeps(
      this.awakeChildren().map((child: ChildRow) => this.getEntry(child.id)),
    );
    if (isStarted) this.sleepForm.sharedFellAsleepAt().value.set('');
  }

  /** End Both: a shared Woke up is used up by it. */
  protected async endAllSleeps(): Promise<void> {
    const isEnded: boolean = await this.endSleeps(
      this.asleepChildren().map((child: ChildRow) => this.getEntry(child.id)),
    );
    if (isEnded) this.sleepForm.sharedWokeUpAt().value.set('');
  }

  /** Each baby's sleep starts at their Fell asleep (now, with none picked). */
  private async startSleeps(entries: FieldTree<SleepEntryModel>[]): Promise<boolean> {
    for (const entry of entries) {
      const fellAsleepAt: string = getChildTime(
        entry.fellAsleepAt().value(),
        this.model().sharedFellAsleepAt,
      );
      const isStarted: boolean = await this.sleepService.saveSleeps(
        [entry.childId().value()],
        getPickedTimeOrNow(fellAsleepAt),
        null,
      );
      if (!isStarted) return false;
      entry.fellAsleepAt().value.set(null);
    }
    return true;
  }

  /** Each baby's sleep ends at their Woke up (now, with none picked). */
  private async endSleeps(entries: FieldTree<SleepEntryModel>[]): Promise<boolean> {
    for (const entry of entries) {
      const wokeUpAt: string = getChildTime(entry.wokeUpAt().value(), this.model().sharedWokeUpAt);
      const isEnded: boolean = await this.sleepService.setSleepsEndedAt(
        [entry.childId().value()],
        getPickedTimeOrNow(wokeUpAt),
      );
      if (!isEnded) return false;
      entry.wokeUpAt().value.set(null);
    }
    return true;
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
