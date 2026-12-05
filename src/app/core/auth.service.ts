import { inject, Injectable, signal, WritableSignal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthChangeEvent, AuthError, Session, SupabaseClient } from '@supabase/supabase-js';
import { Database } from '../database/database.types';
import { getDataOrThrow } from '../database/supabase-result';
import { SupabaseService } from '../database/supabase.service';
import { runSave, SaveState } from './run-save';

/**
 * The signed-in session and every sign-in, sign-up and password call. Each call throws on error,
 * except `deleteAccount`, which follows the save contract (true, or false with the message in `error`).
 */
@Injectable({ providedIn: 'root' })
export class AuthService implements SaveState {
  private readonly supabaseService: SupabaseService = inject(SupabaseService);
  private readonly supabase: SupabaseClient<Database> = this.supabaseService.client;
  private readonly router: Router = inject(Router);

  readonly session: WritableSignal<Session | null> = signal<Session | null>(null);
  readonly isSaving: WritableSignal<boolean> = signal<boolean>(false);
  readonly error: WritableSignal<string | null> = signal<string | null>(null);

  constructor() {
    // Signed out here, from another device, or with a revoked token or deleted user: back to login.
    this.supabase.auth.onAuthStateChange((event: AuthChangeEvent, session: Session | null) => {
      this.session.set(session);
      if (event === 'SIGNED_OUT') void this.router.navigate(['/login']);
    });
  }

  async getSession(): Promise<Session | null> {
    if (!this.supabaseService.isConfigured) return null;
    const { data }: { data: { session: Session | null } } = await this.supabase.auth.getSession();
    this.session.set(data.session);
    return data.session;
  }

  async signIn(email: string, password: string): Promise<void> {
    const { error }: { error: AuthError | null } = await this.supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error) throw error;
  }

  /** Supabase emails a 6-digit code to confirm the address. */
  async signUp(email: string, password: string): Promise<void> {
    const { error }: { error: AuthError | null } = await this.supabase.auth.signUp({
      email,
      password,
    });
    if (error) throw error;
  }

  /** On success the user is signed in. */
  async verifySignUpCode(email: string, code: string): Promise<void> {
    const { error }: { error: AuthError | null } = await this.supabase.auth.verifyOtp({
      email,
      token: code,
      type: 'email',
    });
    if (error) throw error;
  }

  async resendSignUpCode(email: string): Promise<void> {
    const { error }: { error: AuthError | null } = await this.supabase.auth.resend({
      type: 'signup',
      email,
    });
    if (error) throw error;
  }

  /** Only sends if the address has an account. */
  async sendPasswordResetCode(email: string): Promise<void> {
    const { error }: { error: AuthError | null } =
      await this.supabase.auth.resetPasswordForEmail(email);
    if (error) throw error;
  }

  /** On success the user is signed in, so the password can be set. */
  async verifyPasswordResetCode(email: string, code: string): Promise<void> {
    const { error }: { error: AuthError | null } = await this.supabase.auth.verifyOtp({
      email,
      token: code,
      type: 'recovery',
    });
    if (error) throw error;
  }

  async setPassword(newPassword: string): Promise<void> {
    const { error }: { error: AuthError | null } = await this.supabase.auth.updateUser({
      password: newPassword,
    });
    if (error) throw error;
  }

  /** Supabase checks the current password ("Require current password when updating"). */
  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    const { error }: { error: AuthError | null } = await this.supabase.auth.updateUser({
      password: newPassword,
      current_password: currentPassword,
    });
    if (error) throw error;
  }

  async signOut(): Promise<void> {
    await this.supabase.auth.signOut();
  }

  /**
   * Deletes the signed-in user's login (and, if they were its last member, their household), then
   * signs out on this phone only: the login is already gone, so there's nothing left to sign out of.
   */
  deleteAccount(): Promise<boolean> {
    return runSave(
      this,
      async () => {
        getDataOrThrow(await this.supabase.rpc('delete_my_account'));
        await this.supabase.auth.signOut({ scope: 'local' });
      },
      (): Promise<void> => Promise.resolve(),
    );
  }
}
