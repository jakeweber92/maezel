import { expect, Locator, test } from '@playwright/test';
import { getProfile, openProfile } from './support/profile';

// Seeded test parent (supabase/seed.sql).
const PARENT_A = { email: 'parent-a@example.com', password: 'password123' };

test('a parent signs in and lands on the home screen', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill(PARENT_A.email);
  await page.getByLabel('Password', { exact: true }).fill(PARENT_A.password);
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page.getByRole('heading', { name: 'Maezel' })).toBeVisible();
  await expect(page.getByRole('button', { name: '+ Add' })).toBeVisible();
});

test('a failed sign-in can be retried without editing the form', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill(PARENT_A.email);
  await page.getByLabel('Password', { exact: true }).fill('wrong-password');
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page.getByText('Wrong email or password.')).toBeVisible();
  // A typo or a network blip shouldn't lock the button until a field is edited.
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeEnabled();
});

test('signing out returns to the login page, and the app stays locked', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill(PARENT_A.email);
  await page.getByLabel('Password', { exact: true }).fill(PARENT_A.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await openProfile(page);
  await page.getByRole('button', { name: 'Sign out' }).click();

  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
});

test('the profile opens from the header, shows who is signed in, and closes', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill(PARENT_A.email);
  await page.getByLabel('Password', { exact: true }).fill(PARENT_A.password);
  await page.getByRole('button', { name: 'Sign in' }).click();

  const profile: Locator = await openProfile(page);
  await expect(profile.getByText(`Signed in as ${PARENT_A.email}`)).toBeVisible();
  await expect(profile.getByRole('button', { name: 'Appearance, System' })).toBeVisible();
  await expect(profile.getByRole('button', { name: 'Household' })).toBeVisible();

  await profile.getByRole('button', { name: 'Close' }).click();
  await expect(getProfile(page)).toBeHidden();
  await expect(page.getByRole('button', { name: '+ Add' })).toBeVisible();
});
