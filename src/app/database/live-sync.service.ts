import { inject, Injectable } from '@angular/core';
import { REALTIME_SUBSCRIBE_STATES, RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { Database } from './database.types';
import { HouseholdDataService } from '../core/household-data.service';
import { TableName } from '../core/models';
import { SupabaseService } from './supabase.service';

/** Any change to these tables (from either phone) triggers a reload. */
const REALTIME_TABLES: TableName[] = [
  'households',
  'household_members',
  'children',
  'timeline_entries',
  'bottle_feeds',
  'breastfeeds',
  'diaper_changes',
  'sleeps',
  'note_children',
];

/**
 * Keeps this phone in step with the other one. While started, it reloads the household's data
 * (`HouseholdDataService.load`) whenever:
 * - Supabase Realtime pushes a change to one of the tables above (over a WebSocket),
 * - the Realtime connection is (re)established, to catch up on anything missed while it was down,
 * - the app comes back to the foreground.
 */
@Injectable({ providedIn: 'root' })
export class LiveSyncService {
  private readonly supabase: SupabaseClient<Database> = inject(SupabaseService).client;
  private readonly householdDataService: HouseholdDataService = inject(HouseholdDataService);

  private channel?: RealtimeChannel;
  private reloadTimer?: ReturnType<typeof setTimeout>;
  private readonly reloadEverythingWhenVisible: () => void = (): void => {
    if (document.visibilityState === 'visible') this.reloadEverything(0);
  };

  /** Start live updates (idempotent). */
  start(): void {
    if (this.channel) return;
    document.addEventListener('visibilitychange', this.reloadEverythingWhenVisible);

    const channel: RealtimeChannel = this.supabase.channel('maezel-db');
    for (const table of REALTIME_TABLES) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, () =>
        this.reloadEverything(),
      );
    }
    // (Re)subscribed after a dropped connection: catch up on anything missed.
    channel.subscribe((status: REALTIME_SUBSCRIBE_STATES) => {
      if (status === 'SUBSCRIBED') this.reloadEverything();
    });
    this.channel = channel;
  }

  /** Stop live updates (on sign-out, or when the home screen goes away). */
  stop(): void {
    if (this.channel) void this.supabase.removeChannel(this.channel);
    this.channel = undefined;
    clearTimeout(this.reloadTimer);
    document.removeEventListener('visibilitychange', this.reloadEverythingWhenVisible);
  }

  /** Reloads after a short debounce (or after `delayMs`; 0 = right away). */
  private reloadEverything(delayMs: number = 250): void {
    clearTimeout(this.reloadTimer);
    this.reloadTimer = setTimeout((): void => void this.householdDataService.load(), delayMs);
  }
}
