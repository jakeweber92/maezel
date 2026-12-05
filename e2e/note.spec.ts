import { expect, test } from '@playwright/test';
import { openAddSheet, selectTab, textBoxWithPlaceholder } from './support/add-sheet';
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
  await sheet.getByRole('button', { name: 'Save note' }).click();

  await expect(sheet).toBeHidden();
  await expect(page.getByText('Both woke up at 2am, back to sleep')).toBeVisible();
  // A note isn't a feed: the last-fed cards don't change.
  await expect(page.getByText('Feed none')).toHaveCount(2);
});

test('Save note stays disabled until something is written', async ({ page }) => {
  const sheet = await openAddSheet(page, 'Note');
  const saveNote = sheet.getByRole('button', { name: 'Save note' });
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
