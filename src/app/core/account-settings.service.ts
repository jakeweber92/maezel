import { inject, Injectable, signal, WritableSignal } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { SupabaseClient } from '@supabase/supabase-js';
import { Database } from '../database/database.types';
import { combineLatest, distinctUntilChanged, fromEvent, map, Observable, startWith } from 'rxjs';
import { Appearance } from './models';
import { AccountSettingsRow, BabyCardSettingsRow } from '../database/database-rows';
import { getErrorMessage, runSave, SaveState } from './run-save';
import { getDataOrThrow } from '../database/supabase-result';
import { SupabaseService } from '../database/supabase.service';
import { AuthService } from './auth.service';

/** The phone's own light or dark mode. */
const SYSTEM_DARK_MODE: MediaQueryList = matchMedia('(prefers-color-scheme: dark)');

/** Dark mode is on when <html> has this class (Ionic's dark palette, and the app's dark colors). */
const DARK_MODE_CLASS: string = 'ion-palette-dark';

/**
 * A parent who hasn't changed any setting sees every "Since last" line on the baby cards, and the
 * number of feeds, wet and dirty diapers in the last 24 hours. Matches the columns' defaults.
 */
const DEFAULT_BABY_CARD_SETTINGS: BabyCardSettingsRow = {
  shows_last_feed_on_cards: true,
  shows_last_pee_on_cards: true,
  shows_last_poop_on_cards: true,
  shows_sleep_on_cards: true,
  shows_feed_count_on_cards: true,
  shows_bottle_oz_on_cards: false,
  shows_breastfeed_minutes_on_cards: false,
  shows_pee_count_on_cards: true,
  shows_poop_count_on_cards: true,
  shows_sleep_total_on_cards: false,
};

/**
 * The signed-in parent's own settings (account_settings), which follow them to any phone:
 * Appearance (System, Light or Dark) and which lines the baby cards show.
 *
 * Global (one copy for the app): it also turns dark mode on and off for the whole app, from the
 * Appearance setting and the phone's own mode. `clear()` goes back to the defaults on sign-out.
 *
 * Saves never throw: they resolve to true when saved, or false when the write failed, in which
 * case the message is already in `error` (shown in a toast).
 */
@Injectable({ providedIn: 'root' })
export class AccountSettingsService implements SaveState {
  private readonly supabase: SupabaseClient<Database> = inject(SupabaseService).client;
  private readonly authService: AuthService = inject(AuthService);

  // ---------------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------------

  readonly appearance: WritableSignal<Appearance> = signal<Appearance>('system');
  readonly babyCardSettings: WritableSignal<BabyCardSettingsRow> = signal<BabyCardSettingsRow>(
    DEFAULT_BABY_CARD_SETTINGS,
  );

  /** True while a save is in flight. */
  readonly isSaving: WritableSignal<boolean> = signal(false);
  /** The last load or save error, shown in a toast until it is dismissed. */
  readonly error: WritableSignal<string | null> = signal<string | null>(null);

  constructor() {
    const isSystemDark$: Observable<boolean> = fromEvent<MediaQueryListEvent>(
      SYSTEM_DARK_MODE,
      'change',
    ).pipe(
      map((event: MediaQueryListEvent): boolean => event.matches),
      startWith(SYSTEM_DARK_MODE.matches),
    );
    combineLatest([toObservable(this.appearance), isSystemDark$])
      .pipe(
        map(([appearance, isSystemDark]: [Appearance, boolean]): boolean =>
          getIsDarkMode(appearance, isSystemDark),
        ),
        distinctUntilChanged(),
      )
      .subscribe((isDarkMode: boolean) => this.setDarkMode(isDarkMode));
  }

  // ---------------------------------------------------------------------------
  // Loading
  // ---------------------------------------------------------------------------

  /** Loads the signed-in parent's settings. No row yet means they haven't changed any: the defaults. */
  async load(): Promise<void> {
    try {
      const settings: AccountSettingsRow | null = getDataOrThrow(
        await this.supabase
          .from('account_settings')
          .select(
            'appearance, shows_last_feed_on_cards, shows_last_pee_on_cards, shows_last_poop_on_cards, shows_sleep_on_cards, shows_feed_count_on_cards, shows_bottle_oz_on_cards, shows_breastfeed_minutes_on_cards, shows_pee_count_on_cards, shows_poop_count_on_cards, shows_sleep_total_on_cards',
          )
          .maybeSingle(),
      );
      this.appearance.set(settings?.appearance ?? 'system');
      this.babyCardSettings.set(
        settings
          ? {
              shows_last_feed_on_cards: settings.shows_last_feed_on_cards,
              shows_last_pee_on_cards: settings.shows_last_pee_on_cards,
              shows_last_poop_on_cards: settings.shows_last_poop_on_cards,
              shows_sleep_on_cards: settings.shows_sleep_on_cards,
              shows_feed_count_on_cards: settings.shows_feed_count_on_cards,
              shows_bottle_oz_on_cards: settings.shows_bottle_oz_on_cards,
              shows_breastfeed_minutes_on_cards: settings.shows_breastfeed_minutes_on_cards,
              shows_pee_count_on_cards: settings.shows_pee_count_on_cards,
              shows_poop_count_on_cards: settings.shows_poop_count_on_cards,
              shows_sleep_total_on_cards: settings.shows_sleep_total_on_cards,
            }
          : DEFAULT_BABY_CARD_SETTINGS,
      );
      this.error.set(null);
    } catch (e) {
      this.error.set(getErrorMessage(e));
    }
  }

  /** Back to the defaults (on sign-out), so the next login starts from nothing. */
  clear(): void {
    this.appearance.set('system');
    this.babyCardSettings.set(DEFAULT_BABY_CARD_SETTINGS);
    this.error.set(null);
  }

  /** Forgets the last error (the toast showing it was dismissed). */
  clearError(): void {
    this.error.set(null);
  }

  // ---------------------------------------------------------------------------
  // Saving
  // ---------------------------------------------------------------------------

  /** Switches to `appearance` right away, then saves it to the parent's account (switching back if that fails). */
  async saveAppearance(appearance: Appearance): Promise<boolean> {
    const previousAppearance: Appearance = this.appearance();
    this.appearance.set(appearance);
    const isSaved: boolean = await this.saveSettings({ appearance });
    if (!isSaved) this.appearance.set(previousAppearance);
    return isSaved;
  }

  /**
   * Shows or hides a line on the baby cards right away, then saves it to the parent's account
   * (putting it back if that fails).
   */
  async saveBabyCardSetting(
    setting: keyof BabyCardSettingsRow,
    isShown: boolean,
  ): Promise<boolean> {
    const previousSettings: BabyCardSettingsRow = this.babyCardSettings();
    this.babyCardSettings.update((settings: BabyCardSettingsRow) => ({
      ...settings,
      [setting]: isShown,
    }));
    const isSaved: boolean = await this.saveSettings({ [setting]: isShown });
    if (!isSaved) this.babyCardSettings.set(previousSettings);
    return isSaved;
  }

  private saveSettings(settings: Partial<AccountSettingsRow>): Promise<boolean> {
    return runSave(
      this,
      async () => {
        const userId: string | undefined = this.authService.session()?.user.id;
        if (!userId) throw new Error('Not signed in');
        getDataOrThrow(
          await this.supabase
            .from('account_settings')
            .upsert({ ...settings, user_id: userId, updated_at: new Date().toISOString() }),
        );
      },
      () => this.load(),
    );
  }

  // ---------------------------------------------------------------------------
  // Dark mode
  // ---------------------------------------------------------------------------

  private setDarkMode(isDarkMode: boolean): void {
    document.documentElement.classList.toggle(DARK_MODE_CLASS, isDarkMode);
  }
}

/** Dark when the parent picked Dark, or picked System and the phone is in dark mode. */
function getIsDarkMode(appearance: Appearance, isSystemDark: boolean): boolean {
  return appearance === 'dark' || (appearance === 'system' && isSystemDark);
}
