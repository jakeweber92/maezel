import { Environment } from './environment.model';

// Development (used by `ng serve`): the LOCAL Supabase stack, never production.
//
// Start it first with `npx supabase start` (needs Docker); `npx supabase status` prints these values.
// This is the standard local publishable key, the same on every machine, so committing it is fine.
// Sign in with a seeded test parent: parent-a@example.com / password123 (see supabase/seed.sql).
// The stack runs on the same computer as `ng serve`, so use whichever host served the page: 127.0.0.1
// on this computer, or its network address from a phone on the same wifi (`ng serve --host 0.0.0.0`).
export const environment: Environment = {
  supabaseUrl: `http://${window.location.hostname}:54321`,
  supabaseAnonKey: 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH',
};
