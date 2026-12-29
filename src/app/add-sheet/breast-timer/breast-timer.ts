import { Component, computed, inject, output, OutputEmitterRef, Signal } from '@angular/core';
import { IonButton } from '@ionic/angular/ion-button';
import { IonItem } from '@ionic/angular/ion-item';
import { IonLabel } from '@ionic/angular/ion-label';
import {
  BreastfeedService,
  getBreastfeedMinutes,
  isStopwatchCounting,
  MAX_BREASTFEED_MINUTES,
} from '../../core/breastfeed.service';
import {
  ChildColors,
  getAllChildrenWord,
  getChildColorsInHousehold,
} from '../../core/child-display';
import { ClockService } from '../../core/clock.service';
import { HouseholdService } from '../../core/household.service';
import { UnsavedBreastfeed } from '../../core/models';
import { ChildRow, RunningBreastfeedRow } from '../../database/database-rows';
import { ChildCardGrid } from '../../shared/child-card-grid/child-card-grid';
import { ConfirmDialog } from '../../shared/confirm-dialog';
import { SaveBar } from '../../shared/save-bar/save-bar';
import { BreastTimerChildCard } from './breast-timer-child-card';

/**
 * The feeds going (the Breastfeeding banner, or a Start on the Breast tab): every baby's stopwatch,
 * shared live by both phones, so a second baby can start while the first feeds. Every tap is saved
 * right away; there's nothing typed to keep, so it isn't a form. Done & Save ends every feed going,
 * and Discard throws them away.
 */
@Component({
  selector: 'app-breast-timer',
  imports: [BreastTimerChildCard, ChildCardGrid, IonButton, IonItem, IonLabel, SaveBar],
  templateUrl: './breast-timer.html',
})
export class BreastTimer {
  private readonly householdService: HouseholdService = inject(HouseholdService);
  protected readonly breastfeedService: BreastfeedService = inject(BreastfeedService);
  private readonly confirmDialog: ConfirmDialog = inject(ConfirmDialog);
  private readonly clock: ClockService = inject(ClockService);
  readonly saved: OutputEmitterRef<void> = output<void>();
  readonly breastfeedDiscarded: OutputEmitterRef<void> = output<void>();

  // Taken once when the sheet opens (Add is disabled until the household has loaded).
  protected readonly children: ChildRow[] = this.householdService.children();
  protected readonly allChildrenWord: string = getAllChildrenWord(this.children.length);
  protected readonly hasSeveralBabies: boolean = this.children.length > 1;
  /** Four babies sit two by two, with no room for the circles. */
  protected readonly hasStopwatchCircles: boolean = this.children.length < 4;

  protected readonly hasRunningBreastfeed: Signal<boolean> = computed(
    () => this.breastfeedService.runningBreastfeeds().length > 0,
  );
  protected readonly startAllLabel: Signal<string> = computed(() => {
    const isAnyCounting: boolean = this.breastfeedService
      .runningBreastfeeds()
      .some(isStopwatchCounting);
    if (isAnyCounting) return `Pause ${this.allChildrenWord}`;
    return `Start ${this.allChildrenWord}`;
  });

  /** Why Done & Save can't save yet, or null. */
  protected readonly finishBlockedMessage: Signal<string | null> = computed(() => {
    const runningBreastfeeds: RunningBreastfeedRow[] = this.breastfeedService.runningBreastfeeds();
    const tooLongBreastfeed: RunningBreastfeedRow | undefined = runningBreastfeeds.find(
      (runningBreastfeed: RunningBreastfeedRow) =>
        this.getRunningMinutes(runningBreastfeed) > MAX_BREASTFEED_MINUTES,
    );
    const isEveryFeedUnderAMinute: boolean = runningBreastfeeds.every(
      (runningBreastfeed: RunningBreastfeedRow) => this.getRunningMinutes(runningBreastfeed) === 0,
    );
    if (!this.hasRunningBreastfeed()) return 'Start a timer';
    if (tooLongBreastfeed) {
      return this.breastfeedService.getTooLongMessage(tooLongBreastfeed.breastfeeds.child_id);
    }
    if (isEveryFeedUnderAMinute) return "Feeds under a minute aren't saved.";
    return null;
  });

  protected getChildColors(child: ChildRow): ChildColors {
    return getChildColorsInHousehold(child, this.householdService.children());
  }

  protected getRunningBreastfeed(childId: string): RunningBreastfeedRow | null {
    return this.breastfeedService.getRunningBreastfeedForChild(childId);
  }

  /** The baby's feed is over the limit, so Done & Save can't save it. */
  protected getTooLongMessage(childId: string): string | null {
    const runningBreastfeed: RunningBreastfeedRow | null = this.getRunningBreastfeed(childId);
    const isTooLong: boolean =
      runningBreastfeed !== null &&
      this.getRunningMinutes(runningBreastfeed) > MAX_BREASTFEED_MINUTES;
    if (isTooLong) return this.breastfeedService.getTooLongMessage(childId);
    return null;
  }

  /** How long a feed going would be saved as, now. */
  private getRunningMinutes(runningBreastfeed: RunningBreastfeedRow): number {
    return getBreastfeedMinutes(
      runningBreastfeed.happened_at,
      runningBreastfeed.breastfeeds,
      this.clock.nowMs(),
    );
  }

  /** Start, Pause or Resume on one baby's stopwatch. */
  protected async toggleStopwatch(child: ChildRow): Promise<void> {
    await this.breastfeedService.toggleStopwatch(getStartNow(child));
  }

  /** Start Both or Pause Both: if any feed going is counting, they all pause; otherwise all go. */
  protected async toggleAllStopwatches(): Promise<void> {
    await this.breastfeedService.toggleAllStopwatches(
      this.breastfeedService.runningBreastfeeds(),
      this.children.map(getStartNow),
    );
  }

  /** Done & Save. The form is plain HTML, so the browser's own submit is stopped. */
  protected async finishBreastfeeds(event: Event): Promise<void> {
    event.preventDefault();
    const runningBreastfeedIds: string[] = this.breastfeedService
      .runningBreastfeeds()
      .map((runningBreastfeed: RunningBreastfeedRow) => runningBreastfeed.id);
    if (await this.breastfeedService.finishBreastfeeds(runningBreastfeedIds)) this.saved.emit();
  }

  protected async removeBreastfeed(child: ChildRow): Promise<void> {
    const runningBreastfeed: RunningBreastfeedRow | null = this.getRunningBreastfeed(child.id);
    if (!runningBreastfeed) return;
    const isConfirmed: boolean = await this.confirmDialog.ask({
      header: `Remove ${child.name}'s timer?`,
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
    const runningBreastfeedIds: string[] = this.breastfeedService
      .runningBreastfeeds()
      .map((runningBreastfeed: RunningBreastfeedRow) => runningBreastfeed.id);
    if (await this.breastfeedService.deleteBreastfeeds(runningBreastfeedIds)) {
      this.breastfeedDiscarded.emit();
    }
  }
}

/** A Start with nothing picked: the stopwatch starts now, at 0:00. */
function getStartNow(child: ChildRow): UnsavedBreastfeed {
  return { childId: child.id, unsavedStartedAt: null, unsavedMinutes: 0 };
}
