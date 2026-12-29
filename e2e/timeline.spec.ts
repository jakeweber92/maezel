import { expect, Page, test } from '@playwright/test';
import { openAddSheet, textBoxWithPlaceholder } from './support/add-sheet';
import { resetEntriesAndNames, saveBottle, saveNotesAnHourApart } from './support/local-database';
import { PARENT_A, signIn } from './support/parents';
import { answerDeleteEntryAlert, swipeEntryLeft } from './support/timeline';

test.beforeEach(async ({ page }) => {
  await resetEntriesAndNames();
  await signIn(page, PARENT_A);
});

async function logNote(page: Page, text: string): Promise<void> {
  const sheet = await openAddSheet(page, 'Note');
  await textBoxWithPlaceholder(
    sheet,
    'e.g. Both woke up ~2am, soothed and back to sleep. No feed.',
  ).fill(text);
  await sheet.getByRole('button', { name: 'Save Note' }).click();
  await expect(sheet).toBeHidden();
}

test("today's entries are listed under a Today heading", async ({ page }) => {
  await expect(page.getByText('Nothing logged yet.')).toBeVisible();

  await logNote(page, 'Tummy time');

  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible();
  await expect(page.getByText('Tummy time')).toBeVisible();
  await expect(page.getByText('Nothing logged yet.')).toBeHidden();
});

test('swiping an entry left offers Delete, which removes it once confirmed', async ({ page }) => {
  await logNote(page, 'Delete me');
  const entry = page.getByText('Delete me');

  await swipeEntryLeft(page, entry);
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await answerDeleteEntryAlert(page, 'the note', 'Delete');

  await expect(entry).toBeHidden();
});

/** "Note 1" (an hour ago) to "Note 40" (40 hours ago): more than the first page shows. */
const FORTY_NOTES: string[] = Array.from(
  { length: 40 },
  (_: unknown, index: number) => `Note ${index + 1}`,
);

test('scrolling to the bottom loads the older entries', async ({ page }) => {
  await saveNotesAnHourApart(FORTY_NOTES);
  await page.reload();

  await expect(page.getByText('Note 1', { exact: true })).toBeVisible();
  await expect(page.getByText('Note 40', { exact: true })).toHaveCount(0);

  await page.getByText('Note 30', { exact: true }).scrollIntoViewIfNeeded();

  await expect(page.getByText('Note 40', { exact: true })).toBeVisible();
});

test("the last-fed card shows a feed older than the timeline's first page", async ({ page }) => {
  await saveBottle(1, 4, 'formula', 50);
  await saveNotesAnHourApart(FORTY_NOTES);
  await page.reload();

  await expect(page.getByText('Note 1', { exact: true })).toBeVisible();
  await expect(page.getByText('Baby A: 4 oz formula')).toHaveCount(0);
  await expect(page.getByText(/Feed 2d 2h/)).toBeVisible();
});

test('Cancel on "Delete the note at …?" keeps the entry', async ({ page }) => {
  await logNote(page, 'Keep me');
  await swipeEntryLeft(page, page.getByText('Keep me'));
  await page.getByRole('button', { name: 'Delete' }).click();

  await answerDeleteEntryAlert(page, 'the note', 'Cancel');

  await expect(page.getByText('Keep me')).toBeVisible();
});
