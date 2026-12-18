import { Component, computed, inject, Signal } from '@angular/core';
import { ClockService } from '../../core/clock.service';
import { TimelineService } from '../../core/timeline.service';
import { HouseholdService } from '../../core/household.service';
import { LastSeenService } from '../last-seen.service';
import { describeBottle, describeDiaperChange, getChildColors } from '../../core/child-display';
import { getBreastfeedMinutes } from '../../core/breastfeed.service';
import { formatDayAndTime, formatDayHeading, formatTime, getStartOfDayMs } from '../../core/time';
import { ChildRow, SleepEntryRow, TimelineEntryRow } from '../../database/database-rows';
import { RailStretch } from './rail-stretch';
import { TimelineEntry } from './timeline-entry';
import {
  SleepLane,
  SleepTimelineRow,
  TimelineBaby,
  TimelineDay,
  TimelineRow,
  TimelineRowBase,
} from './timeline.model';
import { IonItem } from '@ionic/angular/ion-item';
import { IonItemDivider } from '@ionic/angular/ion-item-divider';
import { IonInfiniteScroll } from '@ionic/angular/ion-infinite-scroll';
import { IonInfiniteScrollContent } from '@ionic/angular/ion-infinite-scroll-content';
import { IonItemGroup } from '@ionic/angular/ion-item-group';
import { IonLabel } from '@ionic/angular/ion-label';
import { IonList } from '@ionic/angular/ion-list';
import { IonListHeader } from '@ionic/angular/ion-list-header';
import { IonNote } from '@ionic/angular/ion-note';
import { InfiniteScrollCustomEvent } from '@ionic/core/components';
import { ConfirmDialog } from '../../shared/confirm-dialog';

/**
 * The handoff timeline: "Since you last checked" (the new entries), then "Earlier".
 * Swiping an entry left shows its Delete. Scrolling near the bottom loads older entries.
 */
@Component({
  selector: 'app-timeline',
  imports: [
    IonInfiniteScroll,
    IonInfiniteScrollContent,
    IonItem,
    IonItemDivider,
    IonItemGroup,
    IonLabel,
    IonList,
    IonListHeader,
    IonNote,
    RailStretch,
    TimelineEntry,
  ],
  templateUrl: './timeline.html',
})
export class Timeline {
  protected readonly timelineService: TimelineService = inject(TimelineService);
  private readonly householdService: HouseholdService = inject(HouseholdService);
  private readonly clock: ClockService = inject(ClockService);
  private readonly lastSeen: LastSeenService = inject(LastSeenService);
  private readonly confirmDialog: ConfirmDialog = inject(ConfirmDialog);

  /** Midnight today. Only changes once a day, so the "Today" heading moves over at midnight. */
  private readonly startOfTodayMs: Signal<number> = computed(() =>
    getStartOfDayMs(this.clock.nowMs()),
  );

  /** False on this device's first visit, when there's no "since you last checked" to show. */
  protected readonly hasPreviousVisit: Signal<boolean> = computed(
    () => this.lastSeen.previousVisitAt() !== null,
  );
  protected readonly hasEntries: Signal<boolean> = computed(
    () => this.timelineService.finishedEntries().length > 0,
  );
  /** "10:58 PM" today, "Yesterday 10:58 PM", or "Mon, Oct 5 · 10:58 PM" further back. */
  protected readonly previousVisitTimeText: Signal<string> = computed(() => {
    const previousVisitAt: Date | null = this.lastSeen.previousVisitAt();
    return previousVisitAt ? formatDayAndTime(previousVisitAt, this.startOfTodayMs()) : '';
  });

  /** Any loaded entry is a sleep. With none, the timeline draws no sleep lanes at all. */
  protected readonly hasSleepLanes: Signal<boolean> = computed(() =>
    this.timelineService
      .finishedEntries()
      .some((entry: TimelineEntryRow) => entry.kind === 'sleep'),
  );

  /** Every line, newest first. A sleep that has ended has two: fell asleep and woke up. */
  private readonly rows: Signal<TimelineRow[]> = computed(() => {
    const previousVisitMs: number | null = this.lastSeen.previousVisitAt()?.getTime() ?? null;
    const startOfTodayMs: number = this.startOfTodayMs();
    const children: ChildRow[] = this.householdService.children();
    const memberNamesByUserId: Record<string, string> = this.householdService.memberNamesByUserId();
    const entries: TimelineEntryRow[] = this.timelineService.finishedEntries();
    const sleepEntries: SleepEntryRow[] = entries.flatMap(
      (entry: TimelineEntryRow): SleepEntryRow[] =>
        entry.sleeps ? [{ ...entry, sleeps: entry.sleeps }] : [],
    );
    const nowMs: number = Date.now();
    const rows: TimelineRow[] = entries
      .flatMap((entry: TimelineEntryRow) =>
        toTimelineRows(
          entry,
          children,
          previousVisitMs,
          startOfTodayMs,
          memberNamesByUserId,
          nowMs,
        ),
      )
      .sort((a: TimelineRow, b: TimelineRow) => b.happenedAtMs - a.happenedAtMs);
    // Each line's lanes come from the lines next to it, so a lane runs unbroken from line to line.
    return rows.map((row: TimelineRow, index: number): TimelineRow => ({
      ...row,
      sleepLanes: getSleepLanes(
        rows[index - 1]?.happenedAtMs ?? nowMs,
        row.happenedAtMs,
        rows[index + 1]?.happenedAtMs ?? null,
        sleepEntries,
        children,
        nowMs,
      ),
    }));
  });
  protected readonly daysSinceLastCheck: Signal<TimelineDay[]> = computed(() =>
    groupByDay(this.rows().filter((row: TimelineRow) => row.isNew)),
  );
  protected readonly daysBeforeLastCheck: Signal<TimelineDay[]> = computed(() =>
    groupByDay(this.rows().filter((row: TimelineRow) => !row.isNew)),
  );

  /** Scrolled near the bottom: loads the next older entries, then hides the spinner. */
  protected async loadMoreEntries(event: InfiniteScrollCustomEvent): Promise<void> {
    await this.timelineService.loadMoreEntries();
    await event.target.complete();
  }

  /** Delete was tapped on an entry: "Delete Baby A's wet diaper at 11:07 AM?", then delete it. */
  protected async deleteEntry(row: TimelineRow): Promise<void> {
    const hasWakeUpLine: boolean = row.kind === 'sleep' && row.wokeUpAtMs !== null;
    const isConfirmed: boolean = await this.confirmDialog.ask({
      header: `Delete ${getEntryDescription(row)} at ${row.timeText}?`,
      message: hasWakeUpLine
        ? 'Both its Fell asleep and Woke up lines are removed for everyone in your household.'
        : "It's removed for everyone in your household.",
      confirmText: 'Delete',
    });
    if (!isConfirmed) return;
    await this.timelineService.deleteTimelineEntry(row.id); // on failure, timelineService.error shows the message
  }
}

/**
 * The entry as the timeline shows it: what every line has, then its kind's own fields. Every entry
 * is one line, except a sleep that has ended, which is two (fell asleep and woke up).
 */
function toTimelineRows(
  entry: TimelineEntryRow,
  children: ChildRow[],
  previousVisitMs: number | null,
  startOfTodayMs: number,
  memberNamesByUserId: Record<string, string>,
  nowMs: number,
): TimelineRow[] {
  // "New" = happened OR was logged after this device last looked (catches back-dated entries too).
  const isNew: boolean =
    previousVisitMs !== null &&
    Math.max(Date.parse(entry.happened_at), Date.parse(entry.created_at)) > previousVisitMs;
  const loggedBy: string | null = entry.created_by
    ? (memberNamesByUserId[entry.created_by] ?? null)
    : null;
  const happenedAtMs: number = Date.parse(entry.happened_at);
  const shared: Omit<TimelineRowBase, 'kind'> = {
    id: entry.id,
    key: entry.id,
    happenedAtMs,
    timeText: formatTime(entry.happened_at),
    dayText: formatDayHeading(entry.happened_at, startOfTodayMs),
    isNew,
    note: entry.note,
    loggedBy,
    gapAboveText: null,
    sleepLanes: [],
  };
  // A bottle, breastfeed, diaper or sleep entry is saved with its kind's row in one transaction
  // (save_bottles, save_breastfeed, save_diaper_changes, save_sleeps), so a missing one means the
  // data is broken, not still on its way.
  switch (entry.kind) {
    case 'note':
      // The Note tab won't save an empty note, but the database allows one: it shows as blank.
      return [{ ...shared, kind: 'note', note: entry.note ?? '' }];
    case 'bottle': {
      if (!entry.bottle_feeds) throw new Error(`Bottle entry ${entry.id} has no bottle_feeds row`);
      return [
        {
          ...shared,
          kind: 'bottle',
          baby: getTimelineBaby(entry, children),
          oz: entry.bottle_feeds.oz,
          milk: entry.bottle_feeds.milk,
        },
      ];
    }
    case 'breast': {
      if (!entry.breastfeeds)
        throw new Error(`Breastfeed entry ${entry.id} has no breastfeeds row`);
      return [
        {
          ...shared,
          kind: 'breast',
          baby: getTimelineBaby(entry, children),
          minutes: getBreastfeedMinutes(entry.happened_at, entry.breastfeeds, nowMs),
        },
      ];
    }
    case 'diaper': {
      if (!entry.diaper_changes)
        throw new Error(`Diaper entry ${entry.id} has no diaper_changes row`);
      return [
        {
          ...shared,
          kind: 'diaper',
          baby: getTimelineBaby(entry, children),
          contents: entry.diaper_changes.contents,
        },
      ];
    }
    case 'sleep': {
      if (!entry.sleeps) throw new Error(`Sleep entry ${entry.id} has no sleeps row`);
      const endedAt: string | null = entry.sleeps.ended_at;
      const fellAsleepLine: SleepTimelineRow = {
        ...shared,
        kind: 'sleep',
        baby: getTimelineBaby(entry, children),
        isWakeUp: false,
        fellAsleepAtMs: happenedAtMs,
        wokeUpAtMs: endedAt === null ? null : Date.parse(endedAt),
      };
      if (endedAt === null) return [fellAsleepLine];
      const wokeUpAtMs: number = Date.parse(endedAt);
      // The note is shown once, on the fell-asleep line.
      const wakeUpLine: SleepTimelineRow = {
        ...fellAsleepLine,
        key: `${entry.id}-woke-up`,
        happenedAtMs: wokeUpAtMs,
        timeText: formatTime(endedAt),
        dayText: formatDayHeading(endedAt, startOfTodayMs),
        isNew: previousVisitMs !== null && wokeUpAtMs > previousVisitMs,
        note: null,
        isWakeUp: true,
      };
      return [wakeUpLine, fellAsleepLine];
    }
  }
}

/**
 * Each baby's sleep lane on a line, in household order: the top half is whether they slept from
 * this line up to the line above (or now), the bottom half from the line below up to this one. Times
 * are to the minute, as the lines show them, so twins who fall asleep or wake up in the same minute
 * get lanes that start or end together, across both of their lines.
 */
function getSleepLanes(
  aboveMs: number,
  timeMs: number,
  belowMs: number | null,
  sleepEntries: SleepEntryRow[],
  children: ChildRow[],
  nowMs: number,
): SleepLane[] {
  return children.map((child: ChildRow, index: number): SleepLane => {
    const childSleeps: SleepEntryRow[] = sleepEntries.filter(
      (sleepEntry: SleepEntryRow) => sleepEntry.sleeps.child_id === child.id,
    );
    return {
      color: getChildColors(child, index).color,
      isAsleepAbove: isAsleepBetween(childSleeps, timeMs, aboveMs, nowMs),
      // The oldest line loaded: asleep just before it.
      isAsleepBelow:
        belowMs === null
          ? isAsleepJustBefore(childSleeps, timeMs, nowMs)
          : isAsleepBetween(childSleeps, belowMs, timeMs, nowMs),
    };
  });
}

/**
 * Asleep the whole time from `fromMs` to `toMs`. Between two lines in the same minute, asleep at that
 * minute, falling asleep and waking up included.
 */
function isAsleepBetween(
  sleeps: SleepEntryRow[],
  fromMs: number,
  toMs: number,
  nowMs: number,
): boolean {
  const from: number = toMinute(fromMs);
  const to: number = toMinute(toMs);
  return sleeps.some((sleep: SleepEntryRow) => {
    const fellAsleep: number = toMinute(Date.parse(sleep.happened_at));
    const end: number = toMinute(getSleepEndMs(sleep, nowMs));
    if (from === to) return fellAsleep <= from && end >= from;
    return fellAsleep <= from && end > from && end >= to;
  });
}

function isAsleepJustBefore(sleeps: SleepEntryRow[], timeMs: number, nowMs: number): boolean {
  const time: number = toMinute(timeMs);
  return sleeps.some(
    (sleep: SleepEntryRow) =>
      toMinute(Date.parse(sleep.happened_at)) < time &&
      toMinute(getSleepEndMs(sleep, nowMs)) >= time,
  );
}

/** When it ended, or now while it's still going. */
function getSleepEndMs(sleep: SleepEntryRow, nowMs: number): number {
  return sleep.sleeps.ended_at === null ? nowMs : Date.parse(sleep.sleeps.ended_at);
}

function toMinute(ms: number): number {
  return Math.floor(ms / 60_000);
}

/** The baby an entry is for: their name and color ("?" and grey if they're not loaded). */
function getTimelineBaby(entry: TimelineEntryRow, children: ChildRow[]): TimelineBaby {
  const index: number = children.findIndex((child: ChildRow) => child.id === entry.child_id);
  const child: ChildRow | undefined = children[index];
  return {
    name: child?.name ?? '?',
    color: child ? getChildColors(child, index).color : 'var(--muted)',
  };
}

/**
 * Groups rows under their calendar day. Rows arrive newest first, so each day's rows are next to
 * each other. Each row gets the gap since the row above it, also across midnight (the first row
 * of a day gets the gap since the last row of the day above).
 */
function groupByDay(rows: TimelineRow[]): TimelineDay[] {
  const days: TimelineDay[] = [];
  let rowAbove: TimelineRow | null = null;
  for (const row of rows) {
    const rowWithGap: TimelineRow = {
      ...row,
      gapAboveText: rowAbove
        ? formatGap(rowAbove.happenedAtMs - row.happenedAtMs, row.sleepLanes)
        : null,
    };
    const currentDay: TimelineDay | undefined = days.at(-1);
    if (currentDay && currentDay.dayText === row.dayText) {
      currentDay.rows.push(rowWithGap);
    } else {
      days.push({ dayText: row.dayText, rows: [rowWithGap] });
    }
    rowAbove = row;
  }
  return days;
}

/**
 * "Baby A's wet diaper", "Baby A's 4 oz formula bottle", "Baby A's 14 min breastfeed",
 * "Baby A's sleep" or "the note".
 */
function getEntryDescription(row: TimelineRow): string {
  switch (row.kind) {
    case 'note':
      return 'the note';
    case 'bottle':
      return `${row.baby.name}'s ${describeBottle(row.oz, row.milk)} bottle`;
    case 'breast':
      return `${row.baby.name}'s ${row.minutes} min breastfeed`;
    case 'diaper':
      return `${row.baby.name}'s ${describeDiaperChange(row.contents)}`;
    case 'sleep':
      return `${row.baby.name}'s sleep`;
  }
}

const oneHourMs: number = 60 * 60 * 1000;

/**
 * "~1 hour", "~2 hours", ... rounded to the nearest hour; none for a gap under an hour. When every
 * baby (two or more) is asleep across the gap, adds " · both asleep" (" · all asleep" for three+).
 */
function formatGap(gapMs: number, sleepLanes: SleepLane[]): string | null {
  if (gapMs < oneHourMs) return null;
  const hours: number = Math.round(gapMs / oneHourMs);
  const gapText: string = hours === 1 ? '~1 hour' : `~${hours} hours`;
  const isEveryoneAsleep: boolean =
    sleepLanes.length >= 2 && sleepLanes.every((lane: SleepLane) => lane.isAsleepAbove);
  if (!isEveryoneAsleep) return gapText;
  return `${gapText} · ${sleepLanes.length === 2 ? 'both' : 'all'} asleep`;
}
