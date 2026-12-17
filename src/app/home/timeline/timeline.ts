import { Component, computed, inject, Signal } from '@angular/core';
import { ClockService } from '../../core/clock.service';
import { TimelineService } from '../../core/timeline.service';
import { HouseholdService } from '../../core/household.service';
import { LastSeenService } from '../last-seen.service';
import { describeBottle, describeDiaperChange, getChildColors } from '../../core/child-display';
import { getBreastfeedMinutes } from '../../core/breastfeed.service';
import { formatDayAndTime, formatDayHeading, formatTime, getStartOfDayMs } from '../../core/time';
import {
  ChildRow,
  NoteChildRow,
  SleepEntryRow,
  TimelineEntryRow,
} from '../../database/database-rows';
import { RailStretch } from './rail-stretch';
import { TimelineEntry } from './timeline-entry';
import {
  EntryLine,
  SleepLane,
  SleepTimelineBaby,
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

  /**
   * Every line, newest first. A sleep that has ended has two: fell asleep and woke up. Babies'
   * entries of the same kind in the same minute share a line.
   */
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
    const rows: TimelineRow[] = groupSameMinuteLines(getEntryLines(entries)).map(
      (lines: EntryLine[]) =>
        toTimelineRow(lines, children, previousVisitMs, startOfTodayMs, memberNamesByUserId, nowMs),
    );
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

  /**
   * Delete was tapped on a line: "Delete Baby A's wet diaper at 11:07 AM?", then delete every
   * entry on it.
   */
  protected async deleteEntry(row: TimelineRow): Promise<void> {
    const hasWakeUpLine: boolean =
      row.kind === 'sleep' &&
      row.babies.some((baby: SleepTimelineBaby) => baby.wokeUpAtMs !== null);
    const isConfirmed: boolean = await this.confirmDialog.ask({
      header: `Delete ${getEntryDescription(row)} at ${row.timeText}?`,
      message: hasWakeUpLine
        ? `${row.babies.length === 1 ? 'Both its' : 'Their'} Fell asleep and Woke up lines are removed for everyone in your household.`
        : "It's removed for everyone in your household.",
      confirmText: 'Delete',
    });
    if (!isConfirmed) return;
    // On failure, timelineService.error shows the message.
    await this.timelineService.deleteTimelineEntries(getEntryIds(row));
  }
}

/** Each entry's line, newest first: one per entry, and a second for a sleep that has ended. */
function getEntryLines(entries: TimelineEntryRow[]): EntryLine[] {
  return entries
    .flatMap((entry: TimelineEntryRow): EntryLine[] => {
      const fellAsleepOrOnlyLine: EntryLine = {
        entry,
        isWakeUp: false,
        happenedAt: entry.happened_at,
      };
      const endedAt: string | null = entry.sleeps?.ended_at ?? null;
      if (endedAt === null) return [fellAsleepOrOnlyLine];
      return [{ entry, isWakeUp: true, happenedAt: endedAt }, fellAsleepOrOnlyLine];
    })
    .sort((a: EntryLine, b: EntryLine) => Date.parse(b.happenedAt) - Date.parse(a.happenedAt));
}

/**
 * Puts lines of the same kind in the same minute together (for a sleep, also both falling asleep or
 * both waking up), each group where its newest line is. A note is always a line of its own.
 */
function groupSameMinuteLines(lines: EntryLine[]): EntryLine[][] {
  const groups: Map<string, EntryLine[]> = new Map<string, EntryLine[]>();
  for (const line of lines) {
    const groupKey: string =
      line.entry.kind === 'note'
        ? line.entry.id
        : `${line.entry.kind}-${toMinute(Date.parse(line.happenedAt))}-${line.isWakeUp}`;
    const group: EntryLine[] | undefined = groups.get(groupKey);
    if (group) group.push(line);
    else groups.set(groupKey, [line]);
  }
  return [...groups.values()];
}

/**
 * The line as the timeline shows it: what every line has, then its kind's own fields, with one
 * item per baby in household order. The lines are all one kind, newest first.
 */
function toTimelineRow(
  lines: EntryLine[],
  children: ChildRow[],
  previousVisitMs: number | null,
  startOfTodayMs: number,
  memberNamesByUserId: Record<string, string>,
  nowMs: number,
): TimelineRow {
  const newestLine: EntryLine = lines[0];
  const loggedByNames: string[] = [
    ...new Set(
      lines.flatMap((line: EntryLine): string[] => {
        const name: string | undefined = line.entry.created_by
          ? memberNamesByUserId[line.entry.created_by]
          : undefined;
        return name ? [name] : [];
      }),
    ),
  ];
  const shared: Omit<TimelineRowBase, 'kind'> = {
    key: newestLine.isWakeUp ? `${newestLine.entry.id}-woke-up` : newestLine.entry.id,
    happenedAtMs: Date.parse(newestLine.happenedAt),
    timeText: formatTime(newestLine.happenedAt),
    dayText: formatDayHeading(newestLine.happenedAt, startOfTodayMs),
    isNew: lines.some((line: EntryLine) => isNewLine(line, previousVisitMs)),
    loggedBy: loggedByNames.join(', ') || null,
    gapAboveText: null,
    sleepLanes: [],
  };
  const linesInBabyOrder: EntryLine[] = [...lines].sort(
    (a: EntryLine, b: EntryLine) =>
      getChildIndex(a.entry.child_id, children) - getChildIndex(b.entry.child_id, children),
  );
  // A bottle, breastfeed, diaper or sleep entry is saved with its kind's row in one transaction
  // (save_bottles, save_breastfeed, save_diaper_changes, save_sleeps), so a missing one means the
  // data is broken, not still on its way.
  switch (newestLine.entry.kind) {
    case 'note': {
      const entry: TimelineEntryRow = newestLine.entry;
      // The Note tab won't save an empty note, but the database allows one: it shows as blank.
      return {
        ...shared,
        kind: 'note',
        id: entry.id,
        note: entry.note ?? '',
        babies: entry.note_children
          .map((noteChild: NoteChildRow) => noteChild.child_id)
          .sort((a: string, b: string) => getChildIndex(a, children) - getChildIndex(b, children))
          .map((childId: string) => getTimelineBaby(childId, children)),
      };
    }
    case 'bottle':
      return {
        ...shared,
        kind: 'bottle',
        babies: linesInBabyOrder.map(({ entry }: EntryLine) => {
          if (!entry.bottle_feeds)
            throw new Error(`Bottle entry ${entry.id} has no bottle_feeds row`);
          return {
            id: entry.id,
            baby: getTimelineBaby(entry.child_id, children),
            oz: entry.bottle_feeds.oz,
            milk: entry.bottle_feeds.milk,
          };
        }),
      };
    case 'breast':
      return {
        ...shared,
        kind: 'breast',
        babies: linesInBabyOrder.map(({ entry }: EntryLine) => {
          if (!entry.breastfeeds)
            throw new Error(`Breastfeed entry ${entry.id} has no breastfeeds row`);
          return {
            id: entry.id,
            baby: getTimelineBaby(entry.child_id, children),
            minutes: getBreastfeedMinutes(entry.happened_at, entry.breastfeeds, nowMs),
          };
        }),
      };
    case 'diaper':
      return {
        ...shared,
        kind: 'diaper',
        babies: linesInBabyOrder.map(({ entry }: EntryLine) => {
          if (!entry.diaper_changes)
            throw new Error(`Diaper entry ${entry.id} has no diaper_changes row`);
          return {
            id: entry.id,
            baby: getTimelineBaby(entry.child_id, children),
            contents: entry.diaper_changes.contents,
          };
        }),
      };
    case 'sleep':
      return {
        ...shared,
        kind: 'sleep',
        isWakeUp: newestLine.isWakeUp,
        babies: linesInBabyOrder.map(({ entry }: EntryLine) => {
          if (!entry.sleeps) throw new Error(`Sleep entry ${entry.id} has no sleeps row`);
          const endedAt: string | null = entry.sleeps.ended_at;
          return {
            id: entry.id,
            baby: getTimelineBaby(entry.child_id, children),
            fellAsleepAtMs: Date.parse(entry.happened_at),
            wokeUpAtMs: endedAt === null ? null : Date.parse(endedAt),
          };
        }),
      };
  }
}

/**
 * "New" = happened OR was logged after this device last looked (catches back-dated entries too). A
 * wake-up is new when it happened after.
 */
function isNewLine(line: EntryLine, previousVisitMs: number | null): boolean {
  if (previousVisitMs === null) return false;
  if (line.isWakeUp) return Date.parse(line.happenedAt) > previousVisitMs;
  return (
    Math.max(Date.parse(line.entry.happened_at), Date.parse(line.entry.created_at)) >
    previousVisitMs
  );
}

/**
 * Each baby's sleep lane on a line, in household order: the top half is whether they slept from
 * this line up to the line above (or now), the bottom half from the line below up to this one. Times
 * are to the minute, as the lines show them.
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

/** Asleep the whole time from `fromMs` to `toMs`, to the minute. */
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
    return fellAsleep <= from && end >= to;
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
function getTimelineBaby(childId: string | null, children: ChildRow[]): TimelineBaby {
  const index: number = getChildIndex(childId, children);
  const child: ChildRow | undefined = children[index];
  return {
    name: child?.name ?? '?',
    color: child ? getChildColors(child, index).color : 'var(--muted)',
  };
}

/** The baby's place in the household's order (-1 if they're not loaded). */
function getChildIndex(childId: string | null, children: ChildRow[]): number {
  return children.findIndex((child: ChildRow) => child.id === childId);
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
 * "Baby A's sleep" or "the note"; for several babies, "Baby A and Baby B's bottles".
 */
function getEntryDescription(row: TimelineRow): string {
  if (row.kind === 'note') return 'the note';
  const names: string = joinNames(row.babies.map(({ baby }: { baby: TimelineBaby }) => baby.name));
  if (row.babies.length > 1) {
    const kindText: Record<typeof row.kind, string> = {
      bottle: 'bottles',
      breast: 'breastfeeds',
      diaper: 'diapers',
      sleep: 'sleeps',
    };
    return `${names}'s ${kindText[row.kind]}`;
  }
  switch (row.kind) {
    case 'bottle':
      return `${names}'s ${describeBottle(row.babies[0].oz, row.babies[0].milk)} bottle`;
    case 'breast':
      return `${names}'s ${row.babies[0].minutes} min breastfeed`;
    case 'diaper':
      return `${names}'s ${describeDiaperChange(row.babies[0].contents)}`;
    case 'sleep':
      return `${names}'s sleep`;
  }
}

/** "Baby A", "Baby A and Baby B", "Baby A, Baby B and Baby C" */
function joinNames(names: string[]): string {
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names.join('');
}

/** Every entry on the line, which its Delete removes. */
function getEntryIds(row: TimelineRow): string[] {
  if (row.kind === 'note') return [row.id];
  return row.babies.map(({ id }: { id: string }) => id);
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
