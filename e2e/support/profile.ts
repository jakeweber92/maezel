import { expect, Locator, Page } from '@playwright/test';

/**
 * The Profile (open or not). Ionic's ion-modal puts the dialog role and its name inside its shadow
 * DOM, while the profile's content sits outside it, so the profile is the ion-modal that holds that
 * dialog. It's hidden once the profile closes.
 */
export function getProfile(page: Page): Locator {
  return page.locator('ion-modal', {
    has: page.getByRole('dialog', { name: 'Profile' }),
  });
}

/** Opens the Profile from the Profile button in the home header, and returns it. */
export async function openProfile(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'Profile', exact: true }).click();
  const profile: Locator = getProfile(page);
  await expect(profile.getByRole('button', { name: 'Sign out' })).toBeVisible();
  return profile;
}
