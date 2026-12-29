import { inject, Injectable, signal, WritableSignal } from '@angular/core';
import { PostgrestSingleResponse, SupabaseClient } from '@supabase/supabase-js';
import { ChildRow, SleepEntryRow, SleepSpanRow } from '../database/database-rows';
import { Database } from '../database/database.types';
import { HouseholdFeature } from './household-data.service';
import { HouseholdService } from './household.service';
import { EditedSleep, OverlapCheck } from './models';
import { getErrorMessage, runSave, SaveState } from './run-save';
import { getDataOrThrow, isSameData } from '../database/supabase-result';
import { SupabaseService } from '../database/supabase.service';
import { TimelineService } from './timeline.service';

/** Postgres unique_violation: the other phone already put this baby to sleep. */
const UNIQUE_VIOLATION: string = '23505';

/**
 * Each baby's running sleep and newest finished sleep, shared live by both phones. The baby cards,
 * the Sleeping banner and the Sleep tab read them; the timeline has every sleep.
 */
@Injectable({ providedIn: 'root' })
export class SleepService implements SaveState, HouseholdFeature {
  private readonly supabaseService: SupabaseService = inject(SupabaseService);
  private readonly supabase: SupabaseClient<Database> = this.supabaseService.client;
  private readonly householdService: HouseholdService = inject(HouseholdService);
  private readonly timelineService: TimelineService = inject(TimelineService);

  readonly runningSleeps: WritableSignal<SleepEntryRow[]> = signal<SleepEntryRow[]>([], {
    equal: isSameData,
  });
  readonly lastFinishedSleeps: WritableSignal<SleepEntryRow[]> = signal<SleepEntryRow[]>([], {
    equal: isSameData,
  });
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
      const childIds: string[] = this.householdService
        .children()
        .map((child: ChildRow) => child.id);
      const [runningSleeps, lastFinishedSleepsPerChild]: [SleepEntryRow[], SleepEntryRow[][]] =
        await Promise.all([
          this.getRunningSleeps(childIds),
          Promise.all(
            childIds.map((childId: string) => this.getLastFinishedSleepsForChild(childId)),
          ),
        ]);
      if (!isLatest()) return;
      this.runningSleeps.set(runningSleeps);
      this.lastFinishedSleeps.set(lastFinishedSleepsPerChild.flat());
      this.error.set(null);
    } catch (e) {
      if (isLatest()) this.error.set(getErrorMessage(e));
    } finally {
      if (isLatest()) this.isLoading.set(false);
    }
  }

  clear(): void {
    ++this.latestLoadId;
    this.runningSleeps.set([]);
    this.lastFinishedSleeps.set([]);
    this.isLoading.set(true);
    this.error.set(null);
  }

  clearError(): void {
    this.error.set(null);
  }

  /** The running sleep, or else the newest finished one. */
  getLatestSleepForChild(childId: string): SleepEntryRow | null {
    return this.getRunningSleepForChild(childId) ?? this.getLastFinishedSleepForChild(childId);
  }

  getRunningSleepForChild(childId: string): SleepEntryRow | null {
    return (
      this.runningSleeps().find((sleep: SleepEntryRow) => sleep.sleeps.child_id === childId) ?? null
    );
  }

  getLastFinishedSleepForChild(childId: string): SleepEntryRow | null {
    return (
      this.lastFinishedSleeps().find((sleep: SleepEntryRow) => sleep.sleeps.child_id === childId) ??
      null
    );
  }

  /**
   * The baby's sleeps that share any time with this span (one still going counts), leaving out
   * the ones being edited. Read straight from the database, so every saved sleep counts.
   */
  async getOverlappingSleepIds(overlapCheck: OverlapCheck): Promise<string[]> {
    const { childId, span, excludedTimelineEntryIds }: OverlapCheck = overlapCheck;
    const rows: SleepSpanRow[] = getDataOrThrow(
      await this.supabase
        .from('timeline_entries')
        .select('id, sleeps!inner(ended_at)')
        .eq('child_id', childId)
        .lt('happened_at', new Date(span.endMs).toISOString())
        .or(`ended_at.is.null,ended_at.gt.${new Date(span.startMs).toISOString()}`, {
          referencedTable: 'sleeps',
        }),
    );
    return rows
      .map((row: SleepSpanRow) => row.id)
      .filter((id: string) => !excludedTimelineEntryIds.includes(id));
  }

  /** Saves a sleep for each of these babies: finished with a Woke up time, running without one. */
  saveSleeps(childIds: string[], fellAsleepAt: string, wokeUpAt: string | null): Promise<boolean> {
    return this.runSave(async () => {
      const { error }: PostgrestSingleResponse<undefined> = await this.supabase.rpc('save_sleeps', {
        fell_asleep_at: new Date(fellAsleepAt).toISOString(),
        child_ids: childIds,
        woke_up_at: wokeUpAt === null ? undefined : new Date(wokeUpAt).toISOString(),
      });
      if (error && error.code !== UNIQUE_VIOLATION) throw error;
    });
  }

  /** Woke up: ends each of these babies' running sleep. */
  setSleepsEndedAt(childIds: string[], wokeUpAt: string): Promise<boolean> {
    const timelineEntryIds: string[] = childIds
      .map((childId: string) => this.getRunningSleepForChild(childId)?.id)
      .filter((id: string | undefined): id is string => id !== undefined);
    if (!timelineEntryIds.length) return Promise.resolve(true);
    return this.runSave(async () => {
      getDataOrThrow(
        await this.supabase
          .from('sleeps')
          .update({ ended_at: new Date(wokeUpAt).toISOString() })
          .in('timeline_entry_id', timelineEntryIds),
      );
    });
  }

  /** An edit: each sleep's new Fell asleep and Woke up times. */
  setSleeps(sleeps: EditedSleep[]): Promise<boolean> {
    return this.runSave(async () => {
      await Promise.all(sleeps.map((sleep: EditedSleep) => this.setSleep(sleep)));
    });
  }

  setSleepStartTime(childId: string, fellAsleepAt: string): Promise<boolean> {
    const runningSleep: SleepEntryRow | null = this.getRunningSleepForChild(childId);
    if (!runningSleep) return Promise.resolve(true);
    return this.runSave(async () => {
      getDataOrThrow(
        await this.supabase
          .from('timeline_entries')
          .update({ happened_at: new Date(fellAsleepAt).toISOString() })
          .eq('id', runningSleep.id),
      );
    });
  }

  deleteRunningSleepForChild(childId: string): Promise<boolean> {
    const runningSleep: SleepEntryRow | null = this.getRunningSleepForChild(childId);
    if (!runningSleep) return Promise.resolve(true);
    return this.runSave(async () => {
      getDataOrThrow(
        await this.supabase.from('timeline_entries').delete().eq('id', runningSleep.id),
      );
    });
  }

  private async setSleep(sleep: EditedSleep): Promise<void> {
    await Promise.all([
      this.timelineService.setEditedEntryTime(sleep.timelineEntryId, sleep.fellAsleepAt),
      this.supabase
        .from('sleeps')
        .update({ ended_at: new Date(sleep.wokeUpAt).toISOString() })
        .eq('timeline_entry_id', sleep.timelineEntryId)
        .then(getDataOrThrow),
    ]);
  }

  /** Every running sleep of these babies (one per baby at most). */
  private async getRunningSleeps(childIds: string[]): Promise<SleepEntryRow[]> {
    return getDataOrThrow(
      await this.supabase
        .from('timeline_entries')
        .select('*, sleeps!inner(*)')
        .in('child_id', childIds)
        .is('sleeps.ended_at', null),
    );
  }

  /** The baby's newest finished sleep, as a list of none or one. */
  private async getLastFinishedSleepsForChild(childId: string): Promise<SleepEntryRow[]> {
    return getDataOrThrow(
      await this.supabase
        .from('timeline_entries')
        .select('*, sleeps!inner(*)')
        .eq('child_id', childId)
        .not('sleeps.ended_at', 'is', null)
        .order('happened_at', { ascending: false })
        .limit(1),
    );
  }

  private runSave(write: () => Promise<void>): Promise<boolean> {
    return runSave(this, write, async () => {
      await Promise.all([this.load(), this.timelineService.load()]);
    });
  }
}
