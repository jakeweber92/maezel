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
} from '@angular/forms/signals';
import { IonButton } from '@ionic/angular/ion-button';
import { IonItem } from '@ionic/angular/ion-item';
import { IonLabel } from '@ionic/angular/ion-label';
import { IonList } from '@ionic/angular/ion-list';
import { getAllChildrenWord, getChildColors, joinNames } from '../../core/child-display';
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

/**
 * Sleep: every child side by side, with one shared Fell asleep or Woke up time that each baby
 * follows unless theirs is changed. Picking a time only fills the form in: Start Sleep and End Sleep
 * save, at the baby's time, or now.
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

  // A shared row shows for each state that two or more babies are in.
  protected readonly awakeChildren: Signal<ChildRow[]> = computed(() =>
    this.children.filter((child: ChildRow) => !this.isAsleep(child.id)),
  );
  protected readonly asleepChildren: Signal<ChildRow[]> = computed(() =>
    this.children.filter((child: ChildRow) => this.isAsleep(child.id)),
  );
  protected readonly startSleepsLabel: Signal<string> = computed(
    () => `Start ${this.getGroupName(this.awakeChildren())}`,
  );
  protected readonly endSleepsLabel: Signal<string> = computed(
    () => `End ${this.getGroupName(this.asleepChildren())}`,
  );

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
        // A sleep ends in a later minute than it started, so it never shows as 0m. Without a picked
        // Woke up time, End Sleep ends it now: that waits for the next minute.
        validate(entry, ({ value, valueOf }: FieldContext<SleepEntryModel, PathKind.Item>) => {
          const runningSleep: SleepEntryRow | null = this.sleepService.getRunningSleepForChild(
            value().childId,
          );
          const wokeUpAt: string = getChildTime(value().wokeUpAt, valueOf(path.sharedWokeUpAt));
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
            return {
              kind: 'asleepUnderAMinute',
              message: 'End Sleep works once a minute has passed',
            };
          }
          return null;
        });
      });
    },
  );

  /** "Both" or "All" when it's every baby, otherwise their names. */
  private getGroupName(children: ChildRow[]): string {
    if (children.length === this.children.length) return getAllChildrenWord(children.length);
    return joinNames(children.map((child: ChildRow) => child.name));
  }

  private isAsleep(childId: string): boolean {
    return this.sleepService.getRunningSleepForChild(childId) !== null;
  }

  // A shared time is used up by the first start (or end) that follows it.
  protected async startSleep(entry: FieldTree<SleepEntryModel>): Promise<void> {
    if (await this.saveSleepStart(entry)) this.sleepForm.sharedFellAsleepAt().value.set('');
  }

  protected async endSleep(entry: FieldTree<SleepEntryModel>): Promise<void> {
    if (await this.saveSleepEnd(entry)) this.sleepForm.sharedWokeUpAt().value.set('');
  }

  protected async startAwakeSleeps(): Promise<void> {
    for (const entry of this.sleepForm.children) {
      if (this.isAsleep(entry.childId().value())) continue;
      const isSaved: boolean = await this.saveSleepStart(entry);
      if (!isSaved) return;
    }
    this.sleepForm.sharedFellAsleepAt().value.set('');
  }

  /** A baby whose Woke up time doesn't fit stays asleep. */
  protected async endAsleepSleeps(): Promise<void> {
    for (const entry of this.sleepForm.children) {
      const canEndSleep: boolean = this.isAsleep(entry.childId().value()) && entry().valid();
      if (!canEndSleep) continue;
      const isSaved: boolean = await this.saveSleepEnd(entry);
      if (!isSaved) return;
    }
    this.sleepForm.sharedWokeUpAt().value.set('');
  }

  private async saveSleepStart(entry: FieldTree<SleepEntryModel>): Promise<boolean> {
    const fellAsleepAt: string = getPickedTimeOrNow(
      getChildTime(entry.fellAsleepAt().value(), this.model().sharedFellAsleepAt),
    );
    const isSaved: boolean = await this.sleepService.saveSleeps(
      [entry.childId().value()],
      fellAsleepAt,
    );
    if (isSaved) entry.fellAsleepAt().value.set(null);
    return isSaved;
  }

  private async saveSleepEnd(entry: FieldTree<SleepEntryModel>): Promise<boolean> {
    const wokeUpAt: string = getPickedTimeOrNow(
      getChildTime(entry.wokeUpAt().value(), this.model().sharedWokeUpAt),
    );
    const isSaved: boolean = await this.sleepService.setSleepsEndedAt(
      [entry.childId().value()],
      wokeUpAt,
    );
    if (isSaved) entry.wokeUpAt().value.set(null);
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
