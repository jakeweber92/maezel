import { expect, test } from '@playwright/test';
import { resetColorsAndSettings, resetEntriesAndNames } from './support/local-database';
import { PARENT_A, PARENT_B, signIn, signInOnAnotherPhone } from './support/parents';
import { openProfile } from './support/profile';

test.beforeEach(async ({ page }) => {
  await resetEntriesAndNames();
  await resetColorsAndSettings();
  await signIn(page, PARENT_A);
});

test("picking a baby's color saves it for both parents", async ({ page, browser }) => {
  await openProfile(page);
  await page.getByRole('button', { name: 'Household' }).click();
  const colorsForA = page.getByRole('radiogroup', { name: 'Color for A' });
  await expect(colorsForA.getByRole('radio', { name: 'Blue' })).toBeChecked();

  // A color saves as soon as it's tapped.
  await colorsForA.getByRole('radio', { name: 'Lavender' }).click();
  await expect(colorsForA.getByRole('radio', { name: 'Lavender' })).toBeChecked();
  await page.getByRole('button', { name: 'back' }).click();
  await expect(page.getByRole('button', { name: 'Household' })).toBeVisible();

  // The color belongs to the baby, so the other parent sees it too.
  const otherPhone = await signInOnAnotherPhone(browser, PARENT_B);
  await openProfile(otherPhone);
  await otherPhone.getByRole('button', { name: 'Household' }).click();
  const colorsOnOtherPhone = otherPhone.getByRole('radiogroup', { name: 'Color for A' });
  await expect(colorsOnOtherPhone.getByRole('radio', { name: 'Lavender' })).toBeChecked();
  await expect(colorsOnOtherPhone.getByRole('radio', { name: 'Blue' })).not.toBeChecked();
});
