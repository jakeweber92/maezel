import { Environment } from './environment.model';

// Production (used by `ng build`, i.e. Render).
//
// >>> FILL IN: Supabase dashboard -> Project Settings -> API (or "API Keys").
// The anon / publishable key is public by design (it ships to every browser);
// Row Level Security is what protects the data, so committing it is fine.
// NEVER put the service_role / secret key here.
export const environment: Environment = {
  supabaseUrl: 'https://pkofaitldehznybnkdhr.supabase.co',
  supabaseAnonKey: 'sb_publishable_VMXpWDtCiCMSpvxf9gFbEg_WTlrRmX1',
};
