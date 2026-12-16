import {
  Component,
  computed,
  inject,
  output,
  OutputEmitterRef,
  Signal,
  signal,
  WritableSignal,
} from '@angular/core';
import {
  applyEach,
  FieldContext,
  FieldTree,
  form,
  FormRoot,
  PathKind,
  SchemaPathTree,
  validate,
} from '@angular/forms/signals';
import { IonButton } from '@ionic/angular/ion-button';
import { IonItem } from '@ionic/angular/ion-item';
import { IonLabel } from '@ionic/angular/ion-label';
import { getChildColors } from '../../core/child-display';
import { HouseholdService } from '../../core/household.service';
import { SleepService } from '../../core/sleep.service';
import { ChildRow } from '../../database/database-rows';
import { ChildCardGrid } from '../../shared/child-card-grid/child-card-grid';
import { SaveBar } from '../../shared/save-bar/save-bar';
import { SleepChildCard } from './sleep-child-card';
import { SleepEntryModel, SleepFormModel } from './sleep-form.model';

/**
 * Sleep: every child side by side. An awake baby can be put to sleep now, or have a sleep logged
 * after the fact (saved with Save); an asleep baby's card saves its picks right away.
 */
@Component({
  selector: 'app-sleep-form',
  imports: [ChildCardGrid, FormRoot, IonButton, IonItem, IonLabel, SaveBar, SleepChildCard],
  templateUrl: './sleep-form.html',
})
export class SleepForm {
  private readonly householdService: HouseholdService = inject(HouseholdService);
  protected readonly sleepService: SleepService = inject(SleepService);
  /** Emitted after a successful save (the sheet closes). */
  readonly saved: OutputEmitterRef<void> = output<void>();

  protected readonly getChildColors: typeof getChildColors = getChildColors;
  // Taken once when the sheet opens (Add is disabled until the household has loaded).
  protected readonly children: ChildRow[] = this.householdService.children();
  /** "Start Both" for twins, "Start All" for more. */
  protected readonly allChildrenWord: string = this.children.length === 2 ? 'Both' : 'All';
  protected readonly hasSeveralBabies: boolean = this.children.length > 1;

  protected readonly isEveryBabyAsleep: Signal<boolean> = computed(() =>
    this.children.every((child: ChildRow) => this.isAsleep(child.id)),
  );

  private readonly model: WritableSignal<SleepFormModel> = signal<SleepFormModel>({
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
        validate(entry, ({ value }: FieldContext<SleepEntryModel, PathKind.Item>) => {
          const { childId, fellAsleepAt, wokeUpAt }: SleepEntryModel = value();
          if (this.isAsleep(childId) || !wokeUpAt) return null;
          if (!fellAsleepAt) {
            return { kind: 'noFellAsleep', message: 'Set when they fell asleep' };
          }
          return Date.parse(wokeUpAt) <= Date.parse(fellAsleepAt)
            ? { kind: 'wokeUpBeforeFellAsleep', message: 'Woke up must be after Fell asleep' }
            : null;
        });
      });
      validate(path.children, ({ value }: FieldContext<SleepEntryModel[], PathKind.Child>) =>
        value().some(
          (entry: SleepEntryModel) =>
            !this.isAsleep(entry.childId) && (entry.fellAsleepAt !== '' || entry.wokeUpAt !== ''),
        )
          ? null
          : { kind: 'noTimeSet', message: 'Set a time for at least one baby' },
      );
    },
    { submission: { action: () => this.saveSleeps() } },
  );

  protected readonly saveBlockedMessage: Signal<string | null> = computed(
    () => this.sleepForm().errorSummary()[0]?.message ?? null,
  );

  private isAsleep(childId: string): boolean {
    return this.sleepService.getRunningSleepForChild(childId) !== null;
  }

  /**
   * Every baby asleep: they all wake up now. Otherwise each awake baby falls asleep, from their
   * picked Fell asleep time or now.
   */
  protected async toggleAllSleeps(): Promise<void> {
    const now: string = new Date().toISOString();
    if (this.isEveryBabyAsleep()) {
      const childIds: string[] = this.children.map((child: ChildRow) => child.id);
      await this.sleepService.setSleepsEndedAt(childIds, now);
      return;
    }
    for (const entry of this.sleepForm.children) {
      if (this.isAsleep(entry.childId().value())) continue;
      const fellAsleepAt: string = entry.fellAsleepAt().value() || now;
      if (!(await this.sleepService.saveSleeps([entry.childId().value()], fellAsleepAt, null)))
        return;
      entry.fellAsleepAt().value.set('');
      entry.wokeUpAt().value.set('');
    }
  }

  private async saveSleeps(): Promise<void> {
    for (const entry of this.model().children) {
      if (this.isAsleep(entry.childId) || !entry.fellAsleepAt) continue;
      // On failure the sheet stays open and shows sleepService.error in a toast.
      const isSaved: boolean = await this.sleepService.saveSleeps(
        [entry.childId],
        entry.fellAsleepAt,
        entry.wokeUpAt || null,
      );
      if (!isSaved) return;
    }
    this.saved.emit();
  }
}
