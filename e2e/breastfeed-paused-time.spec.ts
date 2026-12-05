import { expect, Locator, Page, test } from '@playwright/test';
import { childCard, getAddSheet, readTimeButton, showsTime, timeButton } from './support/add-sheet';
import { resetEntriesAndNames, saveRunningBreastfeed } from './support/local-database';
import { PARENT_A, signIn } from './support/parents';
import { savedFeedLine } from './support/stopwatch';
import { pickDateTime, tapPickerDone, turnWheelTo } from './support/wheels';

// Baby A started 20 minutes ago and was paused 5 minutes ago (still paused): their stopwatch reads
// 15:00. The time since the start (20 minutes) is the most they can have: the minutes wheel stops there.

/** When Baby A started, as saved by beforeEach. */
let startedAtMs: number;

test.beforeEach(async ({ page }) => {
  await resetEntriesAndNames();
  startedAtMs = await saveRunningBreastfeed(1, 20, 5);
  // The phone's clock stays at 20 minutes and a few seconds after the start, so the wheel limits
  // don't move when a test runs into the next minute.
  await signIn(page, PARENT_A);
  await page.clock.setFixedTime(new Date(startedAtMs + 20 * 60_000 + 5_000));
});

/** Opens the running breastfeed from the banner, and returns Baby A's card. */
async function openBabyACard(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: /Breastfeeding/ }).click();
  return childCard(getAddSheet(page), 'Baby A');
}

/** Picks `minutes` on the "How long" wheel, and checks the stopwatch then reads exactly that. */
async function pickMinutes(card: Locator, minutes: number): Promise<void> {
  await card.getByRole('button', { name: 'Time in minutes' }).click();
  await turnWheelTo(card.page(), 'How long', `${minutes} min`);
  await tapPickerDone(card.page());
  await expect(card.getByText(`${minutes}:00`, { exact: true })).toBeVisible();
}

/** Opens the "How long" wheel, checks its last row is `minutes`, and closes it without picking. */
async function expectMinutesWheelStopsAt(card: Locator, minutes: number): Promise<void> {
  const page: Page = card.page();
  await card.getByRole('button', { name: 'Time in minutes' }).click();
  await expect(page.getByRole('button', { name: new RegExp(`^${minutes} min$`) })).toHaveCount(1);
  await expect(page.getByRole('button', { name: new RegExp(`^${minutes + 1} min$`) })).toHaveCount(
    0,
  );
  await page.getByRole('button', { name: 'Cancel' }).click();
}

test('the baby fed while paused: adding those minutes keeps the start', async ({ page }) => {
  const card: Locator = await openBabyACard(page);
  await expect(card.getByText('15:00', { exact: true })).toBeVisible();
  const startedAt: string = await readTimeButton(timeButton(card, 'Started'));

  // The baby latched during the pause after all: add those 5 minutes. The start stays put.
  await pickMinutes(card, 20);
  await expect(timeButton(card, 'Started')).toHaveText(showsTime(startedAt));
  // Still paused, ready to resume.
  await expect(card.getByRole('button', { name: 'Resume' })).toBeVisible();

  // Fewer minutes: the start still doesn't move.
  await pickMinutes(card, 17);
  await expect(timeButton(card, 'Started')).toHaveText(showsTime(startedAt));
});

test('the minutes wheel stops at the time since the start', async ({ page }) => {
  const card: Locator = await openBabyACard(page);
  await expectMinutesWheelStopsAt(card, 20);
});

test('moving the start keeps the paused time: the minutes follow the start', async ({ page }) => {
  const card: Locator = await openBabyACard(page);

  // A later start: 3 minutes less, and the 5 paused minutes stay paused.
  await pickDateTime(timeButton(card, 'Started'), new Date(startedAtMs + 3 * 60_000));
  await expect(card.getByText('12:00', { exact: true })).toBeVisible();
  await expectMinutesWheelStopsAt(card, 17);

  // An earlier start: 5 minutes more than at first, and still 5 paused minutes.
  await pickDateTime(timeButton(card, 'Started'), new Date(startedAtMs - 5 * 60_000));
  await expect(card.getByText('20:00', { exact: true })).toBeVisible();
  await expectMinutesWheelStopsAt(card, 25);

  // Saved with the minutes the stopwatch shows, not the time since the start.
  await getAddSheet(page).getByRole('button', { name: 'Done & save' }).click();
  await expect(savedFeedLine(page, 'Baby A', 20)).toHaveCount(1);
});
