import { defineConfig, devices } from '@playwright/test';
import { getTestStack, TestStack } from './e2e/support/test-stack';

/**
 * End-to-end tests: a real browser drives the app (`ng serve --configuration e2e`) against this
 * run's OWN local Supabase stack, never the dev stack (54321) or production. Every run creates a
 * fresh stack with its own ports (e2e/support/test-stack.ts), builds it from supabase/migrations
 * and supabase/seed.sql, and deletes it at the end (e2e/global-setup.ts). So runs in different
 * worktrees, or two at once, never share a database or wait for each other.
 *
 *   npm run e2e       run every test in the background
 *   npm run e2e:ui    watch them run, step by step
 */
const TEST_STACK: TestStack = getTestStack();

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.ts',
  // The tests in one run share its database, so they run one at a time.
  workers: 1,
  fullyParallel: false,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: TEST_STACK.appUrl,
    trace: 'retain-on-failure',
  },
  // The two phones the app is used on.
  projects: [
    { name: 'iphone-safari', use: { ...devices['iPhone 13'] } },
    { name: 'android-chrome', use: { ...devices['Pixel 7'] } },
  ],
  // On this run's own port, which tells the app where its stack's API is (environment.e2e.ts).
  webServer: {
    command: `npx ng serve --configuration e2e --port ${TEST_STACK.appPort}`,
    url: TEST_STACK.appUrl,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
