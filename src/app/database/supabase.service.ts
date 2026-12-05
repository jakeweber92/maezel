import { Injectable } from '@angular/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { environment } from '../../environments/environment';
import { Database } from './database.types';

/** The supabase-js client. Auth lives in AuthService. */
@Injectable({ providedIn: 'root' })
export class SupabaseService {
  /** False while src/environments still holds the placeholders. */
  readonly isConfigured: boolean =
    !environment.supabaseUrl.includes('YOUR-PROJECT-REF') &&
    !environment.supabaseAnonKey.startsWith('YOUR-');

  // The session is persisted in localStorage and auto-refreshed by default,
  // so each phone signs in once.
  readonly client: SupabaseClient<Database> = createClient<Database>(
    environment.supabaseUrl,
    environment.supabaseAnonKey,
    {
      auth: { persistSession: true, autoRefreshToken: true },
    },
  );
}
