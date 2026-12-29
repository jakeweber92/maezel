import { BabyTotals } from '../core/models';
import { formatDuration } from '../core/time';

/** One of the totals the Analytics page charts, e.g. "Feeds". */
export interface AnalyticsStat {
  heading: string;
  /** The number the line is drawn from: a count, ounces, minutes, or hours for sleep. */
  getValue: (totals: BabyTotals) => number;
  /** The number as shown in the day-by-day list: "7", "23 oz", "14h 13m". */
  formatValue: (value: number) => string;
  /** After each number up the chart's side: "h" for sleep ("12h"), " oz" for ounces. */
  axisUnit: string;
}

/** One day's totals for one baby. */
export interface AnalyticsDay {
  dayStartMs: number;
  /** "Mon 21": along the chart's bottom. */
  shortLabel: string;
  /** "Monday, Dec 21": in the day-by-day list. */
  longLabel: string;
  totals: BabyTotals;
}

/** A shown baby's days, oldest first. */
export interface AnalyticsBaby {
  name: string;
  /** The line's and the numbers' color (a CSS color, e.g. "var(--child-blue)"). */
  color: string;
  days: AnalyticsDay[];
}

/** One point on a line: the day under it, and its height. */
export interface ChartPoint {
  name: string;
  value: number;
}

/** One baby's line, as ngx-charts takes it. */
export interface ChartLine {
  name: string;
  series: ChartPoint[];
}

/** One baby's number on a day, e.g. Baby A's feeds: "7". */
export interface AnalyticsValue {
  babyName: string;
  color: string;
  valueText: string;
}

/** One day in a stat's day-by-day list: "Monday, Dec 21  7  8", a number per shown baby. */
export interface AnalyticsRow {
  dayLabel: string;
  values: AnalyticsValue[];
}

/** One stat's chart and its day-by-day list. */
export interface AnalyticsChart {
  heading: string;
  lines: ChartLine[];
  /** Newest day first. */
  rows: AnalyticsRow[];
  /** "12h": a number up the chart's side. */
  formatAxisTick: (value: number) => string;
  /** The top of the chart: the biggest day, but at least MIN_SCALE_MAX. */
  scaleMax: number;
}

/** The charts, in order: feeds and sleep first. */
export const ANALYTICS_STATS: AnalyticsStat[] = [
  {
    heading: 'Feeds',
    getValue: (totals: BabyTotals): number => totals.feedCount,
    formatValue: (count: number): string => `${count}`,
    axisUnit: '',
  },
  {
    heading: 'Sleep',
    getValue: (totals: BabyTotals): number => totals.sleepMinutes / 60,
    formatValue: (hours: number): string => formatDuration(Math.round(hours * 60)),
    axisUnit: 'h',
  },
  {
    heading: 'Wet diapers',
    getValue: (totals: BabyTotals): number => totals.peeCount,
    formatValue: (count: number): string => `${count}`,
    axisUnit: '',
  },
  {
    heading: 'Dirty diapers',
    getValue: (totals: BabyTotals): number => totals.poopCount,
    formatValue: (count: number): string => `${count}`,
    axisUnit: '',
  },
  {
    heading: 'Bottle ounces',
    getValue: (totals: BabyTotals): number => totals.bottleOz,
    formatValue: (oz: number): string => `${oz} oz`,
    axisUnit: ' oz',
  },
  {
    heading: 'Breastfeed minutes',
    getValue: (totals: BabyTotals): number => totals.breastfeedMinutes,
    formatValue: (minutes: number): string => formatDuration(minutes),
    axisUnit: 'm',
  },
];
