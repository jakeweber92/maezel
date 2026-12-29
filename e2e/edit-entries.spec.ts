import { expect, Locator, Page, test } from '@playwright/test';
import {
  childCard,
  closeSheet,
  getAddSheet,
  includeBaby,
  openAddSheet,
  openEditSheet,
  textBoxWithPlaceholder,
  timeButton,
} from './support/add-sheet';
import {
  resetColorsAndSettings,
  resetEntriesAndNames,
  saveBottle,
  saveDiaperChange,
  saveFinishedBreastfeed,
  saveNote,
  saveRunningBreastfeed,
  saveRunningSleep,
  saveSleeps,
} from './support/local-database';
import { PARENT_A, signIn } from './support/parents';
import { expectSleepEndedOnSheet } from './support/sleep';
import { pickStopwatchMinutes, savedFeedLine } from './support/stopwatch';
import { timelineEntry } from './support/timeline';
import { pickAmount, pickDateTime } from './support/wheels';

test.beforeEach(async () => {
  await resetEntriesAndNames();
  await resetColorsAndSettings();
});

/** "Baby A: Woke up · slept 1h 24m": the wake-up row, with how long they slept. */
function wokeUpLine(page: Page, childName: string): Locator {
  return page.getByText(new RegExp(`^${childName}: Woke up ?· slept `));
}

/** A time `hoursAgo` hours ago, on the whole minute (as the wheels pick it). */
function getHoursAgo(hoursAgo: number): Date {
  return new Date(Math.floor(Date.now() / 60_000) * 60_000 - hoursAgo * 60 * 60_000);
}

test('tapping a bottle on the timeline edits it', async ({ page }) => {
  await saveBottle(1, 3, 'formula', 1);
  await signIn(page, PARENT_A);

  const sheet: Locator = await openEditSheet(page, page.getByText('Baby A: 3 oz formula'));
  await expect(sheet.getByText('Edit bottle')).toBeVisible();
  // Only the baby on the line, with what was saved.
  const babyA: Locator = childCard(sheet, 'Baby A');
  await expect(childCard(sheet, 'Baby B')).toHaveCount(0);
  await expect(babyA.getByRole('switch')).toHaveCount(0);
  await expect(babyA.getByRole('button', { name: 'Amount in oz' })).toHaveText(/^3\s*oz/);

  await pickAmount(babyA, 5, 'oz');
  await babyA.getByRole('radio', { name: 'Breast milk' }).click();
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(sheet).toBeHidden();

  await expect(page.getByText('Baby A: 5 oz breast milk', { exact: true })).toBeVisible();
  await expect(page.getByText('Baby A: 3 oz formula', { exact: true })).toHaveCount(0);
});

test('tapping a diaper on the timeline edits it', async ({ page }) => {
  await saveDiaperChange(2, 'pee', 1);
  await signIn(page, PARENT_A);

  const sheet: Locator = await openEditSheet(page, page.getByText('Baby B: wet diaper'));
  await expect(sheet.getByText('Edit diaper')).toBeVisible();
  const babyB: Locator = childCard(sheet, 'Baby B');
  await expect(babyB.getByRole('radio', { name: 'Wet' })).toBeChecked();

  await babyB.getByRole('radio', { name: 'Both' }).click();
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(sheet).toBeHidden();

  await expect(page.getByText('Baby B: wet and dirty diaper', { exact: true })).toBeVisible();
  await expect(page.getByText('Baby B: wet diaper', { exact: true })).toHaveCount(0);
});

test('tapping a note on the timeline edits its text and who it is for', async ({ page }) => {
  await saveNote('Fussy after the bottle', [1], 1);
  await signIn(page, PARENT_A);

  const sheet: Locator = await openEditSheet(page, page.getByText('Fussy after the bottle'));
  await expect(sheet.getByText('Edit note')).toBeVisible();
  await expect(sheet.getByRole('checkbox', { name: 'Baby A' })).toBeChecked();
  await expect(sheet.getByRole('checkbox', { name: 'Baby B' })).not.toBeChecked();

  const noteBox: Locator = textBoxWithPlaceholder(
    sheet,
    'e.g. Both woke up ~2am, soothed and back to sleep. No feed.',
  );
  await noteBox.fill('Both fussy after the bottle');
  await sheet.getByRole('checkbox', { name: 'Baby B' }).click();
  await sheet.getByRole('button', { name: 'Save Note' }).click();
  await expect(sheet).toBeHidden();

  const line: Locator = timelineEntry(page, page.getByText('Both fussy after the bottle'));
  await expect(line.getByText('Baby A', { exact: true })).toBeVisible();
  await expect(line.getByText('Baby B', { exact: true })).toBeVisible();
  await expect(page.getByText('Fussy after the bottle', { exact: true })).toHaveCount(0);
});

test('tapping a finished sleep on the timeline edits its times', async ({ page }) => {
  await saveSleeps([1], 3, 2);
  await signIn(page, PARENT_A);
  await expect(wokeUpLine(page, 'Baby A')).toHaveText(/slept 1h 0m$/);

  const sheet: Locator = await openEditSheet(page, wokeUpLine(page, 'Baby A'));
  await expect(sheet.getByText('Edit sleep')).toBeVisible();
  const babyA: Locator = childCard(sheet, 'Baby A');
  await pickDateTime(babyA.getByRole('button', { name: 'Fell asleep at' }), getHoursAgo(4));
  await babyA.getByRole('button', { name: 'Save', exact: true }).click();
  // A card's Save leaves the sheet open, showing what was saved.
  await expect(babyA.getByText('2h 0m', { exact: true })).toBeVisible();
  await closeSheet(sheet);

  await expect(wokeUpLine(page, 'Baby A')).toHaveText(/slept 2h 0m$/);
});

test('the Sleeping banner edits the sleep going, and Save ends it now', async ({ page }) => {
  await saveRunningSleep(1, 1);
  await signIn(page, PARENT_A);

  await page.getByRole('button', { name: /Sleeping/ }).click();
  const sheet: Locator = await expectEditSheet(page, 'Edit sleep');
  const babyA: Locator = childCard(sheet, 'Baby A');
  await expect(childCard(sheet, 'Baby B')).toHaveCount(0);
  await expect(babyA.getByRole('button', { name: 'Woke up at' })).toHaveText(/Now/);

  await babyA.getByRole('button', { name: 'Save', exact: true }).click();
  await expectSleepEndedOnSheet(babyA);
  await closeSheet(sheet);

  await expect(page.getByRole('button', { name: /Sleeping/ })).toHaveCount(0);
  // The wheels show whole minutes, so the start can be up to a minute earlier.
  await expect(wokeUpLine(page, 'Baby A')).toHaveText(/slept 1h (0|1)m$/);
});

test('a past sleep can be added on the Sleep tab while the baby is asleep', async ({ page }) => {
  await saveRunningSleep(1, 1);
  await signIn(page, PARENT_A);

  const sheet: Locator = await openAddSheet(page, 'Sleep');
  const babyA: Locator = childCard(sheet, 'Baby A');
  // Each baby starts off, and Save needs one.
  await expect(
    sheet.getByText('Include at least one baby').filter({ visible: true }),
  ).toBeVisible();
  await includeBaby(babyA, 'Include in this sleep');
  // Their new sleep, starting now, would overlap the one going.
  await expect(babyA.getByText('Overlaps an existing sleep')).toBeVisible();

  await pickDateTime(babyA.getByRole('button', { name: 'Fell asleep at' }), getHoursAgo(4));
  await pickDateTime(babyA.getByRole('button', { name: 'Woke up at' }), getHoursAgo(3));
  await expect(babyA.getByText('Overlaps an existing sleep')).toHaveCount(0);
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(sheet).toBeHidden();

  await expect(wokeUpLine(page, 'Baby A')).toHaveText(/slept 1h 0m$/);
  await expect(page.getByRole('button', { name: /Sleeping/ })).toBeVisible();
});

test('tapping a finished breastfeed edits how long it was', async ({ page }) => {
  await saveFinishedBreastfeed(1, 1, 10);
  await signIn(page, PARENT_A);

  const sheet: Locator = await openEditSheet(page, page.getByText('Baby A: Breastfed 10 min'));
  await expect(sheet.getByText('Edit breastfeed')).toBeVisible();
  const babyA: Locator = childCard(sheet, 'Baby A');
  await expect(babyA.getByRole('button', { name: 'Time in minutes' })).toHaveText('10:00');
  await expect(babyA.getByRole('button', { name: 'Resume' })).toBeVisible();

  await pickStopwatchMinutes(babyA, 15);
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(sheet).toBeHidden();

  await expect(page.getByText('Baby A: Breastfed 15 min', { exact: true })).toBeVisible();
  await expect(page.getByText('Baby A: Breastfed 10 min', { exact: true })).toHaveCount(0);
});

test('Resume starts a finished breastfeed again, from where it ended', async ({ page }) => {
  await saveFinishedBreastfeed(1, 1, 10);
  await signIn(page, PARENT_A);

  const sheet: Locator = await openEditSheet(page, page.getByText('Baby A: Breastfed 10 min'));
  const babyA: Locator = childCard(sheet, 'Baby A');
  await babyA.getByRole('button', { name: 'Resume' }).click();
  // The card is a stopwatch again, carrying on from 10 minutes.
  await expect(babyA.getByRole('button', { name: 'Pause' })).toBeVisible();
  await expect(babyA.getByRole('button', { name: 'Time in minutes' })).toHaveText(/^10:\d\d$/);
  await expect(page.getByRole('button', { name: /Breastfeeding/ })).toBeVisible();

  await sheet.getByRole('button', { name: 'Done & Save' }).click();
  await expect(sheet).toBeHidden();
  await expect(savedFeedLine(page, 'Baby A', 10)).toBeVisible();
  await expect(page.getByRole('button', { name: /Breastfeeding/ })).toHaveCount(0);
});

test('the Breast tab adds a past feed while another is going, once its times are clear of it', async ({
  page,
}) => {
  await saveRunningBreastfeed(1, 10, 0);
  await signIn(page, PARENT_A);

  const sheet: Locator = await openAddSheet(page, 'Breast');
  const babyA: Locator = childCard(sheet, 'Baby A');
  // A new feed: nothing from the one going.
  await expect(babyA.getByRole('button', { name: 'Time in minutes' })).toHaveText('0:00');

  // 5 minutes ago runs into the feed going (started 10 minutes ago).
  await pickDateTime(timeButton(babyA, 'Started'), new Date(Date.now() - 5 * 60_000));
  await expect(babyA.getByText('Overlaps an existing feed')).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();

  await pickDateTime(timeButton(babyA, 'Started'), getHoursAgo(2));
  await pickStopwatchMinutes(babyA, 20);
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(sheet).toBeHidden();

  await expect(page.getByText('Baby A: Breastfed 20 min', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /Breastfeeding/ })).toBeVisible();
});

test("the Breast tab won't start a second feed for a baby already feeding", async ({ page }) => {
  await saveRunningBreastfeed(1, 10, 0);
  await signIn(page, PARENT_A);

  const sheet: Locator = await openAddSheet(page, 'Breast');
  const babyA: Locator = childCard(sheet, 'Baby A');
  await expect(babyA.getByRole('button', { name: 'Start', exact: true })).toBeDisabled();
  // Started now, Baby A's new feed would overlap the one going.
  await expect(babyA.getByText('Overlaps an existing feed')).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Start Both' })).toBeDisabled();

  // Baby B can still start, and the sheet goes on to both feeds.
  await childCard(sheet, 'Baby B').getByRole('button', { name: 'Start', exact: true }).click();
  await expect(childCard(sheet, 'Baby B').getByRole('button', { name: 'Pause' })).toBeVisible();
  await expect(childCard(sheet, 'Baby A').getByRole('button', { name: 'Resume' })).toBeVisible();
  await expect(childCard(sheet, 'Baby A').getByText('Overlaps an existing feed')).toHaveCount(0);
});

test('Start on the Breast tab goes on to the feeds going, with every baby, as the banner shows them', async ({
  page,
}) => {
  await signIn(page, PARENT_A);

  const sheet: Locator = await openAddSheet(page, 'Breast');
  await childCard(sheet, 'Baby B').getByRole('button', { name: 'Start', exact: true }).click();
  await expect(sheet.getByText('Edit breastfeed')).toBeVisible();
  const babyB: Locator = childCard(sheet, 'Baby B');
  await expect(babyB.getByRole('button', { name: 'Pause' })).toBeVisible();
  // Every baby shows, so Baby A can start while Baby B feeds.
  await expect(
    childCard(sheet, 'Baby A').getByRole('button', { name: 'Start', exact: true }),
  ).toBeVisible();

  await sheet.getByRole('button', { name: 'Close' }).click();
  await expect(sheet).toBeHidden();
  await page.getByRole('button', { name: /Breastfeeding/ }).click();
  await expect(sheet.getByText('Edit breastfeed')).toBeVisible();
  await expect(childCard(sheet, 'Baby B').getByRole('button', { name: 'Pause' })).toBeVisible();
});

/** The sheet, once it shows this title (e.g. "Edit sleep"). */
async function expectEditSheet(page: Page, title: string): Promise<Locator> {
  const sheet: Locator = getAddSheet(page);
  await expect(sheet.getByText(title, { exact: true })).toBeVisible();
  return sheet;
}
