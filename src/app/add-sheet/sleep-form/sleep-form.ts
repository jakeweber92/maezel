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
import { getAllChildrenWord, getChildColors } from '../../core/child-display';
import { ClockService } from '../../core/clock.service';
import { HouseholdService } from '../../core/household.service';
import { SleepService } from '../../core/sleep.service';
import { toMinute } from '../../core/time';
import { ChildRow, SleepEntryRow } from '../../database/database-rows';
import { ChildCardGrid } from '../../shared/child-card-grid/child-card-grid';
import { ConfirmDialog } from '../../shared/confirm-dialog';
import { DateTimePicker } from '../../shared/controls/date-time-picker';
import { SleepChildCard } from './sleep-child-card';
import { SleepEntryModel, SleepFormModel } from './sleep-form.model';

/** A picked time, or now when none was picked. */
function getPickedTimeOrNow(pickedTime: string): string {
  if (pickedTime === '') return new Date().toISOString();
  return new Date(pickedTime).toISOString();
}

/**
 * Sleep: every child side by side. Picking a time only fills the form in: Start Sleep and End Sleep
 * save, at the baby's picked time, or now. Start Both and End Both use the time beside them.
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
  protected readonly allChildrenWord: string = getAllChildrenWord(this.children.length);
  protected readonly hasSeveralBabies: boolean = this.children.length > 1;

  protected readonly isAnyBabyAsleep: Signal<boolean> = computed(() =>
    this.children.some((child: ChildRow) => this.isAsleep(child.id)),
  );

  private readonly model: WritableSignal<SleepFormModel> = signal<SleepFormModel>({
    sharedFellAsleepAt: '',
    sharedWokeUpAt: '',
    children: this.children.map((child: ChildRow): SleepEntryModel => ({
      childId: child.id,
      fellAsleepAt: '',
      wokeUpAt: '',
    })),
  });

  protected readonly sleepForm: FieldTree<SleepFormModel> = form(
    this.model,
    (path: SchemaPathTree<SleepFormModel>) => {
      applyEach(path.children, (entry: SchemaPathTree<SleepEntryModel, PathKind.Item>) => {
        validate(entry, ({ value }: FieldContext<SleepEntryModel, PathKind.Item>) =>
          this.getWokeUpError(value().childId, value().wokeUpAt),
        );
      });
      // End Both: checked against every baby who's asleep.
      validate(path.sharedWokeUpAt, ({ value }: FieldContext<string, PathKind.Child>) => {
        for (const child of this.children) {
          const error: ValidationError | null = this.getWokeUpError(child.id, value());
          if (error) return error;
        }
        return null;
      });
    },
  );

  protected readonly sharedWokeUpError: Signal<string | null> = computed(
    () => this.sleepForm.sharedWokeUpAt().errors()[0]?.message ?? null,
  );

  /**
   * A sleep ends in a later minute than it started, so it never shows as 0m. Without a picked Woke
   * up time, it ends now: that waits for the next minute.
   */
  private getWokeUpError(childId: string, wokeUpAt: string): ValidationError | null {
    const runningSleep: SleepEntryRow | null = this.sleepService.getRunningSleepForChild(childId);
    if (
      runningSleep &&
      wokeUpAt &&
      toMinute(Date.parse(wokeUpAt)) <= toMinute(Date.parse(runningSleep.happened_at))
    ) {
      return { kind: 'wokeUpBeforeFellAsleep', message: 'Woke up must be after Fell asleep' };
    }
    if (
      runningSleep &&
      !wokeUpAt &&
      toMinute(this.clock.nowMs()) <= toMinute(Date.parse(runningSleep.happened_at))
    ) {
      return { kind: 'asleepUnderAMinute', message: 'End Sleep works once a minute has passed' };
    }
    return null;
  }

  private isAsleep(childId: string): boolean {
    return this.sleepService.getRunningSleepForChild(childId) !== null;
  }

  protected async startSleep(entry: FieldTree<SleepEntryModel>): Promise<void> {
    const fellAsleepAt: string = getPickedTimeOrNow(entry.fellAsleepAt().value());
    if (await this.sleepService.saveSleeps([entry.childId().value()], fellAsleepAt)) {
      entry.fellAsleepAt().value.set('');
    }
  }

  protected async endSleep(entry: FieldTree<SleepEntryModel>): Promise<void> {
    const wokeUpAt: string = getPickedTimeOrNow(entry.wokeUpAt().value());
    if (await this.sleepService.setSleepsEndedAt([entry.childId().value()], wokeUpAt)) {
      entry.wokeUpAt().value.set('');
    }
  }

  /** Any baby asleep: each asleep baby wakes up. Otherwise every baby falls asleep. */
  protected async toggleAllSleeps(): Promise<void> {
    if (this.isAnyBabyAsleep()) {
      await this.endAllSleeps();
      return;
    }
    await this.startAllSleeps();
  }

  private async startAllSleeps(): Promise<void> {
    const childIds: string[] = this.children.map((child: ChildRow) => child.id);
    const fellAsleepAt: string = getPickedTimeOrNow(this.sleepForm.sharedFellAsleepAt().value());
    if (await this.sleepService.saveSleeps(childIds, fellAsleepAt)) {
      this.sleepForm.sharedFellAsleepAt().value.set('');
    }
  }

  private async endAllSleeps(): Promise<void> {
    const childIds: string[] = this.children
      .map((child: ChildRow) => child.id)
      .filter((childId: string) => this.isAsleep(childId));
    const wokeUpAt: string = getPickedTimeOrNow(this.sleepForm.sharedWokeUpAt().value());
    if (await this.sleepService.setSleepsEndedAt(childIds, wokeUpAt)) {
      this.sleepForm.sharedWokeUpAt().value.set('');
    }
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
