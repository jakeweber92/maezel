import { inject, Injectable, signal, WritableSignal } from '@angular/core';
import { PostgrestSingleResponse, SupabaseClient } from '@supabase/supabase-js';
import { ChildRow, SleepEntryRow } from '../database/database-rows';
import { Database } from '../database/database.types';
import { HouseholdFeature } from './household-data.service';
import { HouseholdService } from './household.service';
import { getErrorMessage, runSave, SaveState } from './run-save';
import { getDataOrThrow, isSameData } from '../database/supabase-result';
import { SupabaseService } from '../database/supabase.service';
import { TimelineService } from './timeline.service';

/** Postgres unique_violation: the other phone already put this baby to sleep. */
const UNIQUE_VIOLATION: string = '23505';

/**
 * Each baby's newest sleep, shared live by both phones: still going (asleep) or finished (awake
 * since it ended). The baby cards and the Sleep tab read it; the timeline has every sleep.
 */
@Injectable({ providedIn: 'root' })
export class SleepService implements SaveState, HouseholdFeature {
  private readonly supabaseService: SupabaseService = inject(SupabaseService);
  private readonly supabase: SupabaseClient<Database> = this.supabaseService.client;
  private readonly householdService: HouseholdService = inject(HouseholdService);
  private readonly timelineService: TimelineService = inject(TimelineService);

  readonly latestSleeps: WritableSignal<SleepEntryRow[]> = signal<SleepEntryRow[]>([], {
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
      const sleepsPerChild: SleepEntryRow[][] = await Promise.all(
        this.householdService
          .children()
          .map((child: ChildRow) => this.getLatestSleepsForChild(child.id)),
      );
      if (!isLatest()) return;
      this.latestSleeps.set(sleepsPerChild.flat());
      this.error.set(null);
    } catch (e) {
      if (isLatest()) this.error.set(getErrorMessage(e));
    } finally {
      if (isLatest()) this.isLoading.set(false);
    }
  }

  clear(): void {
    ++this.latestLoadId;
    this.latestSleeps.set([]);
    this.isLoading.set(true);
    this.error.set(null);
  }

  clearError(): void {
    this.error.set(null);
  }

  getLatestSleepForChild(childId: string): SleepEntryRow | null {
    return (
      this.latestSleeps().find((sleep: SleepEntryRow) => sleep.sleeps.child_id === childId) ?? null
    );
  }

  getRunningSleepForChild(childId: string): SleepEntryRow | null {
    const latestSleep: SleepEntryRow | null = this.getLatestSleepForChild(childId);
    return latestSleep && latestSleep.sleeps.ended_at === null ? latestSleep : null;
  }

  /** Starts a sleep for each of these babies (Start Sleep, Start Both / Start All). */
  saveSleeps(childIds: string[], fellAsleepAt: string): Promise<boolean> {
    return this.runSave(async () => {
      const { error }: PostgrestSingleResponse<undefined> = await this.supabase.rpc('save_sleeps', {
        fell_asleep_at: new Date(fellAsleepAt).toISOString(),
        child_ids: childIds,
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

  /** The baby's newest sleep, as a list of none or one. */
  private async getLatestSleepsForChild(childId: string): Promise<SleepEntryRow[]> {
    return getDataOrThrow(
      await this.supabase
        .from('timeline_entries')
        .select('*, sleeps!inner(*)')
        .eq('child_id', childId)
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
