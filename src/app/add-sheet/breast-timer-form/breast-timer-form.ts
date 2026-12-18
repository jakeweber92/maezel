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
  max,
  PathKind,
  SchemaPathTree,
  validate,
} from '@angular/forms/signals';
import { IonButton } from '@ionic/angular/ion-button';
import { IonItem } from '@ionic/angular/ion-item';
import { IonLabel } from '@ionic/angular/ion-label';
import {
  BreastfeedService,
  getBreastfeedMinutes,
  getMaxBreastfeedMinutes,
  MAX_BREASTFEED_MINUTES,
} from '../../core/breastfeed.service';
import { getChildColors } from '../../core/child-display';
import { ClockService } from '../../core/clock.service';
import { ChildRow, RunningBreastfeedRow } from '../../database/database-rows';
import { HouseholdService } from '../../core/household.service';
import { UnsavedBreastfeed } from '../../core/models';
import { ChildCardGrid } from '../../shared/child-card-grid/child-card-grid';
import { ConfirmDialog } from '../../shared/confirm-dialog';
import { SaveBar } from '../../shared/save-bar/save-bar';
import { BreastTimerChildCard } from './breast-timer-child-card';
import { BreastTimerFormModel } from './breast-timer-form.model';

@Component({
  selector: 'app-breast-timer-form',
  imports: [BreastTimerChildCard, ChildCardGrid, FormRoot, IonButton, SaveBar, IonItem, IonLabel],
  templateUrl: './breast-timer-form.html',
})
export class BreastTimerForm {
  private readonly householdService: HouseholdService = inject(HouseholdService);
  protected readonly breastfeedService: BreastfeedService = inject(BreastfeedService);
  private readonly confirmDialog: ConfirmDialog = inject(ConfirmDialog);
  private readonly clock: ClockService = inject(ClockService);
  readonly saved: OutputEmitterRef<void> = output<void>();
  readonly breastfeedDiscarded: OutputEmitterRef<void> = output<void>();

  protected readonly getChildColors: typeof getChildColors = getChildColors;

  // Taken once when the sheet opens (Add is disabled until the household has loaded).
  protected readonly children: ChildRow[] = this.householdService.children();
  /** "Start both" for twins, "Start all" for more. */
  protected readonly allChildrenWord: string = this.children.length === 2 ? 'Both' : 'All';
  protected readonly hasSeveralBabies: boolean = this.children.length > 1;
  /** Four babies sit two by two, with no room for the circles. */
  protected readonly hasStopwatchCircles: boolean = this.children.length < 4;

  private readonly model: WritableSignal<BreastTimerFormModel> = signal<BreastTimerFormModel>({
    children: this.children.map((child: ChildRow): UnsavedBreastfeed => ({
      childId: child.id,
      unsavedStartedAt: null,
      unsavedMinutes: 0,
    })),
  });

  protected readonly timerForm: FieldTree<BreastTimerFormModel> = form(
    this.model,
    (path: SchemaPathTree<BreastTimerFormModel>) => {
      applyEach(path.children, (entry: SchemaPathTree<UnsavedBreastfeed, PathKind.Item>) => {
        max(entry.unsavedMinutes, ({ valueOf }: FieldContext<number, PathKind.Child>) =>
          getMaxBreastfeedMinutes(valueOf(entry.unsavedStartedAt), this.clock.nowMs()),
        );
        validate(entry, ({ value }: FieldContext<UnsavedBreastfeed, PathKind.Item>) => {
          if (this.getRunningMinutes(value().childId) > MAX_BREASTFEED_MINUTES) {
            return {
              kind: 'tooLong',
              message: this.breastfeedService.getTooLongMessage(value().childId),
            };
          }
          return null;
        });
      });
      validate(path.children, ({ value }: FieldContext<UnsavedBreastfeed[], PathKind.Child>) => {
        const hasPickedMinutes: boolean = value().some(
          (entry: UnsavedBreastfeed) => entry.unsavedMinutes > 0,
        );
        if (!this.breastfeedService.hasRunningBreastfeed() && !hasPickedMinutes) {
          return { kind: 'nothingToSave', message: 'Start a timer or pick how long' };
        }
        return null;
      });
      validate(path.children, ({ value }: FieldContext<UnsavedBreastfeed[], PathKind.Child>) => {
        const hasPickedMinutes: boolean = value().some(
          (entry: UnsavedBreastfeed) => entry.unsavedMinutes > 0,
        );
        const isEveryRunningFeedUnderAMinute: boolean =
          this.breastfeedService.hasRunningBreastfeed() &&
          this.breastfeedService
            .runningBreastfeeds()
            .every(
              (runningBreastfeed: RunningBreastfeedRow) =>
                this.getRunningMinutes(runningBreastfeed.breastfeeds.child_id) === 0,
            );
        if (isEveryRunningFeedUnderAMinute && !hasPickedMinutes) {
          return { kind: 'underAMinute', message: "Feeds under a minute aren't saved." };
        }
        return null;
      });
    },
    { submission: { action: () => this.saveFinishedBreastfeeds() } },
  );

  protected readonly saveBlockedMessage: Signal<string | null> = computed(
    () => this.timerForm().errorSummary()[0]?.message ?? null,
  );

  /** How long this child's running feed would be saved as, now (0 with none running). */
  private getRunningMinutes(childId: string): number {
    const runningBreastfeed: RunningBreastfeedRow | null =
      this.breastfeedService.getRunningBreastfeedForChild(childId);
    if (!runningBreastfeed) return 0;
    return getBreastfeedMinutes(
      runningBreastfeed.happened_at,
      runningBreastfeed.breastfeeds,
      this.clock.nowMs(),
    );
  }

  protected async toggleStopwatch(entry: FieldTree<UnsavedBreastfeed>): Promise<void> {
    const isStarting: boolean = !this.breastfeedService.getRunningBreastfeedForChild(
      entry.childId().value(),
    );
    const isSaved: boolean = await this.breastfeedService.toggleStopwatch(entry().value());
    if (isSaved && isStarting) this.clearPicks(entry);
  }

  protected async toggleAllStopwatches(): Promise<void> {
    const isStarting: boolean = !this.breastfeedService.isAnyStopwatchCounting();
    const isSaved: boolean = await this.breastfeedService.toggleAllStopwatches(
      this.model().children,
    );
    if (!isSaved || !isStarting) return;
    for (const entry of this.timerForm.children) {
      this.clearPicks(entry);
    }
  }

  /**
   * Done & save ends every feed. But if a baby is still feeding while another was added after the
   * fact (never started, how long picked), it asks first: save just the added ones and keep the
   * feeding ones going, or finish everyone.
   */
  private async saveFinishedBreastfeeds(): Promise<void> {
    const unsavedBreastfeeds: UnsavedBreastfeed[] = this.model().children;
    const feedingNames: string[] = this.getNames(
      unsavedBreastfeeds.filter((unsavedBreastfeed: UnsavedBreastfeed) =>
        this.breastfeedService.isStopwatchCountingForChild(unsavedBreastfeed.childId),
      ),
    );
    const addedNames: string[] = this.getNames(
      unsavedBreastfeeds.filter(
        (unsavedBreastfeed: UnsavedBreastfeed) =>
          unsavedBreastfeed.unsavedMinutes > 0 &&
          !this.breastfeedService.getRunningBreastfeedForChild(unsavedBreastfeed.childId),
      ),
    );
    if (feedingNames.length && addedNames.length) {
      const saveAddedChoice: string = `Save ${addedNames.join(' and ')}`;
      const choice: string | null = await this.confirmDialog.askChoice({
        header: `${feedingNames.join(' and ')} still feeding`,
        message: `Save ${addedNames.join(' and ')} now and keep the timer going, or finish everyone?`,
        choices: [saveAddedChoice, `Finish ${this.allChildrenWord}`],
      });
      if (!choice) return;
      if (choice === saveAddedChoice) {
        if (await this.breastfeedService.saveUnstartedBreastfeeds(unsavedBreastfeeds)) {
          for (const entry of this.timerForm.children) {
            if (!this.breastfeedService.getRunningBreastfeedForChild(entry.childId().value())) {
              this.clearPicks(entry);
            }
          }
        }
        return;
      }
    }
    const isSaved: boolean =
      await this.breastfeedService.saveFinishedBreastfeeds(unsavedBreastfeeds);
    if (isSaved) this.saved.emit();
  }

  private getNames(unsavedBreastfeeds: UnsavedBreastfeed[]): string[] {
    return unsavedBreastfeeds.map(
      (unsavedBreastfeed: UnsavedBreastfeed) =>
        this.children.find((child: ChildRow) => child.id === unsavedBreastfeed.childId)?.name ?? '',
    );
  }

  protected async removeChild(entry: FieldTree<UnsavedBreastfeed>): Promise<void> {
    const childId: string = entry.childId().value();
    if (!this.breastfeedService.getRunningBreastfeedForChild(childId)) {
      this.clearPicks(entry);
      return;
    }
    const name: string = this.children.find((child: ChildRow) => child.id === childId)?.name ?? '';
    const isConfirmed: boolean = await this.confirmDialog.ask({
      header: `Remove ${name}'s timer?`,
      message: 'Their time in this feed is thrown away.',
      confirmText: 'Remove',
    });
    if (!isConfirmed) return;
    await this.breastfeedService.deleteRunningBreastfeedForChild(childId);
  }

  protected async discardRunningBreastfeeds(): Promise<void> {
    const isConfirmed: boolean = await this.confirmDialog.ask({
      header: 'Discard this feed?',
      message: "The timer is thrown away and nothing is saved. This can't be undone.",
      confirmText: 'Discard',
    });
    if (!isConfirmed) return;
    if (await this.breastfeedService.deleteRunningBreastfeeds()) this.breastfeedDiscarded.emit();
  }

  private clearPicks(entry: FieldTree<UnsavedBreastfeed>): void {
    entry.unsavedStartedAt().value.set(null);
    entry.unsavedMinutes().value.set(0);
  }
}
