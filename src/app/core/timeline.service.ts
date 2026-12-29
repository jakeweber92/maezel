import { inject, Injectable, signal, WritableSignal } from '@angular/core';
import { PostgrestSingleResponse, SupabaseClient } from '@supabase/supabase-js';
import {
  BottleFeedRow,
  ChildRow,
  TimelineEntryEditRow,
  TimelineEntryRow,
} from '../database/database-rows';
import { Database } from '../database/database.types';
import { AuthService } from './auth.service';
import { HouseholdFeature } from './household-data.service';
import { HouseholdService } from './household.service';
import {
  BottleToSave,
  DiaperChangeToSave,
  DiaperContents,
  EditedBottle,
  EditedDiaperChange,
  PEE_CONTENTS,
  POOP_CONTENTS,
} from './models';
import { getErrorMessage, runSave, SaveState } from './run-save';
import { getDataOrThrow, isSameData } from '../database/supabase-result';
import { SupabaseService } from '../database/supabase.service';

/** How many timeline entries a page loads: the first screenful, then each scroll near the bottom. */
const PAGE_SIZE: number = 30;

/**
 * The finished timeline entries (bottles, breastfeeds, diaper changes, sleeps and notes), newest
 * first, a page at a time; saves and edits bottles, diaper changes and notes, and deletes entries.
 */
// TODO(offline): writes go straight to Supabase and fail without signal.
@Injectable({ providedIn: 'root' })
export class TimelineService implements SaveState, HouseholdFeature {
  private readonly supabaseService: SupabaseService = inject(SupabaseService);
  private readonly supabase: SupabaseClient<Database> = this.supabaseService.client;
  private readonly householdService: HouseholdService = inject(HouseholdService);
  private readonly authService: AuthService = inject(AuthService);

  readonly finishedEntries: WritableSignal<TimelineEntryRow[]> = signal<TimelineEntryRow[]>([], {
    equal: isSameData,
  });
  /** True while there are older entries than the ones loaded. */
  readonly hasMoreEntries: WritableSignal<boolean> = signal(false);

  readonly isLoading: WritableSignal<boolean> = signal(true);
  readonly isSaving: WritableSignal<boolean> = signal(false);
  readonly error: WritableSignal<string | null> = signal<string | null>(null);

  /**
   * Each baby's newest finished feed, bottle, pee and poop, newest first: what the baby cards and
   * the bottle pre-fill read. Loaded on their own, so they don't depend on how far the timeline has
   * been scrolled.
   */
  private readonly latestEntries: WritableSignal<TimelineEntryRow[]> = signal<TimelineEntryRow[]>(
    [],
    {
      equal: isSameData,
    },
  );

  /** Incremented per load(), so a slow older load can't overwrite a newer one. */
  private latestLoadId: number = 0;
  /** How many pages are loaded: reloads load this many, so scrolling back keeps your place. */
  private loadedPageCount: number = 1;

  /**
   * Loads the entries (on start, after a save, and on live sync): the newest entries, as many
   * pages as are loaded. Also loads each baby's latest entries.
   */
  async load(): Promise<void> {
    const householdId: string | null = this.householdService.householdId();
    if (!householdId) {
      this.isLoading.set(false);
      return;
    }
    const loadId: number = ++this.latestLoadId;
    const isLatest: () => boolean = (): boolean => loadId === this.latestLoadId;
    const loadedPageCount: number = this.loadedPageCount;
    const entryCount: number = loadedPageCount * PAGE_SIZE;
    try {
      const [result, latestEntries]: [
        PostgrestSingleResponse<TimelineEntryRow[]>,
        TimelineEntryRow[],
      ] = await Promise.all([
        this.supabase
          .from('timeline_entries')
          .select('*, bottle_feeds(*), breastfeeds(*), diaper_changes(*), sleeps(*)', {
            count: 'exact',
          })
          .eq('household_id', householdId)
          .order('happened_at', { ascending: false })
          .order('id')
          .range(0, entryCount - 1),
        this.getLatestEntries(),
      ]);
      const rows: TimelineEntryRow[] = getDataOrThrow(result);
      if (!isLatest()) return;
      if (this.loadedPageCount !== loadedPageCount) {
        // An older page loaded while this was on its way: load again, over every page.
        void this.load();
        return;
      }

      this.finishedEntries.set(rows.filter(isFinishedEntry));
      this.hasMoreEntries.set(entryCount < (result.count ?? 0));
      this.latestEntries.set(latestEntries);
      this.error.set(null);
    } catch (e) {
      if (isLatest()) this.error.set(getErrorMessage(e));
    } finally {
      if (isLatest()) this.isLoading.set(false);
    }
  }

  /** Scrolled near the bottom: loads the next page of older entries, under the ones loaded. */
  async loadMoreEntries(): Promise<void> {
    const householdId: string | null = this.householdService.householdId();
    if (!householdId) return;
    const firstEntryIndex: number = this.loadedPageCount * PAGE_SIZE;
    const latestLoadIdBefore: number = this.latestLoadId;
    const isReloadStarted: () => boolean = (): boolean => this.latestLoadId !== latestLoadIdBefore;
    try {
      const result: PostgrestSingleResponse<TimelineEntryRow[]> = await this.supabase
        .from('timeline_entries')
        .select('*, bottle_feeds(*), breastfeeds(*), diaper_changes(*), sleeps(*)', {
          count: 'exact',
        })
        .eq('household_id', householdId)
        .order('happened_at', { ascending: false })
        .order('id')
        .range(firstEntryIndex, firstEntryIndex + PAGE_SIZE - 1);
      const rows: TimelineEntryRow[] = getDataOrThrow(result);
      this.finishedEntries.update((entries: TimelineEntryRow[]) => [
        ...entries,
        ...rows.filter(isFinishedEntry),
      ]);
      this.loadedPageCount++;
      this.hasMoreEntries.set(firstEntryIndex + PAGE_SIZE < (result.count ?? 0));
      this.error.set(null);
      // A reload started while this page was on its way (e.g. live sync reconnecting as the app
      // comes back): keep the page, and reload over every page so the two line up.
      if (isReloadStarted()) void this.load();
    } catch (e) {
      if (!isReloadStarted()) this.error.set(getErrorMessage(e));
    }
  }

  /** Pull to refresh: the next load starts over from the newest page. */
  clearOlderPages(): void {
    this.loadedPageCount = 1;
  }

  clear(): void {
    ++this.latestLoadId;
    this.finishedEntries.set([]);
    this.latestEntries.set([]);
    this.hasMoreEntries.set(false);
    this.loadedPageCount = 1;
    this.isLoading.set(true);
    this.error.set(null);
  }

  clearError(): void {
    this.error.set(null);
  }

  /** The loaded finished entries with these ids, newest first. */
  getFinishedEntries(timelineEntryIds: string[]): TimelineEntryRow[] {
    return this.finishedEntries().filter((entry: TimelineEntryRow) =>
      timelineEntryIds.includes(entry.id),
    );
  }

  getLastFeedForChild(childId: string): TimelineEntryRow | null {
    for (const row of this.latestEntries()) {
      if (row.child_id === childId && (row.bottle_feeds || row.breastfeeds)) return row;
    }
    return null;
  }

  getLastBottleForChild(childId: string): BottleFeedRow | null {
    for (const row of this.latestEntries()) {
      if (row.child_id === childId && row.bottle_feeds) return row.bottle_feeds;
    }
    return null;
  }

  getLastPeeForChild(childId: string): TimelineEntryRow | null {
    return this.getLastDiaperChangeForChild(childId, PEE_CONTENTS);
  }

  getLastPoopForChild(childId: string): TimelineEntryRow | null {
    return this.getLastDiaperChangeForChild(childId, POOP_CONTENTS);
  }

  saveBottles(bottles: BottleToSave[]): Promise<boolean> {
    return this.runSave(async () => {
      getDataOrThrow(await this.supabase.rpc('save_bottles', { bottles }));
    });
  }

  saveDiaperChanges(diaperChanges: DiaperChangeToSave[]): Promise<boolean> {
    return this.runSave(async () => {
      getDataOrThrow(
        await this.supabase.rpc('save_diaper_changes', { diaper_changes: diaperChanges }),
      );
    });
  }

  /** A note, one entry per baby it's for (none: one entry for the whole household). */
  saveNotes(happenedAt: Date, text: string, childIds: string[]): Promise<boolean> {
    return this.runSave(async () => {
      const householdId: string | null = this.householdService.householdId();
      if (!householdId) throw new Error('Not loaded yet');
      getDataOrThrow(
        await this.supabase.rpc('save_notes', {
          household_id: householdId,
          happened_at: happenedAt.toISOString(),
          text,
          child_ids: childIds,
        }),
      );
    });
  }

  setBottles(bottles: EditedBottle[]): Promise<boolean> {
    return this.runSave(async () => {
      await Promise.all(bottles.map((bottle: EditedBottle) => this.setBottle(bottle)));
    });
  }

  setDiaperChanges(diaperChanges: EditedDiaperChange[]): Promise<boolean> {
    return this.runSave(async () => {
      await Promise.all(
        diaperChanges.map((diaperChange: EditedDiaperChange) => this.setDiaperChange(diaperChange)),
      );
    });
  }

  /**
   * A note's new time and text. When the babies it's for changed, it's saved again for the new
   * babies and the old entries are deleted.
   */
  setNotes(
    notes: TimelineEntryRow[],
    happenedAt: Date,
    text: string,
    childIds: string[],
  ): Promise<boolean> {
    return this.runSave(async () => {
      const householdId: string | null = this.householdService.householdId();
      if (!householdId) throw new Error('Not loaded yet');
      const timelineEntryIds: string[] = notes.map((note: TimelineEntryRow) => note.id);
      const oldChildIds: string[] = notes
        .map((note: TimelineEntryRow) => note.child_id)
        .filter((childId: string | null): childId is string => childId !== null);
      const hasSameBabies: boolean =
        oldChildIds.length === childIds.length &&
        childIds.every((childId: string) => oldChildIds.includes(childId));
      if (hasSameBabies) {
        getDataOrThrow(
          await this.supabase
            .from('timeline_entries')
            .update({ happened_at: happenedAt.toISOString(), note: text, ...this.getEntryEdit() })
            .in('id', timelineEntryIds),
        );
        return;
      }
      getDataOrThrow(
        await this.supabase.rpc('save_notes', {
          household_id: householdId,
          happened_at: happenedAt.toISOString(),
          text,
          child_ids: childIds,
        }),
      );
      getDataOrThrow(
        await this.supabase.from('timeline_entries').delete().in('id', timelineEntryIds),
      );
    });
  }

  /** Deletes these entries (every baby's entry on one timeline line). */
  deleteTimelineEntries(timelineEntryIds: string[]): Promise<boolean> {
    return this.runSave(async () => {
      getDataOrThrow(
        await this.supabase.from('timeline_entries').delete().in('id', timelineEntryIds),
      );
    });
  }

  /** An edited entry's new time, marked as edited now by whoever's signed in. */
  async setEditedEntryTime(timelineEntryId: string, happenedAt: string): Promise<void> {
    getDataOrThrow(
      await this.supabase
        .from('timeline_entries')
        .update({ happened_at: new Date(happenedAt).toISOString(), ...this.getEntryEdit() })
        .eq('id', timelineEntryId),
    );
  }

  private async setBottle(bottle: EditedBottle): Promise<void> {
    await Promise.all([
      this.setEditedEntryTime(bottle.timelineEntryId, bottle.happenedAt),
      this.supabase
        .from('bottle_feeds')
        .update({ milk: bottle.milk, oz: bottle.oz })
        .eq('timeline_entry_id', bottle.timelineEntryId)
        .then(getDataOrThrow),
    ]);
  }

  private async setDiaperChange(diaperChange: EditedDiaperChange): Promise<void> {
    await Promise.all([
      this.setEditedEntryTime(diaperChange.timelineEntryId, diaperChange.happenedAt),
      this.supabase
        .from('diaper_changes')
        .update({ contents: diaperChange.contents })
        .eq('timeline_entry_id', diaperChange.timelineEntryId)
        .then(getDataOrThrow),
    ]);
  }

  private getLastDiaperChangeForChild(
    childId: string,
    contents: DiaperContents[],
  ): TimelineEntryRow | null {
    for (const row of this.latestEntries()) {
      if (row.child_id === childId && row.diaper_changes) {
        if (contents.includes(row.diaper_changes.contents)) return row;
      }
    }
    return null;
  }

  /** Each baby's newest finished feed, bottle, pee and poop, newest first. */
  private async getLatestEntries(): Promise<TimelineEntryRow[]> {
    const entriesPerChild: TimelineEntryRow[][] = await Promise.all(
      this.householdService
        .children()
        .map((child: ChildRow) => this.getLatestEntriesForChild(child.id)),
    );
    return entriesPerChild
      .flat()
      .sort(
        (a: TimelineEntryRow, b: TimelineEntryRow) =>
          Date.parse(b.happened_at) - Date.parse(a.happened_at),
      );
  }

  /** The baby's newest finished feed, bottle, pee and poop (one entry can be more than one). */
  private async getLatestEntriesForChild(childId: string): Promise<TimelineEntryRow[]> {
    // A baby has at most one breastfeed going, so their two newest feeds include their newest
    // finished one.
    const [newestFeeds, newestBottles, newestPees, newestPoops]: TimelineEntryRow[][] =
      await Promise.all([
        this.supabase
          .from('timeline_entries')
          .select('*, bottle_feeds(*), breastfeeds(*), diaper_changes(*), sleeps(*)')
          .eq('child_id', childId)
          .in('kind', ['bottle', 'breast'])
          .order('happened_at', { ascending: false })
          .limit(2)
          .then(getDataOrThrow),
        this.supabase
          .from('timeline_entries')
          .select('*, bottle_feeds(*), breastfeeds(*), diaper_changes(*), sleeps(*)')
          .eq('child_id', childId)
          .eq('kind', 'bottle')
          .order('happened_at', { ascending: false })
          .limit(1)
          .then(getDataOrThrow),
        this.getNewestDiaperChangeForChild(childId, PEE_CONTENTS),
        this.getNewestDiaperChangeForChild(childId, POOP_CONTENTS),
      ]);
    return [
      ...newestFeeds.filter(isFinishedEntry).slice(0, 1),
      ...newestBottles,
      ...newestPees,
      ...newestPoops,
    ];
  }

  private async getNewestDiaperChangeForChild(
    childId: string,
    contents: DiaperContents[],
  ): Promise<TimelineEntryRow[]> {
    return getDataOrThrow(
      await this.supabase
        .from('timeline_entries')
        .select('*, bottle_feeds(*), breastfeeds(*), diaper_changes(*), sleeps(*)')
        .eq('child_id', childId)
        .in('diaper_changes.contents', contents)
        .not('diaper_changes', 'is', null)
        .order('happened_at', { ascending: false })
        .limit(1),
    );
  }

  private getEntryEdit(): TimelineEntryEditRow {
    return {
      edited_at: new Date().toISOString(),
      edited_by: this.authService.session()?.user.id ?? null,
    };
  }

  private runSave(write: () => Promise<void>): Promise<boolean> {
    return runSave(this, write, () => this.load());
  }
}

function isFinishedEntry(row: TimelineEntryRow): boolean {
  return !row.breastfeeds || row.breastfeeds.ended_at !== null;
}
