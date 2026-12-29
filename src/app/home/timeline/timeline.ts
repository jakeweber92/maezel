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
import { SheetContent } from '../../add-sheet/add-sheet.model';
import { ClockService } from '../../core/clock.service';
import { TimelineService } from '../../core/timeline.service';
import { HouseholdService } from '../../core/household.service';
import { LastSeenService } from '../last-seen.service';
import {
  describeBottle,
  describeDiaperChange,
  getChildColors,
  joinNames,
} from '../../core/child-display';
import { getBreastfeedMinutes } from '../../core/breastfeed.service';
import {
  formatDayAndTime,
  formatDayHeading,
  formatTime,
  getStartOfDayMs,
  toMinute,
} from '../../core/time';
import { ChildRow, TimelineEntryRow } from '../../database/database-rows';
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
import { Tab, TabSwitcher } from '../../shared/controls/tab-switcher';

/**
 * The handoff timeline: "Since you last checked" (the new entries), then "Earlier".
 * Tapping an entry opens it to edit; swiping it left shows its Delete. Scrolling near the bottom
 * loads older entries.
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
    TabSwitcher,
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

  /** An entry was tapped: the sheet opens on every entry on its line. */
  readonly editRequested: OutputEmitterRef<SheetContent> = output<SheetContent>();
  /** A sleep still going was tapped: the Sleep tab's timer is where it's ended or fixed. */
  readonly sleepTimerRequested: OutputEmitterRef<void> = output<void>();

  /** Which baby's entries show: a child's id, or allBabiesTabId for everyone's. Not saved. */
  protected readonly shownBabyTabId: WritableSignal<string> = signal<string>(allBabiesTabId);
  /** All, then one tab per baby in household order. */
  protected readonly babyTabs: Signal<Tab<string>[]> = computed(() => [
    { id: allBabiesTabId, label: 'All' },
    ...this.householdService
      .children()
      .map((child: ChildRow): Tab<string> => ({ id: child.id, label: child.name })),
  ]);
  protected readonly hasSeveralBabies: Signal<boolean> = computed(
    () => this.householdService.children().length > 1,
  );
  /** The picked baby's entries, plus the notes for the whole household; everything under All. */
  private readonly shownEntries: Signal<TimelineEntryRow[]> = computed(() =>
    this.timelineService
      .finishedEntries()
      .filter((entry: TimelineEntryRow) => isShownEntry(entry, this.shownBabyTabId())),
  );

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

  /** Any shown entry is a sleep. With none, the timeline draws no sleep lanes at all. */
  protected readonly hasSleepLanes: Signal<boolean> = computed(() =>
    this.shownEntries().some((entry: TimelineEntryRow) => entry.kind === 'sleep'),
  );

  /**
   * Every line, newest first. A sleep that has ended has two: fell asleep and woke up. Babies'
   * entries of the same kind in the same minute share a line.
   */
  private readonly rows: Signal<TimelineRow[]> = computed(() => {
    const previousVisitMs: number | null = this.lastSeen.previousVisitAt()?.getTime() ?? null;
    const startOfTodayMs: number = this.startOfTodayMs();
    const children: ChildRow[] = this.householdService.children();
    const entries: TimelineEntryRow[] = this.shownEntries();
    const nowMs: number = Date.now();
    const rows: TimelineRow[] = groupSameMinuteLines(getEntryLines(entries)).map(
      (lines: EntryLine[]) =>
        toTimelineRow(lines, children, previousVisitMs, startOfTodayMs, nowMs),
    );
    return addSleepLanes(rows, children, this.shownBabyTabId());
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

  protected editEntry(row: TimelineRow): void {
    const isSleepGoing: boolean =
      row.kind === 'sleep' &&
      row.babies.some((baby: SleepTimelineBaby) => baby.wokeUpAtMs === null);
    if (isSleepGoing) {
      this.sleepTimerRequested.emit();
      return;
    }
    this.editRequested.emit({ view: 'edit', kind: row.kind, entryIds: getEntryIds(row) });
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

const allBabiesTabId: string = 'all';

/**
 * Under All, every entry. Under a baby's tab, that baby's entries and the notes for the whole
 * household (a note for several babies is one entry per baby, so it shows under each of theirs).
 */
function isShownEntry(entry: TimelineEntryRow, shownBabyTabId: string): boolean {
  const isAllBabiesShown: boolean = shownBabyTabId === allBabiesTabId;
  const isHouseholdNote: boolean = entry.kind === 'note' && entry.child_id === null;
  if (isAllBabiesShown || isHouseholdNote) return true;
  return entry.child_id === shownBabyTabId;
}

/** Each entry's line, newest first: one per entry, and a second for a sleep that has ended. */
function getEntryLines(entries: TimelineEntryRow[]): EntryLine[] {
  return entries
    .flatMap((entry: TimelineEntryRow): EntryLine[] => {
      const fellAsleepOrOnlyLine: EntryLine = {
        entry,
        isWakeUp: false,
        happenedAtMs: Date.parse(entry.happened_at),
      };
      const endedAt: string | null = entry.sleeps?.ended_at ?? null;
      if (endedAt === null) return [fellAsleepOrOnlyLine];
      return [{ entry, isWakeUp: true, happenedAtMs: Date.parse(endedAt) }, fellAsleepOrOnlyLine];
    })
    .sort(compareNewestFirst);
}

/**
 * Newest first. In the same minute, falling asleep goes on top and waking up at the bottom: a feed
 * at the minute they woke up came after it, and one at the minute they fell asleep came before. The
 * time wheels save whole minutes and Save with Woke up at Now saves the second, so the seconds can't tell.
 */
function compareNewestFirst(a: EntryLine, b: EntryLine): number {
  const isSameMinute: boolean = toMinute(a.happenedAtMs) === toMinute(b.happenedAtMs);
  if (isSameMinute && getOrderInMinute(a) !== getOrderInMinute(b)) {
    return getOrderInMinute(b) - getOrderInMinute(a);
  }
  return b.happenedAtMs - a.happenedAtMs;
}

/** Lower is earlier within the minute: waking up, then anything else, then falling asleep. */
function getOrderInMinute(line: EntryLine): number {
  if (line.entry.kind !== 'sleep') return 1;
  return line.isWakeUp ? 0 : 2;
}

/**
 * Puts lines of the same kind in the same minute together (for a sleep, also both falling asleep or
 * both waking up; for a note, also the same text), each group where its newest line is.
 */
function groupSameMinuteLines(lines: EntryLine[]): EntryLine[][] {
  const groups: Map<string, EntryLine[]> = new Map<string, EntryLine[]>();
  for (const line of lines) {
    const sameNote: string = line.entry.kind === 'note' ? (line.entry.note ?? '') : '';
    const groupKey: string = `${line.entry.kind}-${toMinute(line.happenedAtMs)}-${line.isWakeUp}-${sameNote}`;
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
  nowMs: number,
): TimelineRow {
  const newestLine: EntryLine = lines[0];
  const shared: Omit<TimelineRowBase, 'kind'> = {
    key: newestLine.isWakeUp ? `${newestLine.entry.id}-woke-up` : newestLine.entry.id,
    happenedAtMs: newestLine.happenedAtMs,
    timeText: formatTime(newestLine.happenedAtMs),
    dayText: formatDayHeading(newestLine.happenedAtMs, startOfTodayMs),
    isNew: lines.some((line: EntryLine) => isNewLine(line, previousVisitMs)),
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
    case 'note':
      // The Note tab won't save an empty note, but the database allows one: it shows as blank.
      return {
        ...shared,
        kind: 'note',
        ids: linesInBabyOrder.map(({ entry }: EntryLine) => entry.id),
        note: newestLine.entry.note ?? '',
        babies: linesInBabyOrder
          .filter(({ entry }: EntryLine) => entry.child_id !== null)
          .map(({ entry }: EntryLine) => getTimelineBaby(entry.child_id, children)),
      };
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
            childId: entry.sleeps.child_id,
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
  if (line.isWakeUp) return line.happenedAtMs > previousVisitMs;
  return (
    Math.max(Date.parse(line.entry.happened_at), Date.parse(line.entry.created_at)) >
    previousVisitMs
  );
}

/**
 * Each line's sleep lanes, one per shown baby in household order (just the picked baby's under
 * their tab). Going up from the oldest line, a baby
 * is asleep from their Fell asleep line to their Woke up line (or now, while the sleep is going), so
 * each lane runs exactly between those two lines.
 */
function addSleepLanes(
  rows: TimelineRow[],
  children: ChildRow[],
  shownBabyTabId: string,
): TimelineRow[] {
  const asleepChildIds: Set<string> = new Set<string>();
  const rowsWithLanes: TimelineRow[] = [];
  for (const row of [...rows].reverse()) {
    const asleepBelowChildIds: Set<string> = new Set<string>(asleepChildIds);
    if (row.kind === 'sleep') {
      for (const item of row.babies) {
        if (row.isWakeUp) asleepChildIds.delete(item.childId);
        else asleepChildIds.add(item.childId);
      }
    }
    const sleepLanes: SleepLane[] = [];
    children.forEach((child: ChildRow, index: number) => {
      const isLaneShown: boolean = shownBabyTabId === allBabiesTabId || shownBabyTabId === child.id;
      if (isLaneShown) {
        sleepLanes.push({
          color: getChildColors(child, index).color,
          isAsleepAbove: asleepChildIds.has(child.id),
          isAsleepBelow: asleepBelowChildIds.has(child.id),
        });
      }
    });
    rowsWithLanes.unshift({ ...row, sleepLanes });
  }
  return rowsWithLanes;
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

/** Every entry on the line, which its Delete removes. */
function getEntryIds(row: TimelineRow): string[] {
  if (row.kind === 'note') return row.ids;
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
