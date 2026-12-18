import { expect, Locator, test } from '@playwright/test';
import { openAddSheet, selectTab, textBoxWithPlaceholder } from './support/add-sheet';
import { timelineEntry } from './support/timeline';
import { resetEntriesAndNames } from './support/local-database';
import { PARENT_A, signIn } from './support/parents';

const NOTE_PLACEHOLDER = 'e.g. Both woke up ~2am, soothed and back to sleep. No feed.';

test.beforeEach(async ({ page }) => {
  await resetEntriesAndNames();
  await signIn(page, PARENT_A);
});

test('logs a note with no feed', async ({ page }) => {
  const sheet = await openAddSheet(page, 'Note');
  await textBoxWithPlaceholder(sheet, NOTE_PLACEHOLDER).fill('Both woke up at 2am, back to sleep');
  await sheet.getByRole('button', { name: 'Save Note' }).click();

  await expect(sheet).toBeHidden();
  await expect(page.getByText('Both woke up at 2am, back to sleep')).toBeVisible();
  // A note isn't a feed: the last-fed cards don't change.
  await expect(page.getByText('Feed none')).toHaveCount(2);
});

test('Save note stays disabled until something is written', async ({ page }) => {
  const sheet = await openAddSheet(page, 'Note');
  const saveNote = sheet.getByRole('button', { name: 'Save Note' });
  await expect(saveNote).toBeDisabled();

  await textBoxWithPlaceholder(sheet, NOTE_PLACEHOLDER).fill('   ');
  await expect(saveNote).toBeDisabled();

  await textBoxWithPlaceholder(sheet, NOTE_PLACEHOLDER).fill('Hiccups');
  await expect(saveNote).toBeEnabled();
});

test('notes go on the Note tab: the other tabs have no note boxes', async ({ page }) => {
  const sheet = await openAddSheet(page, 'Bottle');
  for (const tab of ['Bottle', 'Breast', 'Diaper']) {
    await selectTab(sheet, tab);
    await expect(sheet.getByRole('textbox', { name: /^Note for/ })).toHaveCount(0);
  }
});

test('a note can be for some of the babies: their names go with it', async ({ page }) => {
  const sheet = await openAddSheet(page, 'Note');
  await checkBaby(sheet, 'Baby B');
  await textBoxWithPlaceholder(sheet, NOTE_PLACEHOLDER).fill('Spit up after the bottle');
  await sheet.getByRole('button', { name: 'Save Note' }).click();

  await expect(sheet).toBeHidden();
  const line = timelineEntry(page, page.getByText('Spit up after the bottle'));
  await expect(line.getByText('Baby B', { exact: true })).toBeVisible();
  await expect(line.getByText('Baby A', { exact: true })).toHaveCount(0);
});

test('a note for both babies names both; with none checked, it names no baby', async ({ page }) => {
  let sheet = await openAddSheet(page, 'Note');
  await checkBaby(sheet, 'Baby A');
  await checkBaby(sheet, 'Baby B');
  await textBoxWithPlaceholder(sheet, NOTE_PLACEHOLDER).fill('Both woke at 2am');
  await sheet.getByRole('button', { name: 'Save Note' }).click();
  await expect(sheet).toBeHidden();

  sheet = await openAddSheet(page, 'Note');
  await textBoxWithPlaceholder(sheet, NOTE_PLACEHOLDER).fill('Ordered more formula');
  await sheet.getByRole('button', { name: 'Save Note' }).click();
  await expect(sheet).toBeHidden();

  const bothLine = timelineEntry(page, page.getByText('Both woke at 2am'));
  await expect(bothLine.getByText('Baby A', { exact: true })).toBeVisible();
  await expect(bothLine.getByText('Baby B', { exact: true })).toBeVisible();
  const householdLine = timelineEntry(page, page.getByText('Ordered more formula'));
  await expect(householdLine.getByText(/^Baby [AB]$/)).toHaveCount(0);
});

/** Ticks the baby's checkbox, then waits for Ionic to show it ticked. */
async function checkBaby(sheet: Locator, childName: string): Promise<void> {
  const checkbox: Locator = sheet.getByRole('checkbox', { name: childName });
  await checkbox.click();
  await expect(checkbox).toBeChecked();
}
