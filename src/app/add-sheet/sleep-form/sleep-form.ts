import { Component, computed, inject, Signal, signal, WritableSignal } from '@angular/core';
import {
  applyEach,
  FieldContext,
  FieldTree,
  form,
  PathKind,
  SchemaPathTree,
  validate,
} from '@angular/forms/signals';
import { IonButton } from '@ionic/angular/ion-button';
import { IonItem } from '@ionic/angular/ion-item';
import { IonLabel } from '@ionic/angular/ion-label';
import { getChildColors } from '../../core/child-display';
import { ClockService } from '../../core/clock.service';
import { HouseholdService } from '../../core/household.service';
import { SleepService } from '../../core/sleep.service';
import { toMinute } from '../../core/time';
import { ChildRow, SleepEntryRow } from '../../database/database-rows';
import { ChildCardGrid } from '../../shared/child-card-grid/child-card-grid';
import { SleepChildCard } from './sleep-child-card';
import { SleepEntryModel, SleepFormModel } from './sleep-form.model';

/**
 * Sleep: every child side by side. Starting a sleep saves right away (Start Sleep, or picking when
 * they fell asleep); ending one takes End Sleep, at the picked Woke up time or now.
 */
@Component({
  selector: 'app-sleep-form',
  imports: [ChildCardGrid, IonButton, IonItem, IonLabel, SleepChildCard],
  templateUrl: './sleep-form.html',
})
export class SleepForm {
  private readonly householdService: HouseholdService = inject(HouseholdService);
  protected readonly sleepService: SleepService = inject(SleepService);
  private readonly clock: ClockService = inject(ClockService);

  protected readonly getChildColors: typeof getChildColors = getChildColors;
  // Taken once when the sheet opens (Add is disabled until the household has loaded).
  protected readonly children: ChildRow[] = this.householdService.children();
  /** "Start Both" for twins, "Start All" for more. */
  protected readonly allChildrenWord: string = this.children.length === 2 ? 'Both' : 'All';
  protected readonly hasSeveralBabies: boolean = this.children.length > 1;

  protected readonly isEveryBabyAsleep: Signal<boolean> = computed(() =>
    this.children.every(
      (child: ChildRow) => this.sleepService.getRunningSleepForChild(child.id) !== null,
    ),
  );

  private readonly model: WritableSignal<SleepFormModel> = signal<SleepFormModel>({
    children: this.children.map((child: ChildRow): SleepEntryModel => ({
      childId: child.id,
      wokeUpAt: '',
    })),
  });

  protected readonly sleepForm: FieldTree<SleepFormModel> = form(
    this.model,
    (path: SchemaPathTree<SleepFormModel>) => {
      applyEach(path.children, (entry: SchemaPathTree<SleepEntryModel, PathKind.Item>) => {
        // A sleep ends in a later minute than it started, so it never shows as 0m. Without a picked
        // Woke up time, End Sleep ends it now: that waits for the next minute.
        validate(entry, ({ value }: FieldContext<SleepEntryModel, PathKind.Item>) => {
          const { childId, wokeUpAt }: SleepEntryModel = value();
          const runningSleep: SleepEntryRow | null =
            this.sleepService.getRunningSleepForChild(childId);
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

  /** Every baby asleep: each ends at their picked Woke up time or now. Otherwise the awake ones fall asleep now. */
  protected async toggleAllSleeps(): Promise<void> {
    const now: string = new Date().toISOString();
    if (!this.isEveryBabyAsleep()) {
      const awakeChildIds: string[] = this.children
        .map((child: ChildRow) => child.id)
        .filter((childId: string) => this.sleepService.getRunningSleepForChild(childId) === null);
      await this.sleepService.saveSleeps(awakeChildIds, now);
      return;
    }
    for (const entry of this.sleepForm.children) {
      if (entry().invalid()) continue;
      const wokeUpAt: string = entry.wokeUpAt().value() || now;
      if (!(await this.sleepService.setSleepsEndedAt([entry.childId().value()], wokeUpAt))) return;
      entry.wokeUpAt().value.set('');
    }
  }
}
