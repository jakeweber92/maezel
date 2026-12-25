import { inject, Injectable, signal, WritableSignal } from '@angular/core';
import { SupabaseClient } from '@supabase/supabase-js';
import { TimelineEntryRow } from '../database/database-rows';
import { Database } from '../database/database.types';
import { getBreastfeedMinutes } from './breastfeed.service';
import { ClockService } from './clock.service';
import { HouseholdFeature } from './household-data.service';
import { HouseholdService } from './household.service';
import { BabyTotals, PEE_CONTENTS, POOP_CONTENTS } from './models';
import { getErrorMessage } from './run-save';
import { getDataOrThrow, isSameData } from '../database/supabase-result';
import { SupabaseService } from '../database/supabase.service';

/** The cards' 24 hours, plus 24 more for a sleep that started before them and is still going. */
const LOADED_HOURS: number = 48;

/** Loaded before a picked range: a sleep that started before it and ran into it. */
const HOURS_BEFORE_RANGE: number = 24;

/** A stretch of days picked on the Analytics page, from midnight to midnight. */
export interface DayRange {
  startMs: number;
  endMs: number;
}

/**
 * Every entry (running breastfeeds and sleeps too) from the last 48 hours, and each baby's totals
 * worked out from them: how many feeds, ounces, breastfeed minutes, wet and dirty diapers, and how
 * long asleep. The baby cards read the last 24 hours. The Analytics page loads the days it shows
 * into `rangeEntries` (with `loadRange`), kept live the same way.
 */
@Injectable({ providedIn: 'root' })
export class TotalsService implements HouseholdFeature {
  private readonly supabase: SupabaseClient<Database> = inject(SupabaseService).client;
  private readonly householdService: HouseholdService = inject(HouseholdService);
  private readonly clock: ClockService = inject(ClockService);

  readonly entries: WritableSignal<TimelineEntryRow[]> = signal<TimelineEntryRow[]>([], {
    equal: isSameData,
  });
  /** The entries in the range the Analytics page shows (and the day before it, for sleeps). */
  readonly rangeEntries: WritableSignal<TimelineEntryRow[]> = signal<TimelineEntryRow[]>([], {
    equal: isSameData,
  });
  readonly isLoading: WritableSignal<boolean> = signal(true);
  readonly error: WritableSignal<string | null> = signal<string | null>(null);

  /** Incremented per load(), so a slow older load can't overwrite a newer one. */
  private latestLoadId: number = 0;
  private latestRangeLoadId: number = 0;
  /** The range the Analytics page last asked for; reloaded with everything else while it's set. */
  private loadedRange: DayRange | null = null;

  async load(): Promise<void> {
    const householdId: string | null = this.householdService.householdId();
    if (!householdId) {
      this.isLoading.set(false);
      return;
    }
    if (this.loadedRange) void this.loadRange(this.loadedRange);
    const loadId: number = ++this.latestLoadId;
    const isLatest: () => boolean = (): boolean => loadId === this.latestLoadId;
    const nowMs: number = this.clock.nowMs();
    try {
      const entries: TimelineEntryRow[] = await this.getEntries(
        householdId,
        nowMs - LOADED_HOURS * 3600000,
        nowMs,
      );
      if (!isLatest()) return;
      this.entries.set(entries);
      this.error.set(null);
    } catch (e) {
      if (isLatest()) this.error.set(getErrorMessage(e));
    } finally {
      if (isLatest()) this.isLoading.set(false);
    }
  }

  /** Loads the entries for the days the Analytics page shows, and keeps them live. */
  async loadRange(range: DayRange): Promise<void> {
    this.loadedRange = range;
    const householdId: string | null = this.householdService.householdId();
    if (!householdId) return;
    const loadId: number = ++this.latestRangeLoadId;
    try {
      const entries: TimelineEntryRow[] = await this.getEntries(
        householdId,
        range.startMs - HOURS_BEFORE_RANGE * 3600000,
        range.endMs,
      );
      if (loadId !== this.latestRangeLoadId) return;
      this.rangeEntries.set(entries);
      this.error.set(null);
    } catch (e) {
      if (loadId === this.latestRangeLoadId) this.error.set(getErrorMessage(e));
    }
  }

  /** The Analytics page closed: stop reloading its range. */
  clearRange(): void {
    ++this.latestRangeLoadId;
    this.loadedRange = null;
    this.rangeEntries.set([]);
  }

  clear(): void {
    ++this.latestLoadId;
    ++this.latestRangeLoadId;
    this.loadedRange = null;
    this.rangeEntries.set([]);
    this.entries.set([]);
    this.isLoading.set(true);
    this.error.set(null);
  }

  clearError(): void {
    this.error.set(null);
  }

  /** The baby's totals in the last 48 hours' entries, from `startMs` up to `endMs`. */
  getTotalsForChild(childId: string, startMs: number, endMs: number, nowMs: number): BabyTotals {
    return getTotals(this.entries(), childId, startMs, endMs, nowMs);
  }

  /** Every entry from `fromMs` up to `toMs`, oldest first. */
  private async getEntries(
    householdId: string,
    fromMs: number,
    toMs: number,
  ): Promise<TimelineEntryRow[]> {
    return getDataOrThrow(
      await this.supabase
        .from('timeline_entries')
        .select('*, bottle_feeds(*), breastfeeds(*), diaper_changes(*), sleeps(*)')
        .eq('household_id', householdId)
        .gte('happened_at', new Date(fromMs).toISOString())
        .lt('happened_at', new Date(toMs).toISOString())
        .order('happened_at'),
    );
  }
}

/** The baby's totals in these entries, from `startMs` up to `endMs`. */
export function getTotals(
  entries: TimelineEntryRow[],
  childId: string,
  startMs: number,
  endMs: number,
  nowMs: number,
): BabyTotals {
  const totals: BabyTotals = {
    feedCount: 0,
    bottleOz: 0,
    breastfeedMinutes: 0,
    peeCount: 0,
    poopCount: 0,
    sleepMinutes: 0,
  };
  for (const entry of entries) {
    const happenedAtMs: number = Date.parse(entry.happened_at);
    const isThisChild: boolean = entry.child_id === childId;
    const isInStretch: boolean = happenedAtMs >= startMs && happenedAtMs < endMs;
    if (isThisChild && isInStretch && entry.bottle_feeds) {
      totals.feedCount += 1;
      totals.bottleOz += entry.bottle_feeds.oz;
    }
    if (isThisChild && isInStretch && entry.breastfeeds) {
      totals.feedCount += 1;
      totals.breastfeedMinutes += getBreastfeedMinutes(entry.happened_at, entry.breastfeeds, nowMs);
    }
    if (isThisChild && isInStretch && entry.diaper_changes) {
      const isPee: boolean = PEE_CONTENTS.includes(entry.diaper_changes.contents);
      const isPoop: boolean = POOP_CONTENTS.includes(entry.diaper_changes.contents);
      if (isPee) totals.peeCount += 1;
      if (isPoop) totals.poopCount += 1;
    }
    if (isThisChild && entry.sleeps) {
      totals.sleepMinutes += getSleepMinutesInStretch(entry, startMs, endMs, nowMs);
    }
  }
  return totals;
}

/** The part of the sleep between `startMs` and `endMs`; a sleep still going ends now. */
function getSleepMinutesInStretch(
  sleep: TimelineEntryRow,
  startMs: number,
  endMs: number,
  nowMs: number,
): number {
  const fellAsleepAtMs: number = Date.parse(sleep.happened_at);
  const wokeUpAtMs: number = sleep.sleeps?.ended_at ? Date.parse(sleep.sleeps.ended_at) : nowMs;
  const overlapStartMs: number = Math.max(fellAsleepAtMs, startMs);
  const overlapEndMs: number = Math.min(wokeUpAtMs, endMs);
  if (overlapEndMs > overlapStartMs) {
    return Math.round((overlapEndMs - overlapStartMs) / 60000);
  }
  return 0;
}
