import { expect, Locator, Page, test } from '@playwright/test';
import {
  childCard,
  getAddSheet,
  openAddSheet,
  readTimeButton,
  showsTime,
  timeButton,
} from './support/add-sheet';
import { resetEntriesAndNames } from './support/local-database';
import { confirmInAlert } from './support/alerts';
import { PARENT_A, signIn } from './support/parents';
import {
  moveStartBack,
  pickStopwatchMinutes,
  savedFeedLine,
  STOPWATCH_TIME,
} from './support/stopwatch';
import { timelineEntry } from './support/timeline';
import { pickDateTime } from './support/wheels';

test.beforeEach(async ({ page }) => {
  await resetEntriesAndNames();
  await signIn(page, PARENT_A);
});

test('a stopwatch starts, pauses and resumes', async ({ page }) => {
  const sheet = await openAddSheet(page, 'Breast');
  const babyA = childCard(sheet, 'Baby A');
  const babyB = childCard(sheet, 'Baby B');

  await babyA.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(babyA.getByRole('button', { name: 'Pause' })).toBeVisible();
  // Each baby's stopwatch is independent.
  await expect(babyB.getByRole('button', { name: 'Start', exact: true })).toBeVisible();
  await moveStartBack(babyA, 12);

  await babyB.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(babyB.getByRole('button', { name: 'Pause' })).toBeVisible();
  await moveStartBack(babyB, 8);

  // Baby A pauses (e.g. a burp): their stopwatch stops while Baby B's keeps going.
  await babyA.getByRole('button', { name: 'Pause' }).click();
  await expect(babyA.getByRole('button', { name: 'Resume' })).toBeVisible();
  await expect(babyB.getByRole('button', { name: 'Pause' })).toBeVisible();
  const babyAPausedAt = await babyA.getByText(STOPWATCH_TIME).textContent();
  const babyBBeforeWaiting = await babyB.getByText(STOPWATCH_TIME).textContent();
  await page.waitForTimeout(2000);
  await expect(babyA.getByText(STOPWATCH_TIME)).toHaveText(babyAPausedAt!);
  await expect(babyB.getByText(STOPWATCH_TIME)).not.toHaveText(babyBBeforeWaiting!);
  await babyA.getByRole('button', { name: 'Resume' }).click();
  await expect(babyA.getByRole('button', { name: 'Pause' })).toBeVisible();

  // Then Baby B pauses and resumes.
  await babyB.getByRole('button', { name: 'Pause' }).click();
  await expect(babyB.getByRole('button', { name: 'Resume' })).toBeVisible();
  await expect(babyA.getByRole('button', { name: 'Pause' })).toBeVisible();
  await babyB.getByRole('button', { name: 'Resume' }).click();
  await expect(babyB.getByRole('button', { name: 'Pause' })).toBeVisible();

  await sheet.getByRole('button', { name: 'Done & Save' }).click();

  await expect(sheet).toBeHidden();
  await expect(savedFeedLine(page, 'Baby A', 12)).toBeVisible();
  await expect(savedFeedLine(page, 'Baby B', 8)).toBeVisible();
});

test('Start both and Pause both control every stopwatch', async ({ page }) => {
  const sheet = await openAddSheet(page, 'Breast');
  const babyA = childCard(sheet, 'Baby A');
  const babyB = childCard(sheet, 'Baby B');

  await sheet.getByRole('button', { name: 'Start Both' }).click();
  await expect(babyA.getByRole('button', { name: 'Pause' })).toBeVisible();
  await expect(babyB.getByRole('button', { name: 'Pause' })).toBeVisible();
  await moveStartBack(babyA, 20);
  await moveStartBack(babyB, 15);

  await sheet.getByRole('button', { name: 'Pause Both' }).click();
  await expect(babyA.getByRole('button', { name: 'Resume' })).toBeVisible();
  await expect(babyB.getByRole('button', { name: 'Resume' })).toBeVisible();

  await sheet.getByRole('button', { name: 'Done & Save' }).click();

  await expect(sheet).toBeHidden();
  await expect(savedFeedLine(page, 'Baby A', 20)).toBeVisible();
  await expect(savedFeedLine(page, 'Baby B', 15)).toBeVisible();
});

test('Done & save logs the minutes for each baby who fed', async ({ page }) => {
  // Only Baby A feeds.
  let sheet = await openAddSheet(page, 'Breast');
  const babyA = childCard(sheet, 'Baby A');
  await babyA.getByRole('button', { name: 'Start', exact: true }).click();
  await moveStartBack(babyA, 9);
  await sheet.getByRole('button', { name: 'Done & Save' }).click();

  await expect(sheet).toBeHidden();
  await expect(savedFeedLine(page, 'Baby A', 9)).toBeVisible();
  // Baby B never started, so there's no feed for them.
  await expect(page.getByText(/^Baby B:/)).toHaveCount(0);

  // Then only Baby B feeds.
  sheet = await openAddSheet(page, 'Breast');
  const babyB = childCard(sheet, 'Baby B');
  await babyB.getByRole('button', { name: 'Start', exact: true }).click();
  await moveStartBack(babyB, 14);
  await sheet.getByRole('button', { name: 'Done & Save' }).click();

  await expect(sheet).toBeHidden();
  await expect(savedFeedLine(page, 'Baby B', 14)).toBeVisible();
  // Baby A's only feed is still the first one.
  await expect(page.getByText(/^Baby A:/)).toHaveCount(1);
});

/** Picks a start 8 hours ago on a card that hasn't started, and returns the time Started shows. */
async function setStartEightHoursAgo(card: Locator): Promise<string> {
  await pickDateTime(timeButton(card, 'Started'), new Date(Date.now() - 8 * 60 * 60_000));
  return readTimeButton(timeButton(card, 'Started'));
}

/** Checks the timeline has Baby A's 20-minute feed, at `startedAt`. */
async function expectTwentyMinuteFeedAt(page: Page, startedAt: string): Promise<void> {
  await expect(savedFeedLine(page, 'Baby A', 20)).toBeVisible();
  // Within the entry: the "Since you last checked" heading can show the same time.
  const entry = page.getByRole('group').filter({ has: savedFeedLine(page, 'Baby A', 20) });
  await expect(entry.getByText(startedAt, { exact: true })).toBeVisible();
}

test('a feed can be logged after the fact: the start, then how long', async ({ page }) => {
  const sheet = await openAddSheet(page, 'Breast');
  const babyA = childCard(sheet, 'Baby A');

  // Before Start, Started goes back further than the 120-minute limit, and picking it doesn't
  // start the stopwatch. How long fills in with the time since then, up to the limit.
  const startedAt = await setStartEightHoursAgo(babyA);
  await expect(babyA.getByText('120:00', { exact: true })).toBeVisible();
  await expect(babyA.getByRole('button', { name: 'Start', exact: true })).toBeVisible();
  // How long doesn't move the start.
  await pickStopwatchMinutes(babyA, 20);
  await expect(babyA.getByText('20:00', { exact: true })).toBeVisible();
  await expect(timeButton(babyA, 'Started')).toHaveText(showsTime(startedAt));
  await sheet.getByRole('button', { name: 'Done & Save' }).click();

  await expect(sheet).toBeHidden();
  await expectTwentyMinuteFeedAt(page, startedAt);
});

test('a feed can be logged after the fact: how long, then the start', async ({ page }) => {
  const sheet = await openAddSheet(page, 'Breast');
  const babyA = childCard(sheet, 'Baby A');

  await pickStopwatchMinutes(babyA, 20);
  await expect(babyA.getByText('20:00', { exact: true })).toBeVisible();
  // The start doesn't change how long, even 8 hours back.
  const startedAt = await setStartEightHoursAgo(babyA);
  await expect(babyA.getByText('20:00', { exact: true })).toBeVisible();
  await sheet.getByRole('button', { name: 'Done & Save' }).click();

  await expect(sheet).toBeHidden();
  await expectTwentyMinuteFeedAt(page, startedAt);
});

test('with no start set, how long alone is saved as just finished', async ({ page }) => {
  const sheet = await openAddSheet(page, 'Breast');
  const babyA = childCard(sheet, 'Baby A');

  await pickStopwatchMinutes(babyA, 20);
  await expect(babyA.getByText('20:00', { exact: true })).toBeVisible();
  await sheet.getByRole('button', { name: 'Done & Save' }).click();

  await expect(sheet).toBeHidden();
  await expect(savedFeedLine(page, 'Baby A', 20)).toBeVisible();
});

test('a start set before Start fills in how long, and Start counts on from there', async ({
  page,
}) => {
  const sheet = await openAddSheet(page, 'Breast');
  const babyA = childCard(sheet, 'Baby A');

  await pickDateTime(timeButton(babyA, 'Started'), new Date(Date.now() - 5 * 60_000));
  const startedAt = await readTimeButton(timeButton(babyA, 'Started'));
  await expect(babyA.getByText('5:00', { exact: true })).toBeVisible();
  // The timer counts on from 5:00 and the start stays where it was.
  await babyA.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(babyA.getByRole('button', { name: 'Pause' })).toBeVisible();
  await expect(babyA.getByText(/^5:\d\d$/)).toBeVisible();
  await expect(timeButton(babyA, 'Started')).toHaveText(showsTime(startedAt));
});

test('Start carries on from how long, after a start and how long set before it', async ({
  page,
}) => {
  const sheet = await openAddSheet(page, 'Breast');
  const babyA = childCard(sheet, 'Baby A');

  const startedAt = await setStartEightHoursAgo(babyA);
  await pickStopwatchMinutes(babyA, 20);
  // The timer counts on from 20:00, with the rest of the 8 hours paused.
  await babyA.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(babyA.getByRole('button', { name: 'Pause' })).toBeVisible();
  await expect(babyA.getByText(/^20:\d\d$/)).toBeVisible();
  await expect(timeButton(babyA, 'Started')).toHaveText(showsTime(startedAt));
});

test('a second start before Start keeps how long', async ({ page }) => {
  const sheet = await openAddSheet(page, 'Breast');
  const babyA = childCard(sheet, 'Baby A');

  // The first start fills in how long; after that, a start no longer changes it.
  await pickDateTime(timeButton(babyA, 'Started'), new Date(Date.now() - 5 * 60_000));
  await expect(babyA.getByText(/^(5|6):00$/)).toBeVisible();
  const howLong = await babyA.getByText(STOPWATCH_TIME).textContent();
  const startedAt = await setStartEightHoursAgo(babyA);
  await expect(babyA.getByText(STOPWATCH_TIME)).toHaveText(howLong!);
  await sheet.getByRole('button', { name: 'Done & Save' }).click();

  await expect(sheet).toBeHidden();
  const entry = page.getByRole('group').filter({ has: savedFeedLine(page, 'Baby A', 5) });
  await expect(entry.getByText(startedAt, { exact: true })).toBeVisible();
});

test('Discard throws the running breastfeed away', async ({ page }) => {
  const sheet = await openAddSheet(page, 'Breast');
  await sheet.getByRole('button', { name: 'Start Both' }).click();
  await expect(childCard(sheet, 'Baby A').getByRole('button', { name: 'Pause' })).toBeVisible();
  await expect(childCard(sheet, 'Baby B').getByRole('button', { name: 'Pause' })).toBeVisible();

  await sheet.getByRole('button', { name: 'Discard' }).click();
  // "Are you sure?" Discard again, and the sheet closes: the feed is over.
  await confirmInAlert(page, 'Discard this feed?', 'Discard');

  await expect(sheet).toBeHidden();
  // Nothing was saved.
  await expect(page.getByText('Nothing logged yet.')).toBeVisible();
  await expect(page.getByRole('button', { name: /Breastfeeding/ })).toBeHidden();
});

test("removing the only running baby's timer keeps the sheet open", async ({ page }) => {
  // Start tapped on the wrong baby: their × takes them out of the feed.
  const sheet = await openAddSheet(page, 'Breast');
  const babyA = childCard(sheet, 'Baby A');
  await babyA.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(babyA.getByRole('button', { name: 'Pause' })).toBeVisible();

  await babyA.getByRole('button', { name: "Remove Baby A's timer" }).click();
  await confirmInAlert(page, "Remove Baby A's timer?", 'Remove');

  // The sheet stays open, with the stopwatch back at Start.
  await expect(babyA.getByRole('button', { name: 'Start', exact: true })).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Done & Save' })).toBeDisabled();

  // Nothing was saved, and no breastfeed is running.
  await sheet.getByRole('button', { name: 'Close' }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByText('Nothing logged yet.')).toBeVisible();
  await expect(page.getByRole('button', { name: /Breastfeeding/ })).toBeHidden();
});

test("a baby's × shows once a start or how long is picked, and clears just that baby", async ({
  page,
}) => {
  const sheet = await openAddSheet(page, 'Breast');
  const babyA = childCard(sheet, 'Baby A');
  const babyB = childCard(sheet, 'Baby B');
  const removeBabyA = babyA.getByRole('button', { name: "Remove Baby A's timer" });
  await expect(removeBabyA).toBeHidden();

  // How long alone shows the ×, and tapping it puts the card back to 0:00 (nothing to confirm).
  await pickStopwatchMinutes(babyA, 20);
  await expect(removeBabyA).toBeVisible();
  await pickStopwatchMinutes(babyB, 15);
  await removeBabyA.click();
  await expect(babyA.getByText('0:00', { exact: true })).toBeVisible();
  await expect(removeBabyA).toBeHidden();
  // Baby B's how long is left alone.
  await expect(babyB.getByText('15:00', { exact: true })).toBeVisible();

  // A start alone shows it too, and tapping it takes the start away.
  await setStartEightHoursAgo(babyA);
  await expect(removeBabyA).toBeVisible();
  await removeBabyA.click();
  await expect(timeButton(babyA, 'Started')).toHaveText(/Set time/);
  await expect(removeBabyA).toBeHidden();
});

test('a running breastfeed shows a banner that reopens the stopwatches', async ({ page }) => {
  let sheet = await openAddSheet(page, 'Breast');
  await sheet.getByRole('button', { name: 'Start Both' }).click();
  await moveStartBack(childCard(sheet, 'Baby A'), 7);
  await moveStartBack(childCard(sheet, 'Baby B'), 11);
  await sheet.getByRole('button', { name: 'Close' }).click();

  // It keeps running with the sheet closed.
  const banner = page.getByRole('button', { name: /Breastfeeding/ });
  await expect(banner).toBeVisible();

  await banner.click();
  sheet = getAddSheet(page);
  await expect(childCard(sheet, 'Baby A').getByRole('button', { name: 'Pause' })).toBeVisible();
  await expect(childCard(sheet, 'Baby B').getByRole('button', { name: 'Pause' })).toBeVisible();
  await sheet.getByRole('button', { name: 'Done & Save' }).click();

  await expect(sheet).toBeHidden();
  await expect(savedFeedLine(page, 'Baby A', 7)).toBeVisible();
  await expect(savedFeedLine(page, 'Baby B', 11)).toBeVisible();
});

test('a running breastfeed survives closing and reopening the app', async ({ page }) => {
  let sheet = await openAddSheet(page, 'Breast');
  await sheet.getByRole('button', { name: 'Start Both' }).click();
  await moveStartBack(childCard(sheet, 'Baby A'), 25);
  await moveStartBack(childCard(sheet, 'Baby B'), 30);

  await page.reload();

  const banner = page.getByRole('button', { name: /Breastfeeding/ });
  await expect(banner).toBeVisible();
  await banner.click();
  sheet = getAddSheet(page);
  await sheet.getByRole('button', { name: 'Done & Save' }).click();

  await expect(sheet).toBeHidden();
  await expect(savedFeedLine(page, 'Baby A', 25)).toBeVisible();
  await expect(savedFeedLine(page, 'Baby B', 30)).toBeVisible();
});

test('after a pause and resume, Started still shows when the feed first started', async ({
  page,
}) => {
  const sheet = await openAddSheet(page, 'Breast');
  const babyA = childCard(sheet, 'Baby A');
  const babyB = childCard(sheet, 'Baby B');
  await sheet.getByRole('button', { name: 'Start Both' }).click();
  // Moved back, so each first start is clearly earlier than the resume.
  const babyAFirstStart = await moveStartBack(babyA, 18);
  const babyBFirstStart = await moveStartBack(babyB, 6);

  await sheet.getByRole('button', { name: 'Pause Both' }).click();
  await babyA.getByRole('button', { name: 'Resume' }).click();
  await babyB.getByRole('button', { name: 'Resume' }).click();

  // Resuming continues the same feed; it doesn't start a new one.
  await expect(timeButton(babyA, 'Started')).toHaveText(showsTime(babyAFirstStart));
  await expect(timeButton(babyB, 'Started')).toHaveText(showsTime(babyBFirstStart));
});

test('a paused and resumed breastfeed is saved at the time it first started', async ({ page }) => {
  const sheet = await openAddSheet(page, 'Breast');
  const babyA = childCard(sheet, 'Baby A');
  const babyB = childCard(sheet, 'Baby B');
  await sheet.getByRole('button', { name: 'Start Both' }).click();
  const babyAStart = await moveStartBack(babyA, 10);
  const babyBStart = await moveStartBack(babyB, 20);

  await sheet.getByRole('button', { name: 'Pause Both' }).click();
  await babyA.getByRole('button', { name: 'Resume' }).click();
  await babyB.getByRole('button', { name: 'Resume' }).click();
  await expect(babyA.getByRole('button', { name: 'Pause' })).toBeVisible();
  await expect(babyB.getByRole('button', { name: 'Pause' })).toBeVisible();
  await sheet.getByRole('button', { name: 'Done & Save' }).click();

  // Each baby's own entry, at the time they first started, with their minutes.
  await expect(sheet).toBeHidden();
  await expect(savedFeedLine(page, 'Baby A', 10)).toHaveCount(1);
  await expect(savedFeedLine(page, 'Baby B', 20)).toHaveCount(1);
  await expect(
    timelineEntry(page, savedFeedLine(page, 'Baby A', 10)).getByText(babyAStart, { exact: true }),
  ).toBeVisible();
  await expect(
    timelineEntry(page, savedFeedLine(page, 'Baby B', 20)).getByText(babyBStart, { exact: true }),
  ).toBeVisible();
});

test("each baby's breastfeed is its own entry", async ({ page }) => {
  const sheet = await openAddSheet(page, 'Breast');
  await sheet.getByRole('button', { name: 'Start Both' }).click();
  await moveStartBack(childCard(sheet, 'Baby A'), 12);
  await moveStartBack(childCard(sheet, 'Baby B'), 8);
  await sheet.getByRole('button', { name: 'Done & Save' }).click();

  await expect(sheet).toBeHidden();
  const babyAEntry = timelineEntry(page, savedFeedLine(page, 'Baby A', 12));
  const babyBEntry = timelineEntry(page, savedFeedLine(page, 'Baby B', 8));
  await expect(babyAEntry.getByText(/^Baby B:/)).toHaveCount(0);
  await expect(babyBEntry.getByText(/^Baby A:/)).toHaveCount(0);
});

test("one baby's running timer doesn't touch the other baby's feed", async ({ page }) => {
  const sheet = await openAddSheet(page, 'Breast');
  const babyA = childCard(sheet, 'Baby A');
  const babyB = childCard(sheet, 'Baby B');

  // Baby A feeds now; Baby B's feed from 8 hours ago is logged at the same time.
  await babyA.getByRole('button', { name: 'Start', exact: true }).click();
  await moveStartBack(babyA, 10);
  const babyBStart = await setStartEightHoursAgo(babyB);
  await pickStopwatchMinutes(babyB, 15);

  // Throwing Baby A's timer away leaves Baby B's feed as it was.
  await babyA.getByRole('button', { name: "Remove Baby A's timer" }).click();
  await confirmInAlert(page, "Remove Baby A's timer?", 'Remove');
  await expect(babyA.getByRole('button', { name: 'Start', exact: true })).toBeVisible();
  await expect(babyB.getByText('15:00', { exact: true })).toBeVisible();
  await expect(timeButton(babyB, 'Started')).toHaveText(showsTime(babyBStart));

  // Started again, Baby A is saved as their own entry, at their own start.
  await babyA.getByRole('button', { name: 'Start', exact: true }).click();
  const babyARestart = await moveStartBack(babyA, 10);
  await sheet.getByRole('button', { name: 'Done & Save' }).click();
  // Baby A is still feeding while Baby B was added after the fact, so it asks: finish both.
  await confirmInAlert(page, 'Baby A still feeding', 'Finish Both');

  await expect(sheet).toBeHidden();
  await expect(
    timelineEntry(page, savedFeedLine(page, 'Baby A', 10)).getByText(babyARestart, {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    timelineEntry(page, savedFeedLine(page, 'Baby B', 15)).getByText(babyBStart, { exact: true }),
  ).toBeVisible();
});

test('with a baby still feeding, a baby added after the fact can be saved on their own', async ({
  page,
}) => {
  const sheet = await openAddSheet(page, 'Breast');
  const babyA = childCard(sheet, 'Baby A');
  const babyB = childCard(sheet, 'Baby B');

  // Baby A is feeding now; Baby B fed 15 minutes earlier and wasn't logged.
  await babyA.getByRole('button', { name: 'Start', exact: true }).click();
  await pickStopwatchMinutes(babyB, 15);
  await sheet.getByRole('button', { name: 'Done & Save' }).click();
  await confirmInAlert(page, 'Baby A still feeding', 'Save Baby B');

  // Baby B is saved, Baby A keeps going, and the sheet stays open.
  await expect(savedFeedLine(page, 'Baby B', 15)).toBeVisible();
  await expect(page.getByText(/^Baby A:/)).toHaveCount(0);
  await expect(sheet).toBeVisible();
  await expect(babyA.getByRole('button', { name: 'Pause' })).toBeVisible();
  await expect(babyB.getByText('0:00', { exact: true })).toBeVisible();
});

test('Cancel on the still feeding question saves nothing', async ({ page }) => {
  const sheet = await openAddSheet(page, 'Breast');
  const babyA = childCard(sheet, 'Baby A');
  const babyB = childCard(sheet, 'Baby B');

  await babyA.getByRole('button', { name: 'Start', exact: true }).click();
  await pickStopwatchMinutes(babyB, 15);
  await sheet.getByRole('button', { name: 'Done & Save' }).click();
  await confirmInAlert(page, 'Baby A still feeding', 'Cancel');

  await expect(sheet).toBeVisible();
  await expect(babyA.getByRole('button', { name: 'Pause' })).toBeVisible();
  await expect(babyB.getByText('15:00', { exact: true })).toBeVisible();
  await expect(page.getByText(/^Baby (A|B):/)).toHaveCount(0);
});

test("a paused baby isn't still feeding, so Done & save saves everyone without asking", async ({
  page,
}) => {
  const sheet = await openAddSheet(page, 'Breast');
  const babyA = childCard(sheet, 'Baby A');
  const babyB = childCard(sheet, 'Baby B');

  await babyA.getByRole('button', { name: 'Start', exact: true }).click();
  await moveStartBack(babyA, 10);
  await babyA.getByRole('button', { name: 'Pause' }).click();
  await expect(babyA.getByRole('button', { name: 'Resume' })).toBeVisible();
  await pickStopwatchMinutes(babyB, 15);
  await sheet.getByRole('button', { name: 'Done & Save' }).click();

  await expect(sheet).toBeHidden();
  await expect(savedFeedLine(page, 'Baby A', 10)).toBeVisible();
  await expect(savedFeedLine(page, 'Baby B', 15)).toBeVisible();
});

test('a shared Started time fills in how long on both cards, and Start Both counts on from there', async ({
  page,
}) => {
  const sheet = await openAddSheet(page, 'Breast');
  const babyA = childCard(sheet, 'Baby A');
  const babyB = childCard(sheet, 'Baby B');

  // The shared Started row is the first on the sheet, above the cards.
  await pickDateTime(timeButton(sheet, 'Started').first(), new Date(Date.now() - 5 * 60_000));
  const startedAt = await readTimeButton(timeButton(sheet, 'Started').first());
  for (const baby of [babyA, babyB]) {
    await expect(baby.getByText('5:00', { exact: true })).toBeVisible();
    await expect(timeButton(baby, 'Started')).toHaveText(showsTime(startedAt));
  }

  await sheet.getByRole('button', { name: 'Start Both' }).click();
  for (const baby of [babyA, babyB]) {
    await expect(baby.getByRole('button', { name: 'Pause' })).toBeVisible();
    await expect(baby.getByText(/^5:\d\d$/)).toBeVisible();
  }
  // Once started, only the cards' own Started times are left.
  await expect(timeButton(sheet, 'Started')).toHaveCount(2);
});

test("a baby's own Started time wins over the shared one", async ({ page }) => {
  const sheet = await openAddSheet(page, 'Breast');
  const babyA = childCard(sheet, 'Baby A');
  const babyB = childCard(sheet, 'Baby B');

  await pickDateTime(timeButton(babyB, 'Started'), new Date(Date.now() - 5 * 60_000));
  await pickDateTime(timeButton(sheet, 'Started').first(), new Date(Date.now() - 10 * 60_000));
  await expect(babyA.getByText('10:00', { exact: true })).toBeVisible();
  await expect(babyB.getByText('5:00', { exact: true })).toBeVisible();

  await sheet.getByRole('button', { name: 'Done & Save' }).click();
  await expect(sheet).toBeHidden();
  await expect(savedFeedLine(page, 'Baby A', 10)).toBeVisible();
  await expect(savedFeedLine(page, 'Baby B', 5)).toBeVisible();
});
