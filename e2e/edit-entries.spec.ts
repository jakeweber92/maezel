import { expect, Locator, Page, test } from '@playwright/test';
import {
  childCard,
  closeSheet,
  getAddSheet,
  includeBaby,
  openAddSheet,
  openEditSheet,
  selectTab,
  textBoxWithPlaceholder,
  timeButton,
} from './support/add-sheet';
import {
  resetColorsAndSettings,
  resetEntriesAndNames,
  saveBottle,
  saveBottlesTogether,
  saveDiaperChange,
  saveFinishedBreastfeed,
  saveNote,
  saveRunningBreastfeed,
  saveRunningSleep,
  saveSleeps,
} from './support/local-database';
import { confirmInAlert } from './support/alerts';
import { PARENT_A, PARENT_B, signIn, signInOnAnotherPhone } from './support/parents';
import { endSleepButton, expectAwakeOnSheet } from './support/sleep';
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

test('tapping a finished sleep on the timeline edits its times, on the Past sleep form', async ({
  page,
}) => {
  await saveSleeps([1], 3, 2);
  await signIn(page, PARENT_A);
  await expect(wokeUpLine(page, 'Baby A')).toHaveText(/slept 1h 0m$/);

  const sheet: Locator = await openEditSheet(page, wokeUpLine(page, 'Baby A'));
  await expect(sheet.getByText('Edit sleep')).toBeVisible();
  const babyA: Locator = childCard(sheet, 'Baby A');
  await expect(babyA.getByRole('switch')).toHaveCount(0);
  await pickDateTime(babyA.getByRole('button', { name: 'Fell asleep at' }), getHoursAgo(4));
  await expect(babyA.getByText('2h 0m', { exact: true })).toBeVisible();
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(sheet).toBeHidden();

  await expect(wokeUpLine(page, 'Baby A')).toHaveText(/slept 2h 0m$/);
});

test('tapping a sleep still going opens the Sleep timer, where End Sleep ends it', async ({
  page,
}) => {
  await saveRunningSleep(1, 1);
  await signIn(page, PARENT_A);

  await page.getByText('Baby A: Fell asleep', { exact: true }).click();
  const sheet: Locator = getAddSheet(page);
  await expect(sheet.getByRole('tab', { name: 'Sleep', selected: true })).toBeVisible();
  await expect(sheet.getByRole('tab', { name: 'Active Timer', selected: true })).toBeVisible();
  await endSleepButton(childCard(sheet, 'Baby A')).click();
  await expectAwakeOnSheet(childCard(sheet, 'Baby A'));
  await closeSheet(sheet);

  await expect(wokeUpLine(page, 'Baby A')).toHaveText(/slept 1h (0|1)m$/);
});

test('Past sleep adds a sleep while the baby is asleep, once its times are clear of it', async ({
  page,
}) => {
  await saveRunningSleep(1, 1);
  await signIn(page, PARENT_A);

  const sheet: Locator = await openAddSheet(page, 'Sleep');
  await selectTab(sheet, 'Past sleep');
  const babyA: Locator = childCard(sheet, 'Baby A');
  // Each baby starts off, and Save needs one.
  await expect(
    sheet.getByText('Include at least one baby').filter({ visible: true }),
  ).toBeVisible();

  // Half an hour ago is during the sleep going (it started an hour ago).
  await pickDateTime(babyA.getByRole('button', { name: 'Fell asleep at' }), getHoursAgo(2));
  await pickDateTime(babyA.getByRole('button', { name: 'Woke up at' }), getHoursAgo(0.5));
  await expect(babyA.getByText('Overlaps an existing sleep')).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Save Selected' })).toBeDisabled();

  await pickDateTime(babyA.getByRole('button', { name: 'Woke up at' }), getHoursAgo(1.5));
  await expect(babyA.getByText('Overlaps an existing sleep')).toHaveCount(0);
  await sheet.getByRole('button', { name: 'Save Selected' }).click();
  await expect(sheet).toBeHidden();

  // The wheels pick whole minutes, so a minute can tick over between the two picks.
  await expect(wokeUpLine(page, 'Baby A')).toHaveText(/slept (30|31)m$/);
  await expect(page.getByRole('button', { name: /Sleeping/ })).toBeVisible();
});

test('tapping a finished breastfeed edits it, on the Past feed form', async ({ page }) => {
  await saveFinishedBreastfeed(1, 1, 10);
  await signIn(page, PARENT_A);

  const sheet: Locator = await openEditSheet(page, page.getByText('Baby A: Breastfed 10 min'));
  await expect(sheet.getByText('Edit breastfeed')).toBeVisible();
  const babyA: Locator = childCard(sheet, 'Baby A');
  await expect(babyA.getByRole('button', { name: 'Amount in min' })).toHaveText(/^10\s*min/);

  await pickAmount(babyA, 15, 'min');
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(sheet).toBeHidden();

  await expect(page.getByText('Baby A: Breastfed 15 min', { exact: true })).toBeVisible();
  await expect(page.getByText('Baby A: Breastfed 10 min', { exact: true })).toHaveCount(0);
});

test('Past feed adds a feed while one is going, once its times are clear of it', async ({
  page,
}) => {
  await saveRunningBreastfeed(1, 10, 0);
  await signIn(page, PARENT_A);

  const sheet: Locator = await openAddSheet(page, 'Breast');
  await selectTab(sheet, 'Past feed');
  const babyA: Locator = childCard(sheet, 'Baby A');
  await pickAmount(babyA, 20, 'min');
  await expect(babyA.getByText('Pick when it started')).toBeVisible();

  // 15 minutes ago, for 20 minutes, would end in the future.
  await pickDateTime(timeButton(babyA, 'Started'), new Date(Date.now() - 15 * 60_000));
  await expect(babyA.getByText("Can't save a time that ends in the future")).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Save Selected' })).toBeDisabled();

  // 15 minutes ago, for 8 minutes, runs into the feed going (started 10 minutes ago).
  await pickAmount(babyA, 8, 'min');
  await expect(babyA.getByText('Overlaps an existing feed')).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Save Selected' })).toBeDisabled();

  await pickDateTime(timeButton(babyA, 'Started'), getHoursAgo(2));
  await sheet.getByRole('button', { name: 'Save Selected' }).click();
  await expect(sheet).toBeHidden();

  await expect(page.getByText('Baby A: Breastfed 8 min', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /Breastfeeding/ })).toBeVisible();
});

test('Past feed: the shared Started and How long go for every baby switched on', async ({
  page,
}) => {
  await signIn(page, PARENT_A);

  const sheet: Locator = await openAddSheet(page, 'Breast');
  await selectTab(sheet, 'Past feed');
  // The shared rows are the first on the sheet, above the cards.
  const sharedRows: Locator = sheet.locator('app-past-feed-form ion-list');
  await pickDateTime(timeButton(sharedRows, 'Started'), getHoursAgo(3));
  await pickAmount(sharedRows, 25, 'min');
  await includeBaby(childCard(sheet, 'Baby A'), 'Include in this feed');
  await includeBaby(childCard(sheet, 'Baby B'), 'Include in this feed');
  await sheet.getByRole('button', { name: 'Save Selected' }).click();
  await expect(sheet).toBeHidden();

  await expect(page.getByText('Baby A: Breastfed 25 min', { exact: true })).toBeVisible();
  await expect(page.getByText('Baby B: Breastfed 25 min', { exact: true })).toBeVisible();
});

test('an edited entry shows who added it, and who last edited it once it has been edited', async ({
  page,
  browser,
}) => {
  await signIn(page, PARENT_A);
  let sheet: Locator = await openAddSheet(page, 'Note');
  const noteBox: Locator = textBoxWithPlaceholder(
    sheet,
    'e.g. Both woke up ~2am, soothed and back to sleep. No feed.',
  );
  await noteBox.fill('Tummy time');
  await sheet.getByRole('button', { name: 'Save Note' }).click();
  await expect(sheet).toBeHidden();

  const otherPhone: Page = await signInOnAnotherPhone(browser, PARENT_B);
  sheet = await openEditSheet(otherPhone, otherPhone.getByText('Tummy time'));
  await expect(sheet.getByText(/Added by Parent A · /)).toBeVisible();
  await expect(sheet.getByText(/Last edited by/)).toHaveCount(0);

  await textBoxWithPlaceholder(
    sheet,
    'e.g. Both woke up ~2am, soothed and back to sleep. No feed.',
  ).fill('Tummy time, 10 minutes');
  await sheet.getByRole('button', { name: 'Save Note' }).click();
  await expect(sheet).toBeHidden();

  sheet = await openEditSheet(page, page.getByText('Tummy time, 10 minutes'));
  await expect(sheet.getByText(/Added by Parent A · /)).toBeVisible();
  await expect(sheet.getByText(/Last edited by Parent B · /)).toBeVisible();
});

test('Delete Entry asks first, and Cancel keeps the entry', async ({ page }) => {
  await saveBottle(1, 3, 'formula', 1);
  await signIn(page, PARENT_A);

  const sheet: Locator = await openEditSheet(page, page.getByText('Baby A: 3 oz formula'));
  await sheet.getByRole('button', { name: 'Delete Entry' }).click();
  await confirmInAlert(page, 'Delete this entry?', 'Cancel');

  await expect(sheet.getByText('Edit bottle')).toBeVisible();
  await closeSheet(sheet);
  await expect(page.getByText('Baby A: 3 oz formula')).toBeVisible();
});

test('Delete Entry deletes every baby on the line once confirmed', async ({ page }) => {
  await saveBottlesTogether([1, 2], 3, 'formula', 1);
  await signIn(page, PARENT_A);

  const sheet: Locator = await openEditSheet(page, page.getByText('Baby A: 3 oz formula'));
  await expect(childCard(sheet, 'Baby B')).toBeVisible();
  await sheet.getByRole('button', { name: 'Delete Entry' }).click();
  await confirmInAlert(page, 'Delete this entry?', 'Delete');

  await expect(sheet).toBeHidden();
  await expect(page.getByText('Baby A: 3 oz formula')).toHaveCount(0);
  await expect(page.getByText('Baby B: 3 oz formula')).toHaveCount(0);
});

test('Past sleep catches an overlap with an older sleep, not just the newest', async ({ page }) => {
  // The older sleep is 6 to 4 hours ago; the newest is 2 to 1 hours ago.
  await saveSleeps([1], 6, 4);
  await saveSleeps([1], 2, 1);
  await signIn(page, PARENT_A);

  const sheet: Locator = await openAddSheet(page, 'Sleep');
  await selectTab(sheet, 'Past sleep');
  const babyA: Locator = childCard(sheet, 'Baby A');
  await includeBaby(babyA, 'Include in this sleep');
  await pickDateTime(babyA.getByRole('button', { name: 'Fell asleep at' }), getHoursAgo(5));
  await pickDateTime(babyA.getByRole('button', { name: 'Woke up at' }), getHoursAgo(3));
  await expect(babyA.getByText('Overlaps an existing sleep')).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Save Selected' })).toBeDisabled();

  // Between the two sleeps, clear of both.
  await pickDateTime(babyA.getByRole('button', { name: 'Fell asleep at' }), getHoursAgo(3.5));
  await expect(babyA.getByText('Overlaps an existing sleep')).toHaveCount(0);
  await sheet.getByRole('button', { name: 'Save Selected' }).click();
  await expect(sheet).toBeHidden();
});

test('editing a sleep onto an older sleep is caught, but its own times are not an overlap', async ({
  page,
}) => {
  await saveSleeps([1], 6, 4);
  await saveSleeps([1], 2, 1);
  await signIn(page, PARENT_A);

  const sheet: Locator = await openEditSheet(page, wokeUpLine(page, 'Baby A').first());
  const babyA: Locator = childCard(sheet, 'Baby A');
  // Opened as saved, it doesn't overlap itself.
  await expect(babyA.getByText('Overlaps an existing sleep')).toHaveCount(0);
  await expect(sheet.getByRole('button', { name: 'Save', exact: true })).toBeEnabled();

  await pickDateTime(babyA.getByRole('button', { name: 'Fell asleep at' }), getHoursAgo(5));
  await expect(babyA.getByText('Overlaps an existing sleep')).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
});

test('Past feed catches an overlap with an older feed, not just the newest', async ({ page }) => {
  // The older feed is 5 hours ago for 30 minutes; the newest is an hour ago.
  await saveFinishedBreastfeed(1, 5, 30);
  await saveFinishedBreastfeed(1, 1, 10);
  await signIn(page, PARENT_A);

  const sheet: Locator = await openAddSheet(page, 'Breast');
  await selectTab(sheet, 'Past feed');
  const babyA: Locator = childCard(sheet, 'Baby A');
  await includeBaby(babyA, 'Include in this feed');
  await pickAmount(babyA, 20, 'min');
  await pickDateTime(timeButton(babyA, 'Started'), getHoursAgo(4.75));
  await expect(babyA.getByText('Overlaps an existing feed')).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Save Selected' })).toBeDisabled();

  await pickDateTime(timeButton(babyA, 'Started'), getHoursAgo(3));
  await expect(babyA.getByText('Overlaps an existing feed')).toHaveCount(0);
  await sheet.getByRole('button', { name: 'Save Selected' }).click();
  await expect(sheet).toBeHidden();
});
