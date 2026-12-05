import { Environment } from './environment.model';

/**
 * Where a test run's stack listens, relative to the app's own port. Each end-to-end run serves the
 * app on its own port, next to its own Supabase stack (e2e/support/test-stack.ts): the app on the
 * block's first port + 5, the stack's API on the first port + 1. Working it out from the page's
 * port means one build serves any run, with nothing passed in at build time.
 */
const API_PORT_FROM_APP_PORT: number = -4;

// End-to-end tests (used by `ng serve --configuration e2e`, which Playwright starts): this run's
// OWN local Supabase stack, never the dev stack (54321) and never production. Same standard local
// publishable key as the dev stack.
export const environment: Environment = {
  supabaseUrl: `http://${window.location.hostname}:${Number(window.location.port) + API_PORT_FROM_APP_PORT}`,
  supabaseAnonKey: 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH',
};
