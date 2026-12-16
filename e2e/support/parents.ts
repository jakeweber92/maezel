import { Browser, expect, Page } from '@playwright/test';

/** The two test parents in supabase/seed.sql. */
export const PARENT_A = {
  email: 'parent-a@example.com',
  password: 'password123',
  name: 'Parent A',
};
export const PARENT_B = {
  email: 'parent-b@example.com',
  password: 'password123',
  name: 'Parent B',
};

export type Parent = typeof PARENT_A;

/** A parent made just for one test, so deleting them or changing their password leaves the seeded ones alone. */
export function getNewParent(name: string): Parent {
  return {
    email: `${name.toLowerCase()}-${Date.now()}@example.com`,
    password: 'password123',
    name,
  };
}

/** Signs in through the login page and waits for the home screen. */
export async function signIn(page: Page, parent: Parent): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Email').fill(parent.email);
  await page.getByLabel('Password', { exact: true }).fill(parent.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('button', { name: '+ Add' })).toBeEnabled();
}

/** A second phone: its own browser session, signed in as `parent`. */
export async function signInOnAnotherPhone(browser: Browser, parent: Parent): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signIn(page, parent);
  return page;
}
