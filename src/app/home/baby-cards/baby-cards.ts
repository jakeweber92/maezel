import { Component, computed, inject, Signal } from '@angular/core';
import { AccountSettingsService } from '../../core/account-settings.service';
import { ClockService } from '../../core/clock.service';
import { TimelineService } from '../../core/timeline.service';
import { HouseholdService } from '../../core/household.service';
import { SleepService } from '../../core/sleep.service';
import { getChildColors } from '../../core/child-display';
import { formatTimeSince } from '../../core/time';
import {
  BabyCardSettingsRow,
  ChildRow,
  SleepEntryRow,
  TimelineEntryRow,
} from '../../database/database-rows';
import { BabyCard, BabyCardLine } from './baby-cards.model';
import { ChildCardGrid } from '../../shared/child-card-grid/child-card-grid';
import { IonCard } from '@ionic/angular/ion-card';
import { IonCardContent } from '@ionic/angular/ion-card-content';
import { IonCardHeader } from '@ionic/angular/ion-card-header';
import { IonCardTitle } from '@ionic/angular/ion-card-title';

/**
 * One card per child, under their name: how long ago they were fed, had a wet diaper and had a
 * dirty one ("Since last: Feed  1h 5m"), and whether they're asleep or awake and for how long.
 * The exact times and amounts are in the timeline under the cards.
 * Each parent picks which of these their cards show (Profile → Baby cards); with none picked,
 * there are no cards.
 */
@Component({
  selector: 'app-baby-cards',
  imports: [ChildCardGrid, IonCard, IonCardContent, IonCardHeader, IonCardTitle],
  // Ionic's card, the baby's name as its title. The colored top edge is the baby's color.
  templateUrl: './baby-cards.html',
})
export class BabyCards {
  private readonly accountSettingsService: AccountSettingsService = inject(AccountSettingsService);
  private readonly householdService: HouseholdService = inject(HouseholdService);
  private readonly timelineService: TimelineService = inject(TimelineService);
  private readonly sleepService: SleepService = inject(SleepService);
  private readonly clock: ClockService = inject(ClockService);

  protected readonly isShowingAnyLine: Signal<boolean> = computed(() =>
    Object.values(this.accountSettingsService.babyCardSettings()).some(
      (isShown: boolean) => isShown,
    ),
  );

  protected readonly cards: Signal<BabyCard[]> = computed<BabyCard[]>(() => {
    const nowMs: number = this.clock.nowMs();
    const settings: BabyCardSettingsRow = this.accountSettingsService.babyCardSettings();
    return this.householdService.children().map((child: ChildRow, index: number): BabyCard => {
      const lines: BabyCardLine[] = [];
      if (settings.shows_last_feed_on_cards) {
        lines.push(getCardLine('Feed', this.timelineService.getLastFeedForChild(child.id), nowMs));
      }
      if (settings.shows_last_pee_on_cards) {
        lines.push(getCardLine('Wet', this.timelineService.getLastPeeForChild(child.id), nowMs));
      }
      if (settings.shows_last_poop_on_cards) {
        lines.push(getCardLine('Dirty', this.timelineService.getLastPoopForChild(child.id), nowMs));
      }
      if (settings.shows_sleep_on_cards) {
        lines.push(getSleepCardLine(this.sleepService.getLatestSleepForChild(child.id), nowMs));
      }
      return {
        childId: child.id,
        name: child.name,
        color: getChildColors(child, index).color,
        lines,
      };
    });
  });
}

function getCardLine(
  label: string,
  lastEntry: TimelineEntryRow | null,
  nowMs: number,
): BabyCardLine {
  return {
    label,
    timeSinceText: lastEntry ? formatTimeSince(lastEntry.happened_at, nowMs) : null,
    isHighlighted: false,
  };
}

/** "Asleep  40m ●" since they fell asleep, "Awake  1h 5m" since they woke up, or "Sleep none". */
function getSleepCardLine(latestSleep: SleepEntryRow | null, nowMs: number): BabyCardLine {
  if (!latestSleep) {
    return { label: 'Sleep', timeSinceText: null, isHighlighted: false };
  }
  if (latestSleep.sleeps.ended_at === null) {
    return {
      label: 'Asleep',
      timeSinceText: `${formatTimeSince(latestSleep.happened_at, nowMs)} ●`,
      isHighlighted: true,
    };
  }
  return {
    label: 'Awake',
    timeSinceText: formatTimeSince(latestSleep.sleeps.ended_at, nowMs),
    isHighlighted: false,
  };
}
