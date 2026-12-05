import { inject, Injectable, signal, WritableSignal } from '@angular/core';
import { PostgrestSingleResponse, SupabaseClient } from '@supabase/supabase-js';
import { Database } from '../database/database.types';
import { getNextSlot } from './child-display';
import { BabyToSave, ChildNameAndColor } from './models';
import {
  AcceptInviteResultRow,
  ChildRow,
  HouseholdInviteDetailsRow,
  HouseholdInviteRow,
  HouseholdMemberIdRow,
  HouseholdMemberNameRow,
} from '../database/database-rows';
import { getErrorMessage, runSave, SaveState } from './run-save';
import { getDataOrThrow, isSameData } from '../database/supabase-result';
import { SupabaseService } from '../database/supabase.service';

const INVITED_CODE_STORAGE_KEY: string = 'maezel.invitedCode';

/**
 * The household: which household this login belongs to, its children and its parents' names.
 * Holds that state (signals) and does the reads and writes for it. Every change from either phone
 * arrives via a (debounced) reload, asked for by `LiveSyncService`.
 *
 * Global (one copy for the app), so the state outlives the home screen: `clear()` forgets it on
 * sign-out.
 *
 * Saves never throw: they resolve to true when saved, or false when the write failed, in
 * which case the message is already in `error` (shown in a toast).
 */
@Injectable({ providedIn: 'root' })
export class HouseholdService implements SaveState {
  private readonly supabase: SupabaseClient<Database> = inject(SupabaseService).client;

  // ---------------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------------

  readonly householdId: WritableSignal<string | null> = signal<string | null>(null);
  /** The household's children, in slot order (Baby A, Baby B, ...). */
  readonly children: WritableSignal<ChildRow[]> = signal<ChildRow[]>([], { equal: isSameData });
  /** Each parent's display name, keyed by their auth user id. */
  readonly memberNamesByUserId: WritableSignal<Record<string, string>> = signal<
    Record<string, string>
  >({}, { equal: isSameData });
  /** How many parents are in the household, named or not. */
  readonly memberCount: WritableSignal<number> = signal<number>(0);
  /** The household's invites not yet used or expired, oldest first. */
  readonly openInvites: WritableSignal<HouseholdInviteRow[]> = signal<HouseholdInviteRow[]>([], {
    equal: isSameData,
  });
  /** The code from an invite link opened on this phone, until it's used to join. */
  readonly invitedCode: WritableSignal<string | null> = signal<string | null>(
    this.getStoredInvitedCode(),
  );
  /** Who sent the invite link, and whether this login is already in a household. */
  readonly invitedHousehold: WritableSignal<HouseholdInviteDetailsRow | null> =
    signal<HouseholdInviteDetailsRow | null>(null);

  /** True until the first load finishes. */
  readonly isLoading: WritableSignal<boolean> = signal(true);
  /** True while a save is in flight. */
  readonly isSaving: WritableSignal<boolean> = signal(false);
  /** The last load or save error, shown in a toast until it is dismissed. */
  readonly error: WritableSignal<string | null> = signal<string | null>(null);

  /** Incremented per load(), so a slow older load can't overwrite a newer one. */
  private latestLoadId: number = 0;

  // ---------------------------------------------------------------------------
  // Loading
  // ---------------------------------------------------------------------------

  async load(): Promise<void> {
    const loadId: number = ++this.latestLoadId;
    const isLatest: () => boolean = (): boolean => loadId === this.latestLoadId;
    try {
      // RLS only returns households this login is a member of (household_members). v1: use the first.
      const household: { id: string } | null = getDataOrThrow(
        await this.supabase
          .from('households')
          .select('id')
          .order('created_at')
          .limit(1)
          .maybeSingle(),
      );
      if (!household) {
        throw new Error('This login is not linked to a household yet.');
      }
      const householdId: string = household.id;
      const [childrenResponse, openInvitesResponse]: [
        PostgrestSingleResponse<ChildRow[]>,
        PostgrestSingleResponse<HouseholdInviteRow[]>,
      ] = await Promise.all([
        this.supabase.from('children').select('*').eq('household_id', householdId).order('slot'),
        this.supabase
          .from('household_invites')
          .select('code, expires_at')
          .eq('household_id', householdId)
          .is('accepted_at', null)
          .gt('expires_at', new Date().toISOString())
          .order('created_at'),
      ]);
      const children: ChildRow[] = getDataOrThrow(childrenResponse);
      const openInvites: HouseholdInviteRow[] = getDataOrThrow(openInvitesResponse);
      if (!isLatest()) return;

      this.householdId.set(householdId);
      this.children.set(children);
      this.openInvites.set(openInvites);
      void this.loadMemberNames(householdId, isLatest);
      this.error.set(null);
    } catch (e) {
      if (isLatest()) this.error.set(getErrorMessage(e));
    } finally {
      if (isLatest()) this.isLoading.set(false);
    }
  }

  /** Non-fatal: entries still show if names can't load. */
  private async loadMemberNames(householdId: string, isLatest: () => boolean): Promise<void> {
    const { data, error }: PostgrestSingleResponse<HouseholdMemberNameRow[]> = await this.supabase
      .from('household_members')
      .select('user_id, display_name')
      .eq('household_id', householdId);
    if (error || !isLatest()) return;
    const namesByUserId: Record<string, string> = {};
    for (const member of data ?? []) {
      if (member.display_name) namesByUserId[member.user_id] = member.display_name;
    }
    this.memberNamesByUserId.set(namesByUserId);
    this.memberCount.set(data?.length ?? 0);
  }

  /** RLS only shows the members of this login's own household, so any row means it has one. */
  async getHasHousehold(): Promise<boolean> {
    const members: HouseholdMemberIdRow[] = getDataOrThrow(
      await this.supabase.from('household_members').select('user_id').limit(1),
    );
    return members.length > 0;
  }

  /** Forgets the household (on sign-out), so the next login starts from nothing. */
  clear(): void {
    ++this.latestLoadId;
    this.householdId.set(null);
    this.children.set([]);
    this.memberNamesByUserId.set({});
    this.memberCount.set(0);
    this.openInvites.set([]);
    this.invitedHousehold.set(null);
    this.isLoading.set(true);
    this.error.set(null);
  }

  /** Forgets the last error (the toast showing it was dismissed). */
  clearError(): void {
    this.error.set(null);
  }

  // ---------------------------------------------------------------------------
  // Saving
  // ---------------------------------------------------------------------------

  /**
   * Changes children's names and colors, given what changed keyed by child id (ids stay the same,
   * so history is unaffected).
   */
  saveChildNamesAndColors(
    changesByChildId: Record<string, Partial<ChildNameAndColor>>,
  ): Promise<boolean> {
    return runSave(
      this,
      async () => {
        for (const [childId, changes] of Object.entries(changesByChildId)) {
          const trimmedChanges: Partial<ChildNameAndColor> = changes.name
            ? { ...changes, name: changes.name.trim() }
            : changes;
          getDataOrThrow(
            await this.supabase.from('children').update(trimmedChanges).eq('id', childId),
          );
        }
      },
      () => this.load(),
    );
  }

  /** Adds a baby in the next free slot. */
  saveBaby(name: string, color: string): Promise<boolean> {
    return runSave(
      this,
      async () => {
        const householdId: string | null = this.householdId();
        if (!householdId) throw new Error('No household');
        const slot: number = getNextSlot(this.children().map((child: ChildRow) => child.slot));
        getDataOrThrow(
          await this.supabase
            .from('children')
            .insert({ household_id: householdId, slot, name: name.trim(), color }),
        );
      },
      () => this.load(),
    );
  }

  /** Also deletes every entry the baby has (the database cascades). */
  deleteBaby(childId: string): Promise<boolean> {
    return runSave(
      this,
      async () => {
        getDataOrThrow(await this.supabase.from('children').delete().eq('id', childId));
      },
      () => this.load(),
    );
  }

  /** The last member leaving deletes the household (a database trigger). */
  leaveHousehold(): Promise<boolean> {
    return runSave(
      this,
      async () => {
        getDataOrThrow(await this.supabase.rpc('leave_household'));
      },
      async () => this.clear(),
    );
  }

  saveHousehold(displayName: string, babies: ChildNameAndColor[]): Promise<boolean> {
    return runSave(
      this,
      async () => {
        getDataOrThrow(
          await this.supabase.rpc('save_household', {
            display_name: displayName.trim(),
            babies: babies.map((baby: ChildNameAndColor): BabyToSave => ({
              name: baby.name.trim(),
              color: baby.color,
            })),
          }),
        );
      },
      () => this.load(),
    );
  }

  acceptInvite(inviteCode: string, displayName: string): Promise<boolean> {
    return runSave(
      this,
      async () => {
        const result: AcceptInviteResultRow = getDataOrThrow(
          await this.supabase.rpc('accept_invite', {
            invite_code: inviteCode,
            display_name: displayName.trim(),
          }),
        ) as AcceptInviteResultRow;
        if (result.error) throw new Error(result.error);
        this.deleteInvitedCode();
      },
      () => this.load(),
    );
  }

  /** Makes a new invite code; the household's other open invites keep working. */
  saveHouseholdInvite(): Promise<boolean> {
    return runSave(
      this,
      async () => {
        getDataOrThrow(await this.supabase.rpc('save_household_invite'));
      },
      () => this.load(),
    );
  }

  /** Only an unused invite of this household can be deleted. */
  deleteHouseholdInvite(inviteCode: string): Promise<boolean> {
    return runSave(
      this,
      async () => {
        getDataOrThrow(
          await this.supabase.rpc('delete_household_invite', { invite_code: inviteCode }),
        );
      },
      () => this.load(),
    );
  }

  // ---------------------------------------------------------------------------
  // Invite link (stored on this phone, so it survives signing up)
  // ---------------------------------------------------------------------------

  /** Forgets the code when the link can't be used: it's expired, or this login has a household. */
  async loadInvitedHousehold(): Promise<void> {
    const inviteCode: string | null = this.invitedCode();
    if (!inviteCode) return;
    this.invitedHousehold.set(null);
    this.error.set(null);
    try {
      const details: HouseholdInviteDetailsRow = getDataOrThrow(
        await this.supabase.rpc('get_household_invite', { invite_code: inviteCode }),
      ) as HouseholdInviteDetailsRow;
      if (details.error || details.is_in_this_household || details.is_in_other_household) {
        this.deleteInvitedCode();
      }
      this.invitedHousehold.set(details);
    } catch (e) {
      this.error.set(getErrorMessage(e));
    }
  }

  saveInvitedCode(inviteCode: string): void {
    this.invitedCode.set(inviteCode);
    try {
      localStorage.setItem(INVITED_CODE_STORAGE_KEY, inviteCode);
    } catch {
      /* storage unavailable: the code still fills in for this visit */
    }
  }

  deleteInvitedCode(): void {
    this.invitedCode.set(null);
    try {
      localStorage.removeItem(INVITED_CODE_STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }

  private getStoredInvitedCode(): string | null {
    try {
      return localStorage.getItem(INVITED_CODE_STORAGE_KEY);
    } catch {
      return null;
    }
  }
}
