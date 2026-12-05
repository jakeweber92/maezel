import { Component, computed, inject, Signal } from '@angular/core';
import { ClockService } from '../../core/clock.service';
import { TimelineService } from '../../core/timeline.service';
import { HouseholdService } from '../../core/household.service';
import { LastSeenService } from '../last-seen.service';
import { describeBottle, describeDiaperChange, getChildColors } from '../../core/child-display';
import { getBreastfeedMinutes } from '../../core/breastfeed.service';
import { formatDayAndTime, formatDayHeading, formatTime, getStartOfDayMs } from '../../core/time';
import { ChildRow, TimelineEntryRow } from '../../database/database-rows';
import { TimelineEntry } from './timeline-entry';
import { TimelineBaby, TimelineDay, TimelineRow, TimelineRowBase } from './timeline.model';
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

  private readonly rows: Signal<TimelineRow[]> = computed(() => {
    const previousVisitMs: number | null = this.lastSeen.previousVisitAt()?.getTime() ?? null;
    const startOfTodayMs: number = this.startOfTodayMs();
    const children: ChildRow[] = this.householdService.children();
    const memberNamesByUserId: Record<string, string> = this.householdService.memberNamesByUserId();
    return this.timelineService
      .finishedEntries()
      .map((entry: TimelineEntryRow) =>
        toTimelineRow(entry, children, previousVisitMs, startOfTodayMs, memberNamesByUserId),
      );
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
    const isConfirmed: boolean = await this.confirmDialog.ask({
      header: `Delete ${getEntryDescription(row)} at ${row.timeText}?`,
      message: "It's removed for everyone in your household.",
      confirmText: 'Delete',
    });
    if (!isConfirmed) return;
    await this.timelineService.deleteTimelineEntry(row.id); // on failure, timelineService.error shows the message
  }
}

/** The entry as the timeline shows it: what every row has, then its kind's own fields. */
/** The entry as the timeline shows it: what every row has, then its kind's own fields. */
function toTimelineRow(
  entry: TimelineEntryRow,
  children: ChildRow[],
  previousVisitMs: number | null,
  startOfTodayMs: number,
  memberNamesByUserId: Record<string, string>,
): TimelineRow {
  // "New" = happened OR was logged after this device last looked (catches back-dated entries too).
  const isNew: boolean =
    previousVisitMs !== null &&
    Math.max(Date.parse(entry.happened_at), Date.parse(entry.created_at)) > previousVisitMs;
  const loggedBy: string | null = entry.created_by
    ? (memberNamesByUserId[entry.created_by] ?? null)
    : null;
  const shared: Omit<TimelineRowBase, 'kind'> = {
    id: entry.id,
    happenedAtMs: Date.parse(entry.happened_at),
    timeText: formatTime(entry.happened_at),
    dayText: formatDayHeading(entry.happened_at, startOfTodayMs),
    isNew,
    note: entry.note,
    loggedBy,
    gapAboveText: null,
  };
  // A bottle, breastfeed or diaper entry is saved with its kind's row in one transaction
  // (save_bottles, save_breastfeed, save_diaper_changes), so a missing one means the data is
  // broken, not still on its way.
  switch (entry.kind) {
    case 'note':
      // The Note tab won't save an empty note, but the database allows one: it shows as blank.
      return { ...shared, kind: 'note', note: entry.note ?? '' };
    case 'bottle': {
      if (!entry.bottle_feeds) throw new Error(`Bottle entry ${entry.id} has no bottle_feeds row`);
      return {
        ...shared,
        kind: 'bottle',
        baby: getTimelineBaby(entry, children),
        oz: entry.bottle_feeds.oz,
        milk: entry.bottle_feeds.milk,
      };
    }
    case 'breast': {
      if (!entry.breastfeeds)
        throw new Error(`Breastfeed entry ${entry.id} has no breastfeeds row`);
      return {
        ...shared,
        kind: 'breast',
        baby: getTimelineBaby(entry, children),
        minutes: getBreastfeedMinutes(entry.happened_at, entry.breastfeeds, Date.now()),
      };
    }
    case 'diaper': {
      if (!entry.diaper_changes)
        throw new Error(`Diaper entry ${entry.id} has no diaper_changes row`);
      return {
        ...shared,
        kind: 'diaper',
        baby: getTimelineBaby(entry, children),
        contents: entry.diaper_changes.contents,
      };
    }
  }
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
      gapAboveText: rowAbove ? formatGap(rowAbove.happenedAtMs - row.happenedAtMs) : null,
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

/** "Baby A's wet diaper", "Baby A's 4 oz formula bottle", "Baby A's 14 min breastfeed" or "the note". */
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
  }
}

const oneHourMs: number = 60 * 60 * 1000;

/** "~1 hour", "~2 hours", ... rounded to the nearest hour; none for a gap under an hour. */
function formatGap(gapMs: number): string | null {
  if (gapMs < oneHourMs) return null;
  const hours: number = Math.round(gapMs / oneHourMs);
  return hours === 1 ? '~1 hour' : `~${hours} hours`;
}
