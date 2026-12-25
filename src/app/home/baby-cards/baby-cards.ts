import { Component, computed, inject, Signal } from '@angular/core';
import { AccountSettingsService } from '../../core/account-settings.service';
import { ClockService } from '../../core/clock.service';
import { TimelineService } from '../../core/timeline.service';
import { HouseholdService } from '../../core/household.service';
import { SleepService } from '../../core/sleep.service';
import { TotalsService } from '../../core/totals.service';
import { getChildColors } from '../../core/child-display';
import { BabyTotals } from '../../core/models';
import { formatDuration, formatTimeSince } from '../../core/time';
import {
  BabyCardSettingsRow,
  ChildRow,
  SleepEntryRow,
  TimelineEntryRow,
} from '../../database/database-rows';
import { BabyCard, BabyCardLine, BabyCardTable } from './baby-cards.model';
import { ChildCardGrid } from '../../shared/child-card-grid/child-card-grid';
import { IonCard } from '@ionic/angular/ion-card';
import { IonCardContent } from '@ionic/angular/ion-card-content';
import { IonCardHeader } from '@ionic/angular/ion-card-header';
import { IonCardTitle } from '@ionic/angular/ion-card-title';

const DAY_MS: number = 24 * 3600000;

/**
 * One card per child, under their name: how long ago they were fed, had a wet diaper and had a
 * dirty one ("Since last: Feed  1h 5m"), and whether they're asleep or awake and for how long;
 * then their totals for the last 24 hours ("Last 24 h: Feeds  9"). The exact times and amounts
 * are in the timeline under the cards.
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
  private readonly totalsService: TotalsService = inject(TotalsService);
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
      const sinceLastLines: BabyCardLine[] = [];
      if (settings.shows_last_feed_on_cards) {
        sinceLastLines.push(
          getCardLine('Feed', this.timelineService.getLastFeedForChild(child.id), nowMs),
        );
      }
      if (settings.shows_last_pee_on_cards) {
        sinceLastLines.push(
          getCardLine('Wet', this.timelineService.getLastPeeForChild(child.id), nowMs),
        );
      }
      if (settings.shows_last_poop_on_cards) {
        sinceLastLines.push(
          getCardLine('Dirty', this.timelineService.getLastPoopForChild(child.id), nowMs),
        );
      }
      if (settings.shows_sleep_on_cards) {
        sinceLastLines.push(
          getSleepCardLine(this.sleepService.getLatestSleepForChild(child.id), nowMs),
        );
      }
      const totals: BabyTotals = this.totalsService.getTotalsForChild(
        child.id,
        nowMs - DAY_MS,
        nowMs,
        nowMs,
      );
      const lastDayLines: BabyCardLine[] = getLastDayLines(totals, settings);
      const tables: BabyCardTable[] = [];
      if (sinceLastLines.length) tables.push({ heading: 'Since last', lines: sinceLastLines });
      if (lastDayLines.length) tables.push({ heading: 'Last 24 h', lines: lastDayLines });
      return {
        childId: child.id,
        name: child.name,
        color: getChildColors(child, index).color,
        tables,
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
    valueText: lastEntry ? formatTimeSince(lastEntry.happened_at, nowMs) : null,
    isHighlighted: false,
  };
}

/** "Asleep  40m ●" since they fell asleep, "Awake  1h 5m" since they woke up, or "Sleep none". */
function getSleepCardLine(latestSleep: SleepEntryRow | null, nowMs: number): BabyCardLine {
  if (!latestSleep) {
    return { label: 'Sleep', valueText: null, isHighlighted: false };
  }
  if (latestSleep.sleeps.ended_at === null) {
    return {
      label: 'Asleep',
      valueText: `${formatTimeSince(latestSleep.happened_at, nowMs)} ●`,
      isHighlighted: true,
    };
  }
  return {
    label: 'Awake',
    valueText: formatTimeSince(latestSleep.sleeps.ended_at, nowMs),
    isHighlighted: false,
  };
}

/** "Feeds  9", "Bottle  18 oz", "Breast  45m", "Wet  7", "Dirty  2", "Sleep  14h 20m": the ones picked. */
function getLastDayLines(totals: BabyTotals, settings: BabyCardSettingsRow): BabyCardLine[] {
  const lines: BabyCardLine[] = [];
  if (settings.shows_feed_count_on_cards) {
    lines.push(getTotalLine('Feeds', `${totals.feedCount}`));
  }
  if (settings.shows_bottle_oz_on_cards) {
    lines.push(getTotalLine('Bottle', `${totals.bottleOz} oz`));
  }
  if (settings.shows_breastfeed_minutes_on_cards) {
    lines.push(getTotalLine('Breast', formatDuration(totals.breastfeedMinutes)));
  }
  if (settings.shows_pee_count_on_cards) {
    lines.push(getTotalLine('Wet', `${totals.peeCount}`));
  }
  if (settings.shows_poop_count_on_cards) {
    lines.push(getTotalLine('Dirty', `${totals.poopCount}`));
  }
  if (settings.shows_sleep_total_on_cards) {
    lines.push(getTotalLine('Sleep', formatDuration(totals.sleepMinutes)));
  }
  return lines;
}

function getTotalLine(label: string, valueText: string): BabyCardLine {
  return { label, valueText, isHighlighted: false };
}
