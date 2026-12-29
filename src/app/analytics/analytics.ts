import {
  Component,
  computed,
  inject,
  OnDestroy,
  OnInit,
  Signal,
  signal,
  WritableSignal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { LineChartModule } from '@swimlane/ngx-charts';
import { IonBackButton } from '@ionic/angular/ion-back-button';
import { IonButton } from '@ionic/angular/ion-button';
import { IonButtons } from '@ionic/angular/ion-buttons';
import { IonCard } from '@ionic/angular/ion-card';
import { IonCardContent } from '@ionic/angular/ion-card-content';
import { IonCardHeader } from '@ionic/angular/ion-card-header';
import { IonCardTitle } from '@ionic/angular/ion-card-title';
import { IonContent } from '@ionic/angular/ion-content';
import { IonHeader } from '@ionic/angular/ion-header';
import { IonItem } from '@ionic/angular/ion-item';
import { IonLabel } from '@ionic/angular/ion-label';
import { IonList } from '@ionic/angular/ion-list';
import { IonTitle } from '@ionic/angular/ion-title';
import { IonToolbar } from '@ionic/angular/ion-toolbar';
import { ChildColors, getChildColors } from '../core/child-display';
import { ClockService } from '../core/clock.service';
import { formatCsv } from '../core/csv';
import { HouseholdDataService } from '../core/household-data.service';
import { HouseholdService } from '../core/household.service';
import { BabyTotals } from '../core/models';
import { getStartOfDayMs, toDateTimeValue } from '../core/time';
import { DayRange, getTotals, TotalsService } from '../core/totals.service';
import { ChildRow, TimelineEntryRow } from '../database/database-rows';
import { DateTimePicker } from '../shared/controls/date-time-picker';
import { MultiChoice, MultiChoiceChips } from '../shared/controls/multi-choice-chips';
import {
  ANALYTICS_STATS,
  AnalyticsBaby,
  AnalyticsChart,
  AnalyticsDay,
  AnalyticsRow,
  AnalyticsStat,
  AnalyticsValue,
  ChartLine,
} from './analytics.model';

/** The range the page opens on: the last 7 days, today included. */
const DEFAULT_DAY_COUNT: number = 7;

/**
 * The chart's top is at least this, so a small count steps up in whole numbers (0 1 2 3 4, not
 * 0 0.5 1), and a stretch of zeros still draws its axis.
 */
const MIN_SCALE_MAX: number = 4;

/** How far back From can go. */
const MAX_DAYS_BACK: number = 365;

/**
 * Each baby's totals by day, over the days picked (From and To, midnight to midnight; the last 7
 * days to start): a line chart per total (feeds, sleep, wet and dirty diapers, bottle ounces,
 * breastfeed minutes), a line per baby in their color, each with its numbers day by day. With
 * several babies, a chip per baby turns their line on or off. Export shares (or downloads) every
 * baby's day-by-day totals as a CSV file.
 */
@Component({
  selector: 'app-analytics',
  imports: [
    DateTimePicker,
    IonBackButton,
    IonButton,
    IonButtons,
    IonCard,
    IonCardContent,
    IonCardHeader,
    IonCardTitle,
    IonContent,
    IonHeader,
    IonItem,
    IonLabel,
    IonList,
    IonTitle,
    IonToolbar,
    LineChartModule,
    MultiChoiceChips,
  ],
  templateUrl: './analytics.html',
  host: { class: 'ion-page' },
})
export class Analytics implements OnInit, OnDestroy {
  private readonly householdService: HouseholdService = inject(HouseholdService);
  private readonly householdDataService: HouseholdDataService = inject(HouseholdDataService);
  private readonly totalsService: TotalsService = inject(TotalsService);
  private readonly clock: ClockService = inject(ClockService);

  /** "2026-12-19T00:00": the first day shown. */
  protected readonly fromValue: WritableSignal<string> = signal(
    toDateTimeValue(new Date(getDaysBackMs(DEFAULT_DAY_COUNT - 1))),
  );
  /** "2026-12-25T00:00": the last day shown. */
  protected readonly toValue: WritableSignal<string> = signal(
    toDateTimeValue(new Date(getDaysBackMs(0))),
  );
  protected readonly earliestFromValue: string = toDateTimeValue(
    new Date(getDaysBackMs(MAX_DAYS_BACK)),
  );
  protected readonly todayValue: string = toDateTimeValue(new Date(getDaysBackMs(0)));

  /** The babies whose chip is off. Every baby shows at first, also one added later. Not saved. */
  private readonly hiddenChildIds: WritableSignal<string[]> = signal<string[]>([]);

  /** One chip per baby in household order, in their color. */
  protected readonly babyChoices: Signal<MultiChoice<string>[]> = computed(() => {
    const children: ChildRow[] = this.householdService.children();
    return children.map((child: ChildRow, index: number): MultiChoice<string> => ({
      id: child.id,
      label: child.name,
      colors: getChildColors(child, index),
    }));
  });
  /** The babies whose chip is on, in household order. */
  protected readonly shownChildIds: Signal<string[]> = computed(() =>
    this.householdService
      .children()
      .map((child: ChildRow) => child.id)
      .filter((childId: string) => !this.hiddenChildIds().includes(childId)),
  );
  protected readonly hasSeveralBabies: Signal<boolean> = computed(
    () => this.householdService.children().length > 1,
  );

  private readonly range: Signal<DayRange> = computed(
    (): DayRange => ({
      startMs: getStartOfDayMs(this.fromValue()),
      endMs: getNextDayStartMs(getStartOfDayMs(this.toValue())),
    }),
    { equal: isSameRange },
  );

  /** The shown babies' totals by day, each with their color. */
  private readonly babies: Signal<AnalyticsBaby[]> = computed(() => {
    const children: ChildRow[] = this.householdService.children();
    const entries: TimelineEntryRow[] = this.totalsService.rangeEntries();
    const nowMs: number = this.clock.nowMs();
    const babies: AnalyticsBaby[] = [];
    children.forEach((child: ChildRow, index: number) => {
      const isShown: boolean = this.shownChildIds().includes(child.id);
      if (isShown) {
        const colors: ChildColors = getChildColors(child, index);
        babies.push({
          name: child.name,
          color: colors.color,
          days: getDays(entries, child.id, this.range(), nowMs),
        });
      }
    });
    return babies;
  });

  protected readonly charts: Signal<AnalyticsChart[]> = computed(() =>
    ANALYTICS_STATS.map((stat: AnalyticsStat): AnalyticsChart => getChart(stat, this.babies())),
  );

  /**
   * Each line's color in order (--line-1, --line-2, ...; see styles.css): ngx-charts colors a line
   * with an SVG attribute, which can't read the theme's CSS variables.
   */
  protected readonly lineColors: Signal<Record<string, string>> = computed(() => {
    const lineColors: Record<string, string> = {};
    this.babies().forEach((baby: AnalyticsBaby, index: number) => {
      lineColors[`--line-${index + 1}`] = baby.color;
    });
    return lineColors;
  });

  constructor() {
    toObservable(this.range)
      .pipe(takeUntilDestroyed())
      .subscribe((range: DayRange) => void this.totalsService.loadRange(range));
  }

  ngOnInit(): void {
    // Opened straight from a link or a reload, without Home: load the household here.
    const isHouseholdLoaded: boolean = this.householdService.householdId() !== null;
    if (!isHouseholdLoaded) void this.householdDataService.load();
  }

  ngOnDestroy(): void {
    this.totalsService.clearRange();
  }

  /** A baby's chip was tapped: hides every baby whose chip is now off. */
  protected setShownChildIds(shownChildIds: string[]): void {
    const hiddenChildIds: string[] = this.householdService
      .children()
      .map((child: ChildRow) => child.id)
      .filter((childId: string) => !shownChildIds.includes(childId));
    this.hiddenChildIds.set(hiddenChildIds);
  }

  /** Every baby's totals, a row per baby per day, shared as a CSV file (or downloaded). */
  protected async exportCsv(): Promise<void> {
    const header: string[] = [
      'Date',
      'Baby',
      'Feeds',
      'Sleep (minutes)',
      'Wet diapers',
      'Dirty diapers',
      'Bottle (oz)',
      'Breastfeed (minutes)',
    ];
    const rows: (string | number)[][] = [header];
    for (const child of this.householdService.children()) {
      const days: AnalyticsDay[] = getDays(
        this.totalsService.rangeEntries(),
        child.id,
        this.range(),
        this.clock.nowMs(),
      );
      for (const day of days) {
        rows.push([
          formatIsoDate(day.dayStartMs),
          child.name,
          day.totals.feedCount,
          day.totals.sleepMinutes,
          day.totals.peeCount,
          day.totals.poopCount,
          day.totals.bottleOz,
          day.totals.breastfeedMinutes,
        ]);
      }
    }
    const fileName: string = `maezel-${formatIsoDate(this.range().startMs)}-to-${formatIsoDate(getStartOfDayMs(this.toValue()))}.csv`;
    const file: File = new File([formatCsv(rows)], fileName, { type: 'text/csv' });
    await shareOrDownloadFile(file);
  }
}

/** Midnight `daysBack` days before today. */
function getDaysBackMs(daysBack: number): number {
  const day: Date = new Date(getStartOfDayMs(Date.now()));
  day.setDate(day.getDate() - daysBack);
  return day.getTime();
}

/** Midnight the day after (a day isn't always 24 hours, when the clocks change). */
function getNextDayStartMs(dayStartMs: number): number {
  const day: Date = new Date(dayStartMs);
  day.setDate(day.getDate() + 1);
  return day.getTime();
}

function isSameRange(a: DayRange, b: DayRange): boolean {
  const isSameStart: boolean = a.startMs === b.startMs;
  const isSameEnd: boolean = a.endMs === b.endMs;
  return isSameStart && isSameEnd;
}

/** The baby's totals for each day in the range, oldest first. */
function getDays(
  entries: TimelineEntryRow[],
  childId: string,
  range: DayRange,
  nowMs: number,
): AnalyticsDay[] {
  const days: AnalyticsDay[] = [];
  for (
    let dayStartMs: number = range.startMs;
    dayStartMs < range.endMs;
    dayStartMs = getNextDayStartMs(dayStartMs)
  ) {
    const totals: BabyTotals = getTotals(
      entries,
      childId,
      dayStartMs,
      getNextDayStartMs(dayStartMs),
      nowMs,
    );
    days.push({
      dayStartMs,
      shortLabel: new Date(dayStartMs).toLocaleDateString([], { weekday: 'short', day: 'numeric' }),
      longLabel: new Date(dayStartMs).toLocaleDateString([], {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
      }),
      totals,
    });
  }
  return days;
}

function getChart(stat: AnalyticsStat, babies: AnalyticsBaby[]): AnalyticsChart {
  const lines: ChartLine[] = babies.map((baby: AnalyticsBaby): ChartLine => ({
    name: baby.name,
    series: baby.days.map((day: AnalyticsDay) => ({
      name: day.shortLabel,
      value: stat.getValue(day.totals),
    })),
  }));
  const values: number[] = babies.flatMap((baby: AnalyticsBaby) =>
    baby.days.map((day: AnalyticsDay) => stat.getValue(day.totals)),
  );
  return {
    heading: stat.heading,
    lines,
    rows: getRows(stat, babies),
    formatAxisTick: (value: number): string => `${value}${stat.axisUnit}`,
    scaleMax: Math.max(MIN_SCALE_MAX, ...values),
  };
}

/** A row per day, newest first, with each shown baby's number. */
function getRows(stat: AnalyticsStat, babies: AnalyticsBaby[]): AnalyticsRow[] {
  const rows: AnalyticsRow[] = [];
  let dayCount: number = 0;
  if (babies.length) dayCount = babies[0].days.length;
  for (let dayIndex: number = dayCount - 1; dayIndex >= 0; dayIndex--) {
    rows.push({
      dayLabel: babies[0].days[dayIndex].longLabel,
      values: babies.map((baby: AnalyticsBaby): AnalyticsValue => ({
        babyName: baby.name,
        color: baby.color,
        valueText: stat.formatValue(stat.getValue(baby.days[dayIndex].totals)),
      })),
    });
  }
  return rows;
}

/** "2026-12-25", local time. */
function formatIsoDate(dayStartMs: number): string {
  return toDateTimeValue(new Date(dayStartMs)).slice(0, 10);
}

/** The phone's share sheet (AirDrop, Messages, Files...) where it can share files, else a download. */
async function shareOrDownloadFile(file: File): Promise<void> {
  const canShareFile: boolean =
    typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });
  if (canShareFile) {
    try {
      await navigator.share({ files: [file] });
    } catch {
      // Closed the share sheet without sharing: nothing to do.
    }
    return;
  }
  const url: string = URL.createObjectURL(file);
  const link: HTMLAnchorElement = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  URL.revokeObjectURL(url);
}
