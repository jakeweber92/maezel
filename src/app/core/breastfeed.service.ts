import { inject, Injectable, signal, WritableSignal } from '@angular/core';
import { PostgrestSingleResponse, SupabaseClient } from '@supabase/supabase-js';
import { ClockService } from './clock.service';
import {
  BreastfeedRow,
  ChildRow,
  RunningBreastfeedRow,
  TimelineEntryRow,
} from '../database/database-rows';
import { Database, TablesUpdate } from '../database/database.types';
import { HouseholdFeature } from './household-data.service';
import { HouseholdService } from './household.service';
import { EditedBreastfeed, UnsavedBreastfeed } from './models';
import { getErrorMessage, runSave, SaveState } from './run-save';
import { getDataOrThrow, isSameData } from '../database/supabase-result';
import { SupabaseService } from '../database/supabase.service';
import { TimelineService } from './timeline.service';

/** Postgres unique_violation: the other phone already started this baby's breastfeed. */
const UNIQUE_VIOLATION: string = '23505';
export const MAX_BREASTFEED_MINUTES: number = 120;

/**
 * The breastfeeds still going (the Breast tab's stopwatches), shared live by both phones: one
 * breastfeed timeline entry per baby. Done & save ends them, and they move to the timeline.
 */
@Injectable({ providedIn: 'root' })
export class BreastfeedService implements SaveState, HouseholdFeature {
  private readonly supabaseService: SupabaseService = inject(SupabaseService);
  private readonly supabase: SupabaseClient<Database> = this.supabaseService.client;
  private readonly householdService: HouseholdService = inject(HouseholdService);
  private readonly timelineService: TimelineService = inject(TimelineService);
  private readonly clock: ClockService = inject(ClockService);

  readonly runningBreastfeeds: WritableSignal<RunningBreastfeedRow[]> = signal<
    RunningBreastfeedRow[]
  >([], { equal: isSameData });
  readonly isLoading: WritableSignal<boolean> = signal(true);
  readonly isSaving: WritableSignal<boolean> = signal(false);
  readonly error: WritableSignal<string | null> = signal<string | null>(null);

  /** Incremented per load(), so a slow older load can't overwrite a newer one. */
  private latestLoadId: number = 0;

  async load(): Promise<void> {
    const householdId: string | null = this.householdService.householdId();
    if (!householdId) {
      this.isLoading.set(false);
      return;
    }
    const loadId: number = ++this.latestLoadId;
    const isLatest: () => boolean = (): boolean => loadId === this.latestLoadId;
    try {
      const rows: RunningBreastfeedRow[] = getDataOrThrow(
        await this.supabase
          .from('timeline_entries')
          .select('*, breastfeeds!inner(*)')
          .is('breastfeeds.ended_at', null)
          .eq('household_id', householdId)
          .order('happened_at', { ascending: true }),
      );
      if (!isLatest()) return;
      this.runningBreastfeeds.set(rows);
      this.error.set(null);
    } catch (e) {
      if (isLatest()) this.error.set(getErrorMessage(e));
    } finally {
      if (isLatest()) this.isLoading.set(false);
    }
  }

  clear(): void {
    ++this.latestLoadId;
    this.runningBreastfeeds.set([]);
    this.isLoading.set(true);
    this.error.set(null);
  }

  clearError(): void {
    this.error.set(null);
  }

  getRunningBreastfeedForChild(childId: string): RunningBreastfeedRow | null {
    return (
      this.runningBreastfeeds().find(
        (runningBreastfeed: RunningBreastfeedRow) =>
          runningBreastfeed.breastfeeds.child_id === childId,
      ) ?? null
    );
  }

  isStopwatchCountingForChild(childId: string): boolean {
    const runningBreastfeed: RunningBreastfeedRow | null =
      this.getRunningBreastfeedForChild(childId);
    return runningBreastfeed !== null && isStopwatchCounting(runningBreastfeed);
  }

  getStopwatchMsForChild(childId: string, nowMs: number = this.clock.nowMs()): number {
    const runningBreastfeed: RunningBreastfeedRow | null =
      this.getRunningBreastfeedForChild(childId);
    if (!runningBreastfeed) return 0;
    return getBreastfeedMs(runningBreastfeed.happened_at, runningBreastfeed.breastfeeds, nowMs);
  }

  toggleStopwatch(unsavedBreastfeed: UnsavedBreastfeed): Promise<boolean> {
    const tappedAt: string = new Date().toISOString(); // the tap, not when the network answers
    return this.runSave(async () => {
      const runningBreastfeed: RunningBreastfeedRow | null = this.getRunningBreastfeedForChild(
        unsavedBreastfeed.childId,
      );
      if (runningBreastfeed && isStopwatchCounting(runningBreastfeed)) {
        await this.pauseStopwatch(runningBreastfeed, tappedAt);
      } else {
        await this.startOrResumeStopwatch(unsavedBreastfeed, tappedAt);
      }
    });
  }

  /** Pause Both / Resume Both on these feeds: if any is counting, they all pause; otherwise all go on. */
  toggleAllStopwatches(
    runningBreastfeeds: RunningBreastfeedRow[],
    unsavedBreastfeeds: UnsavedBreastfeed[],
  ): Promise<boolean> {
    const tappedAt: string = new Date().toISOString();
    return this.runSave(async () => {
      const countingBreastfeeds: RunningBreastfeedRow[] =
        runningBreastfeeds.filter(isStopwatchCounting);
      if (countingBreastfeeds.length) {
        await Promise.all(
          countingBreastfeeds.map((runningBreastfeed: RunningBreastfeedRow) =>
            this.pauseStopwatch(runningBreastfeed, tappedAt),
          ),
        );
      } else {
        await Promise.all(
          unsavedBreastfeeds.map((unsavedBreastfeed: UnsavedBreastfeed) =>
            this.startOrResumeStopwatch(unsavedBreastfeed, tappedAt),
          ),
        );
      }
    });
  }

  /** The New tab's Start: starts each baby's stopwatch, or resumes the one already going. */
  startStopwatches(unsavedBreastfeeds: UnsavedBreastfeed[]): Promise<boolean> {
    const tappedAt: string = new Date().toISOString();
    return this.runSave(async () => {
      await Promise.all(
        unsavedBreastfeeds.map((unsavedBreastfeed: UnsavedBreastfeed) =>
          this.startOrResumeStopwatch(unsavedBreastfeed, tappedAt),
        ),
      );
    });
  }

  /** Keeps the start: the rest of the time since then becomes paused time. */
  setStopwatchMinutes(childId: string, minutes: number): Promise<boolean> {
    const changedAtMs: number = Date.now();
    const runningBreastfeed: RunningBreastfeedRow | null =
      this.getRunningBreastfeedForChild(childId);
    if (!runningBreastfeed) return Promise.resolve(true);
    return this.runSave(async () => {
      const msSinceStart: number = changedAtMs - Date.parse(runningBreastfeed.happened_at);
      // Rounded down, so it shows at least the minutes picked (not 19:59 for 20).
      const pausedSeconds: number = Math.floor(Math.max(0, msSinceStart - minutes * 60000) / 1000);

      if (runningBreastfeed.breastfeeds.paused_since) {
        await this.setBreastfeed(runningBreastfeed.id, {
          paused_seconds: pausedSeconds,
          paused_since: new Date(changedAtMs).toISOString(),
        });
        return;
      }

      await this.setBreastfeed(runningBreastfeed.id, { paused_seconds: pausedSeconds });
    });
  }

  /** Keeps the paused time: the stopwatch moves with the start. */
  setStopwatchStartTime(childId: string, startedAt: string): Promise<boolean> {
    const runningBreastfeed: RunningBreastfeedRow | null =
      this.getRunningBreastfeedForChild(childId);
    if (!runningBreastfeed) return Promise.resolve(true);
    return this.runSave(async () => {
      getDataOrThrow(
        await this.supabase
          .from('timeline_entries')
          .update({ happened_at: new Date(startedAt).toISOString() })
          .eq('id', runningBreastfeed.id),
      );
    });
  }

  /** Done & Save: ends each of these feeds going. */
  finishBreastfeeds(timelineEntryIds: string[]): Promise<boolean> {
    if (!timelineEntryIds.length) return Promise.resolve(true);
    const finishedAtMs: number = Date.now();
    return this.runSave(async () => {
      // A live-sync reload that began before a Start was saved could have dropped it locally.
      await this.load();
      const finishedBreastfeeds: RunningBreastfeedRow[] = this.runningBreastfeeds().filter(
        (runningBreastfeed: RunningBreastfeedRow) =>
          timelineEntryIds.includes(runningBreastfeed.id),
      );
      const tooLongBreastfeed: RunningBreastfeedRow | undefined = finishedBreastfeeds.find(
        (runningBreastfeed: RunningBreastfeedRow) =>
          getBreastfeedMinutes(
            runningBreastfeed.happened_at,
            runningBreastfeed.breastfeeds,
            finishedAtMs,
          ) > MAX_BREASTFEED_MINUTES,
      );
      if (tooLongBreastfeed) {
        throw new Error(this.getTooLongMessage(tooLongBreastfeed.breastfeeds.child_id));
      }
      await Promise.all(
        finishedBreastfeeds.map((runningBreastfeed: RunningBreastfeedRow) =>
          this.finishBreastfeed(runningBreastfeed, finishedAtMs),
        ),
      );
    });
  }

  /** The New tab's Save: a finished breastfeed for each baby with a picked length. */
  savePastBreastfeeds(unsavedBreastfeeds: UnsavedBreastfeed[]): Promise<boolean> {
    const finishedAtMs: number = Date.now();
    return this.runSave(async () => {
      await Promise.all(
        unsavedBreastfeeds.map((unsavedBreastfeed: UnsavedBreastfeed) =>
          this.saveUnstartedBreastfeed(unsavedBreastfeed, finishedAtMs),
        ),
      );
    });
  }

  /** An edit: each feed's new start and length. The paused time is kept, so it ends that much later. */
  setFinishedBreastfeeds(
    finishedBreastfeeds: TimelineEntryRow[],
    editedBreastfeeds: EditedBreastfeed[],
  ): Promise<boolean> {
    return this.runSave(async () => {
      await Promise.all(
        editedBreastfeeds.map((editedBreastfeed: EditedBreastfeed) => {
          const pausedSeconds: number =
            finishedBreastfeeds.find(
              (entry: TimelineEntryRow) => entry.id === editedBreastfeed.timelineEntryId,
            )?.breastfeeds?.paused_seconds ?? 0;
          return this.setFinishedBreastfeed(editedBreastfeed, pausedSeconds);
        }),
      );
    });
  }

  /**
   * Resume on a finished feed: it's going again, paused since it ended, so its time carries on
   * from what it was. A baby can only have one feed going.
   */
  reopenBreastfeed(finishedBreastfeed: TimelineEntryRow): Promise<boolean> {
    return this.runSave(async () => {
      const childId: string | null = finishedBreastfeed.child_id;
      const endedAt: string | null = finishedBreastfeed.breastfeeds?.ended_at ?? null;
      if (childId !== null && this.getRunningBreastfeedForChild(childId)) {
        throw new Error(this.getAlreadyFeedingMessage(childId));
      }
      const { error }: PostgrestSingleResponse<null> = await this.supabase
        .from('breastfeeds')
        .update({ ended_at: null, paused_since: getEarlierTime(endedAt, new Date().toISOString()) })
        .eq('timeline_entry_id', finishedBreastfeed.id);
      if (error && error.code === UNIQUE_VIOLATION && childId !== null) {
        throw new Error(this.getAlreadyFeedingMessage(childId));
      }
      if (error) throw error;
    });
  }

  /** Remove or Discard: these feeds going are thrown away. */
  deleteBreastfeeds(timelineEntryIds: string[]): Promise<boolean> {
    if (!timelineEntryIds.length) return Promise.resolve(true);
    return this.runSave(() => this.deleteTimelineEntries(timelineEntryIds));
  }

  /** Under half a minute is thrown away instead of saved. */
  private async finishBreastfeed(
    runningBreastfeed: RunningBreastfeedRow,
    finishedAtMs: number,
  ): Promise<void> {
    const minutes: number = getBreastfeedMinutes(
      runningBreastfeed.happened_at,
      runningBreastfeed.breastfeeds,
      finishedAtMs,
    );
    if (minutes === 0) {
      await this.deleteTimelineEntries([runningBreastfeed.id]);
      return;
    }
    const endedAt: string =
      runningBreastfeed.breastfeeds.paused_since ?? new Date(finishedAtMs).toISOString();
    getDataOrThrow(
      await this.supabase.rpc('finish_breastfeed', {
        timeline_entry_id: runningBreastfeed.id,
        ended_at: endedAt,
      }),
    );
  }

  private async saveUnstartedBreastfeed(
    unsavedBreastfeed: UnsavedBreastfeed,
    finishedAtMs: number,
  ): Promise<void> {
    const minutes: number = unsavedBreastfeed.unsavedMinutes;
    if (minutes === 0) return;
    const startedAtMs: number = getUnsavedStartMs(unsavedBreastfeed, finishedAtMs);
    getDataOrThrow(
      await this.supabase.rpc('save_breastfeed', {
        child_id: unsavedBreastfeed.childId,
        started_at: new Date(startedAtMs).toISOString(),
        paused_seconds: 0,
        ended_at: new Date(startedAtMs + minutes * 60000).toISOString(),
      }),
    );
  }

  private async setFinishedBreastfeed(
    editedBreastfeed: EditedBreastfeed,
    pausedSeconds: number,
  ): Promise<void> {
    const startedAtMs: number = Date.parse(editedBreastfeed.startedAt);
    const endedAtMs: number = startedAtMs + pausedSeconds * 1000 + editedBreastfeed.minutes * 60000;
    await Promise.all([
      this.supabase
        .from('timeline_entries')
        .update({ happened_at: new Date(startedAtMs).toISOString() })
        .eq('id', editedBreastfeed.timelineEntryId)
        .then(getDataOrThrow),
      this.setBreastfeed(editedBreastfeed.timelineEntryId, {
        ended_at: new Date(endedAtMs).toISOString(),
      }),
    ]);
  }

  /**
   * Carries on from what the stopwatch shows (the minutes picked, or 0:00); the gap from a picked
   * start to now is paused time. If the other phone started this baby first, theirs is kept.
   */
  private async startStopwatch(
    unsavedBreastfeed: UnsavedBreastfeed,
    tappedAt: string,
  ): Promise<void> {
    const tappedAtMs: number = Date.parse(tappedAt);
    const startedAtMs: number = getUnsavedStartMs(unsavedBreastfeed, tappedAtMs);
    const countedMs: number = unsavedBreastfeed.unsavedMinutes * 60000;
    const pausedMs: number = Math.max(0, tappedAtMs - startedAtMs - countedMs);
    const { error }: PostgrestSingleResponse<string> = await this.supabase.rpc('save_breastfeed', {
      child_id: unsavedBreastfeed.childId,
      started_at: new Date(startedAtMs).toISOString(),
      paused_seconds: Math.floor(pausedMs / 1000),
    });
    if (error && error.code !== UNIQUE_VIOLATION) throw error;
  }

  private pauseStopwatch(runningBreastfeed: RunningBreastfeedRow, pausedAt: string): Promise<void> {
    return this.setBreastfeed(runningBreastfeed.id, { paused_since: pausedAt });
  }

  private startOrResumeStopwatch(
    unsavedBreastfeed: UnsavedBreastfeed,
    tappedAt: string,
  ): Promise<void> {
    const runningBreastfeed: RunningBreastfeedRow | null = this.getRunningBreastfeedForChild(
      unsavedBreastfeed.childId,
    );
    if (runningBreastfeed) {
      return this.resumeStopwatch(runningBreastfeed, tappedAt);
    }
    return this.startStopwatch(unsavedBreastfeed, tappedAt);
  }

  private resumeStopwatch(
    runningBreastfeed: RunningBreastfeedRow,
    resumedAt: string,
  ): Promise<void> {
    const pausedSince: string | null = runningBreastfeed.breastfeeds.paused_since;
    const pausedMs: number = pausedSince ? Date.parse(resumedAt) - Date.parse(pausedSince) : 0;
    return this.setBreastfeed(runningBreastfeed.id, {
      paused_seconds: runningBreastfeed.breastfeeds.paused_seconds + Math.round(pausedMs / 1000),
      paused_since: null,
    });
  }

  private async setBreastfeed(
    timelineEntryId: string,
    changes: TablesUpdate<'breastfeeds'>,
  ): Promise<void> {
    getDataOrThrow(
      await this.supabase
        .from('breastfeeds')
        .update(changes)
        .eq('timeline_entry_id', timelineEntryId),
    );
  }

  private async deleteTimelineEntries(timelineEntryIds: string[]): Promise<void> {
    getDataOrThrow(
      await this.supabase.from('timeline_entries').delete().in('id', timelineEntryIds),
    );
  }

  getTooLongMessage(childId: string): string {
    const name: string =
      this.householdService.children().find((child: ChildRow) => child.id === childId)?.name ??
      'This baby';
    return `${name}'s feed can't be longer than ${MAX_BREASTFEED_MINUTES} minutes. Fix the time or the start.`;
  }

  private getAlreadyFeedingMessage(childId: string): string {
    const name: string =
      this.householdService.children().find((child: ChildRow) => child.id === childId)?.name ??
      'This baby';
    return `${name} already has a feed going. Finish it first.`;
  }

  private runSave(write: () => Promise<void>): Promise<boolean> {
    return runSave(this, write, async () => {
      await Promise.all([this.load(), this.timelineService.load()]);
    });
  }
}

/** The limit, and no more than the time since the start (so a feed can't end in the future). */
export function getMaxBreastfeedMinutes(startedAt: string | null, nowMs: number): number {
  if (!startedAt) return MAX_BREASTFEED_MINUTES;
  const minutesSinceStart: number = Math.floor((nowMs - Date.parse(startedAt)) / 60000);
  return Math.min(minutesSinceStart, MAX_BREASTFEED_MINUTES);
}

/** (when it ended, or when paused, or now) − start − paused time */
function getBreastfeedMs(startedAt: string, breastfeed: BreastfeedRow, nowMs: number): number {
  const startedAtMs: number = Date.parse(startedAt);
  const pausedMs: number = breastfeed.paused_seconds * 1000;

  if (breastfeed.ended_at) {
    return Math.max(0, Date.parse(breastfeed.ended_at) - startedAtMs - pausedMs);
  }

  if (breastfeed.paused_since) {
    return Math.max(0, Date.parse(breastfeed.paused_since) - startedAtMs - pausedMs);
  }

  return Math.max(0, nowMs - startedAtMs - pausedMs);
}

export function getBreastfeedMinutes(
  startedAt: string,
  breastfeed: BreastfeedRow,
  nowMs: number,
): number {
  return Math.round(getBreastfeedMs(startedAt, breastfeed, nowMs) / 60000);
}

/** Whichever of the two times is earlier; the second when the first is null. */
function getEarlierTime(time: string | null, otherTime: string): string {
  if (time !== null && Date.parse(time) < Date.parse(otherTime)) return time;
  return otherTime;
}

function isStopwatchCounting(runningBreastfeed: RunningBreastfeedRow): boolean {
  return runningBreastfeed.breastfeeds.paused_since === null;
}

/** The start picked, or (with none picked) the minutes picked before `nowMs`. */
function getUnsavedStartMs(unsavedBreastfeed: UnsavedBreastfeed, nowMs: number): number {
  if (unsavedBreastfeed.unsavedStartedAt) {
    return Date.parse(unsavedBreastfeed.unsavedStartedAt);
  }
  return nowMs - unsavedBreastfeed.unsavedMinutes * 60000;
}
