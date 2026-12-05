import { expect, Locator, test } from '@playwright/test';
import { childCard, includeBaby, openAddSheet, textBoxWithLabel } from './support/add-sheet';
import { resetEntriesAndNames } from './support/local-database';
import { PARENT_A, signIn } from './support/parents';
import { getProfile, openProfile } from './support/profile';

test.beforeEach(async ({ page }) => {
  await resetEntriesAndNames();
  await signIn(page, PARENT_A);
});

test('renaming a baby also renames them in past entries', async ({ page }) => {
  const sheet = await openAddSheet(page, 'Bottle');
  await includeBaby(childCard(sheet, 'Baby A'), 'Include in this feed');
  await includeBaby(childCard(sheet, 'Baby B'), 'Include in this feed');
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Baby A: 3 oz breast milk')).toBeVisible();
  await expect(page.getByText('Baby B: 3 oz breast milk')).toBeVisible();

  const profile: Locator = await openProfile(page);
  await profile.getByRole('button', { name: 'Household' }).click();
  // Each name field is labelled with the baby's slot letter ("Name for A"). A name saves when the
  // field is left, or on Enter.
  await textBoxWithLabel(profile, 'Name for A').fill('Ellie');
  await textBoxWithLabel(profile, 'Name for A').blur();
  await textBoxWithLabel(profile, 'Name for B').fill('Rose');
  await textBoxWithLabel(profile, 'Name for B').press('Enter');
  await profile.getByRole('button', { name: 'back' }).click();
  await profile.getByRole('button', { name: 'Close' }).click();
  await expect(getProfile(page)).toBeHidden();

  // History references the baby, not the name, so the old entry follows the rename.
  await expect(page.getByText('Ellie: 3 oz breast milk')).toBeVisible();
  await expect(page.getByText('Rose: 3 oz breast milk')).toBeVisible();
  await expect(page.getByText(/^Baby A:/)).toHaveCount(0);
  await expect(page.getByText(/^Baby B:/)).toHaveCount(0);
});

test("a blank name isn't saved", async ({ page }) => {
  const profile: Locator = await openProfile(page);
  await profile.getByRole('button', { name: 'Household' }).click();
  await textBoxWithLabel(profile, 'Name for A').fill('');
  await textBoxWithLabel(profile, 'Name for A').blur();

  await expect(profile.getByText('Enter a name')).toBeVisible();
  await profile.getByRole('button', { name: 'back' }).click();
  await profile.getByRole('button', { name: 'Close' }).click();
  await expect(getProfile(page)).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Baby A', exact: true })).toBeVisible();
});
