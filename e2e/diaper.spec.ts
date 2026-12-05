import { expect, test } from '@playwright/test';
import { childCard, openAddSheet } from './support/add-sheet';
import { resetColorsAndSettings, resetEntriesAndNames } from './support/local-database';
import { PARENT_A, signIn } from './support/parents';
import { answerDeleteEntryAlert, swipeEntryLeft, timelineEntry } from './support/timeline';

test.beforeEach(async ({ page }) => {
  await resetEntriesAndNames();
  await resetColorsAndSettings();
  await signIn(page, PARENT_A);
});

test('logs a diaper for both babies, each with what was in it', async ({ page }) => {
  await expect(page.getByText('Wet none')).toHaveCount(2);
  await expect(page.getByText('Dirty none')).toHaveCount(2);

  const sheet = await openAddSheet(page, 'Diaper');
  // Every baby starts left out; picking what was in it turns them on.
  await childCard(sheet, 'Baby A').getByRole('radio', { name: 'Wet' }).click();
  await childCard(sheet, 'Baby B').getByRole('radio', { name: 'Both' }).click();
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();

  await expect(sheet).toBeHidden();
  await expect(page.getByText('Baby A: wet diaper', { exact: true })).toBeVisible();
  await expect(page.getByText('Baby B: wet and dirty diaper', { exact: true })).toBeVisible();
  // Both babies have had a wet diaper; only Baby B a dirty one.
  await expect(page.getByText('Wet none')).toHaveCount(0);
  await expect(page.getByText('Dirty none')).toHaveCount(1);
  // A diaper isn't a feed.
  await expect(page.getByText('Feed none')).toHaveCount(2);
});

test('a baby can be left out of a change', async ({ page }) => {
  const sheet = await openAddSheet(page, 'Diaper');
  await childCard(sheet, 'Baby A').getByRole('radio', { name: 'Dirty' }).click();
  // Baby B is never picked, so they're left out.
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();

  await expect(sheet).toBeHidden();
  await expect(page.getByText('Baby A: dirty diaper', { exact: true })).toBeVisible();
  await expect(page.getByText(/^Baby B:/)).toHaveCount(0);
  await expect(page.getByText('Wet none')).toHaveCount(2);
  await expect(page.getByText('Dirty none')).toHaveCount(1);
});

test('Save stays disabled until at least one baby is included', async ({ page }) => {
  const sheet = await openAddSheet(page, 'Diaper');
  await expect(sheet.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();

  await childCard(sheet, 'Baby A').getByRole('radio', { name: 'Wet' }).click();
  await expect(sheet.getByRole('button', { name: 'Save', exact: true })).toBeEnabled();
});

test("deleting a baby's last dirty diaper takes it off their card", async ({ page }) => {
  const sheet = await openAddSheet(page, 'Diaper');
  await childCard(sheet, 'Baby A').getByRole('radio', { name: 'Dirty' }).click();
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByText('Dirty none')).toHaveCount(1);

  await swipeEntryLeft(page, timelineEntry(page, page.getByText('Baby A: dirty diaper')));
  await page.getByRole('button', { name: 'Delete' }).click();
  await answerDeleteEntryAlert(page, "Baby A's dirty diaper", 'Delete');

  await expect(page.getByText('Baby A: dirty diaper')).toBeHidden();
  await expect(page.getByText('Dirty none')).toHaveCount(2);
});
