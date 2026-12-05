import { expect, Page, test } from '@playwright/test';
import { resetColorsAndSettings, resetEntriesAndNames } from './support/local-database';
import { PARENT_A, PARENT_B, signIn, signInOnAnotherPhone } from './support/parents';
import { openProfile } from './support/profile';

// The phone itself is in light mode, so choosing Dark is a visible change.
test.use({ colorScheme: 'light' });

/**
 * Rosé Pine's text color in light mode (Dawn) and in dark mode, as shown by the page's content.
 * Ionic's scrolling area is also a "main" landmark, so the page's own content is the last one.
 */
const LIGHT_TEXT: string = 'rgb(87, 82, 121)';
const DARK_TEXT: string = 'rgb(224, 222, 244)';

test.beforeEach(async ({ page }) => {
  await resetEntriesAndNames();
  await resetColorsAndSettings();
  await signIn(page, PARENT_A);
});

/**
 * Picks System, Light or Dark in Profile's Appearance select. Ionic's ion-select puts its button in
 * its shadow DOM under the text it shows, so the tap goes to the ion-select that holds that button.
 */
async function pickAppearance(page: Page, appearance: 'System' | 'Light' | 'Dark'): Promise<void> {
  await page
    .locator('ion-select', { has: page.getByRole('button', { name: /^Appearance, / }) })
    .click();
  await page.getByRole('radio', { name: appearance }).click();
  await expect(page.getByRole('button', { name: `Appearance, ${appearance}` })).toBeVisible();
}

test('choosing Dark switches the app to dark mode and follows you to another phone', async ({
  page,
  browser,
}) => {
  await openProfile(page);
  await expect(page.getByRole('button', { name: 'Appearance, System' })).toBeVisible();
  await expect(page.getByRole('main').last()).toHaveCSS('color', LIGHT_TEXT);

  await pickAppearance(page, 'Dark');
  await expect(page.getByRole('main').last()).toHaveCSS('color', DARK_TEXT);

  // Saved to the account: the same parent on another phone (also in light mode) gets Dark.
  const otherPhone = await signInOnAnotherPhone(browser, PARENT_A);
  await openProfile(otherPhone);
  await expect(otherPhone.getByRole('button', { name: 'Appearance, Dark' })).toBeVisible();
  await expect(otherPhone.getByRole('main').last()).toHaveCSS('color', DARK_TEXT);
});

test('each parent has their own appearance', async ({ page, browser }) => {
  await openProfile(page);
  await pickAppearance(page, 'Dark');
  await expect(page.getByRole('main').last()).toHaveCSS('color', DARK_TEXT);

  const otherParent = await signInOnAnotherPhone(browser, PARENT_B);
  await openProfile(otherParent);
  await expect(otherParent.getByRole('button', { name: 'Appearance, System' })).toBeVisible();
  await expect(otherParent.getByRole('main').last()).toHaveCSS('color', LIGHT_TEXT);
});
