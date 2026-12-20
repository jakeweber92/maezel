import { expect, test } from '@playwright/test';
import { childCard, includeBaby, openAddSheet } from './support/add-sheet';
import { resetEntriesAndNames } from './support/local-database';
import { PARENT_A, signIn } from './support/parents';
import { answerDeleteEntryAlert, swipeEntryLeft, timelineEntry } from './support/timeline';
import { pickAmount, pickDateTime } from './support/wheels';

test.beforeEach(async ({ page }) => {
  await resetEntriesAndNames();
  await signIn(page, PARENT_A);
});

test('logs a bottle for both babies, with their own amount and milk', async ({ page }) => {
  await expect(page.getByText('Feed none')).toHaveCount(2);

  let sheet = await openAddSheet(page, 'Bottle');
  await pickAmount(childCard(sheet, 'Baby A'), 4, 'oz');
  await childCard(sheet, 'Baby A').getByRole('radio', { name: 'Formula' }).click();
  await pickAmount(childCard(sheet, 'Baby B'), 2, 'oz');
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();

  await expect(sheet).toBeHidden();
  await expect(page.getByText('Baby A: 4 oz formula')).toBeVisible();
  await expect(page.getByText('Baby B: 2 oz breast milk')).toBeVisible();
  // The timeline doesn't say who logged it.
  await expect(page.getByText('Parent A', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Feed none')).toHaveCount(0);

  // The other way round: Baby A on breast milk, Baby B on formula.
  sheet = await openAddSheet(page, 'Bottle');
  await pickAmount(childCard(sheet, 'Baby A'), 5, 'oz');
  await childCard(sheet, 'Baby A').getByRole('radio', { name: 'Breast milk' }).click();
  await pickAmount(childCard(sheet, 'Baby B'), 3, 'oz');
  await childCard(sheet, 'Baby B').getByRole('radio', { name: 'Formula' }).click();
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();

  await expect(sheet).toBeHidden();
  await expect(page.getByText('Baby A: 5 oz breast milk')).toBeVisible();
  await expect(page.getByText('Baby B: 3 oz formula')).toBeVisible();
});

test('a baby can have their own time, and keeps it when the shared Time changes', async ({
  page,
}) => {
  const sheet = await openAddSheet(page, 'Bottle');
  await pickAmount(childCard(sheet, 'Baby A'), 4, 'oz');
  await pickAmount(childCard(sheet, 'Baby B'), 2, 'oz');
  await pickDateTime(
    childCard(sheet, 'Baby B').getByRole('button', { name: 'Time', exact: true }),
    new Date(Date.now() - 20 * 60_000),
  );
  // The shared Time row is above the cards, so it's the first Time.
  await pickDateTime(
    sheet.getByRole('button', { name: 'Time', exact: true }).first(),
    new Date(Date.now() - 40 * 60_000),
  );
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(sheet).toBeHidden();

  // Baby A followed the shared Time, Baby B kept their own (give or take the minute the wheels
  // can't show).
  await expect(page.getByText(/^Feed (39|40|41)m$/)).toHaveCount(1);
  await expect(page.getByText(/^Feed (19|20|21)m$/)).toHaveCount(1);
});

test('a baby can be left out of a feed', async ({ page }) => {
  // Baby B is asleep: only Baby A has a bottle. Picking an amount switches a baby on; the others
  // stay off.
  let sheet = await openAddSheet(page, 'Bottle');
  await pickAmount(childCard(sheet, 'Baby A'), 4, 'oz');
  await expect(
    childCard(sheet, 'Baby B').getByRole('switch', { name: 'Include in this feed' }),
  ).not.toBeChecked();
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();

  await expect(sheet).toBeHidden();
  await expect(page.getByText('Baby A: 4 oz breast milk')).toBeVisible();
  await expect(page.getByText(/^Baby B:/)).toHaveCount(0);

  // Later Baby B wakes up and has a bottle on their own.
  sheet = await openAddSheet(page, 'Bottle');
  await pickAmount(childCard(sheet, 'Baby B'), 2, 'oz');
  await expect(
    childCard(sheet, 'Baby A').getByRole('switch', { name: 'Include in this feed' }),
  ).not.toBeChecked();
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();

  await expect(sheet).toBeHidden();
  await expect(page.getByText('Baby B: 2 oz breast milk')).toBeVisible();
  // Baby A's only feed is still the first one.
  await expect(page.getByText(/^Baby A:/)).toHaveCount(1);
});

test('Save stays disabled until at least one baby is included', async ({ page }) => {
  // Every baby starts switched off. (The Diaper tab, out of sight, has the same message.)
  const sheet = await openAddSheet(page, 'Bottle');
  await expect(sheet.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
  await expect(
    sheet.getByText('Include at least one baby').filter({ visible: true }),
  ).toBeVisible();

  // Tapping a baby's milk switches them on.
  await childCard(sheet, 'Baby A').getByRole('radio', { name: 'Formula' }).click();
  await expect(
    childCard(sheet, 'Baby A').getByRole('switch', { name: 'Include in this feed' }),
  ).toBeChecked();
  await expect(sheet.getByRole('button', { name: 'Save', exact: true })).toBeEnabled();
  await expect(sheet.getByText('Include at least one baby').filter({ visible: true })).toBeHidden();
});

test('− and + change the amount by half an ounce', async ({ page }) => {
  const sheet = await openAddSheet(page, 'Bottle');
  // Both start at 3 oz. Baby A goes up a half, Baby B goes down a half.
  const babyA = childCard(sheet, 'Baby A');
  await babyA.getByRole('button', { name: 'More' }).click();
  await babyA.getByRole('button', { name: 'More' }).click();
  await babyA.getByRole('button', { name: 'Less' }).click();
  const babyB = childCard(sheet, 'Baby B');
  await babyB.getByRole('button', { name: 'Less' }).click();
  await babyB.getByRole('button', { name: 'Less' }).click();
  await babyB.getByRole('button', { name: 'More' }).click();
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();

  await expect(sheet).toBeHidden();
  await expect(page.getByText('Baby A: 3.5 oz breast milk')).toBeVisible();
  await expect(page.getByText('Baby B: 2.5 oz breast milk')).toBeVisible();
});

test("each baby's amount and milk pre-fill from their last bottle", async ({ page }) => {
  let sheet = await openAddSheet(page, 'Bottle');
  await pickAmount(childCard(sheet, 'Baby A'), 5, 'oz');
  await childCard(sheet, 'Baby A').getByRole('radio', { name: 'Formula' }).click();
  await pickAmount(childCard(sheet, 'Baby B'), 2, 'oz');
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(sheet).toBeHidden();

  // Save again, only switching both babies on: the same bottles are logged a second time.
  sheet = await openAddSheet(page, 'Bottle');
  await includeBaby(childCard(sheet, 'Baby A'), 'Include in this feed');
  await includeBaby(childCard(sheet, 'Baby B'), 'Include in this feed');
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();

  await expect(page.getByText('Baby A: 5 oz formula')).toHaveCount(2);
  await expect(page.getByText('Baby B: 2 oz breast milk')).toHaveCount(2);
});

test("both babies' bottles saved together share one line, a row per baby", async ({ page }) => {
  const sheet = await openAddSheet(page, 'Bottle');
  await pickAmount(childCard(sheet, 'Baby A'), 4, 'oz');
  await pickAmount(childCard(sheet, 'Baby B'), 2, 'oz');
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();

  await expect(sheet).toBeHidden();
  const line = timelineEntry(page, page.getByText('Baby A: 4 oz breast milk'));
  await expect(line.getByText('Baby B: 2 oz breast milk')).toBeVisible();
});

// Deleting just one baby out of a combined line waits for editing a saved entry (USE-CASES #20).
test("swiping a combined line deletes both babies' bottles, after one confirm naming both", async ({
  page,
}) => {
  const sheet = await openAddSheet(page, 'Bottle');
  await pickAmount(childCard(sheet, 'Baby A'), 4, 'oz');
  await pickAmount(childCard(sheet, 'Baby B'), 2, 'oz');
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(sheet).toBeHidden();

  await swipeEntryLeft(page, timelineEntry(page, page.getByText('Baby A: 4 oz breast milk')));
  await page.getByRole('button', { name: 'Delete' }).click();
  await answerDeleteEntryAlert(page, "Baby A and Baby B's bottles", 'Delete');

  await expect(page.getByText('Baby A: 4 oz breast milk')).toBeHidden();
  await expect(page.getByText('Baby B: 2 oz breast milk')).toBeHidden();
  await expect(page.getByText('Feed none')).toHaveCount(2);
});

test('the baby cards say how long since the last feed, under "Since last"', async ({ page }) => {
  await expect(page.getByText('Since last', { exact: true })).toHaveCount(2);
  await expect(page.getByText('Feed none')).toHaveCount(2);

  const sheet = await openAddSheet(page, 'Bottle');
  await includeBaby(childCard(sheet, 'Baby A'), 'Include in this feed');
  await includeBaby(childCard(sheet, 'Baby B'), 'Include in this feed');
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(sheet).toBeHidden();

  // Just the time since, e.g. "Feed 0m": "Since last" already says it's how long ago.
  await expect(page.getByText(/^Feed \d+m$/)).toHaveCount(2);
  await expect(page.getByText('Feed none')).toHaveCount(0);
});
