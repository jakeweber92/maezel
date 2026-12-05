import { expect, Locator, test } from '@playwright/test';
import { resetColorsAndSettings, resetEntriesAndNames } from './support/local-database';
import { PARENT_A, PARENT_B, signIn, signInOnAnotherPhone } from './support/parents';
import { getProfile, openProfile } from './support/profile';

test.beforeEach(async ({ page }) => {
  await resetEntriesAndNames();
  await resetColorsAndSettings();
  await signIn(page, PARENT_A);
});

test('turning off Last dirty diaper takes it off the cards, and it stays off', async ({ page }) => {
  const profile: Locator = await openProfile(page);
  const lastPoop = profile.getByRole('switch', { name: 'Last dirty diaper' });
  await expect(lastPoop).toBeChecked();
  await expect(profile.getByRole('switch', { name: 'Last feed' })).toBeChecked();
  await expect(profile.getByRole('switch', { name: 'Last wet diaper' })).toBeChecked();

  await lastPoop.click();
  await expect(lastPoop).not.toBeChecked();
  await profile.getByRole('button', { name: 'Close' }).click();
  await expect(getProfile(page)).toBeHidden();

  await expect(page.getByText('Dirty none')).toHaveCount(0);
  await expect(page.getByText('Wet none')).toHaveCount(2);
  await expect(page.getByText('Feed none')).toHaveCount(2);

  await page.reload();
  await expect(page.getByText('Wet none')).toHaveCount(2);
  await expect(page.getByText('Dirty none')).toHaveCount(0);
});

test('each parent picks their own lines', async ({ page, browser }) => {
  const profile: Locator = await openProfile(page);
  const lastFeed = profile.getByRole('switch', { name: 'Last feed' });
  await lastFeed.click();
  await expect(lastFeed).not.toBeChecked();
  await expect(page.getByText('Feed none')).toHaveCount(0);

  const otherParent = await signInOnAnotherPhone(browser, PARENT_B);
  await expect(otherParent.getByText('Feed none')).toHaveCount(2);
});
