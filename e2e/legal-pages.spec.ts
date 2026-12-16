import { expect, test } from '@playwright/test';

test('the Privacy Policy and Terms of Use open without signing in', async ({ page }) => {
  await page.goto('/privacy');
  await expect(page.getByRole('heading', { name: 'Who can see it' })).toBeVisible();
  // Opened directly, the back arrow goes to the app, which asks a signed-out visitor to sign in.
  await page.getByRole('button', { name: 'back' }).click();
  await expect(page.getByRole('button', { name: 'Sign In' })).toBeVisible();

  await page.goto('/terms');
  await expect(page.getByRole('heading', { name: 'Not medical advice' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'back' })).toBeVisible();
});

test('sign-up opens both over the form, and Close returns to it as it was', async ({ page }) => {
  await page.goto('/sign-up');
  await page.getByLabel('Email').fill('new-parent@example.com');

  await page.getByRole('link', { name: 'Privacy Policy' }).click();
  await expect(page.getByRole('heading', { name: 'Who can see it' })).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('heading', { name: 'Who can see it' })).toBeHidden();
  await expect(page.getByRole('button', { name: 'Create Account' })).toBeVisible();
  await expect(page.getByLabel('Email')).toHaveValue('new-parent@example.com');

  await page.getByRole('link', { name: 'Terms of Use' }).click();
  await expect(page.getByRole('heading', { name: 'Not medical advice' })).toBeVisible();
});
