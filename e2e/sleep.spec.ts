import { expect, Locator, Page, test } from '@playwright/test';
import { confirmInAlert } from './support/alerts';
import { childCard, closeSheet, includeBaby, openAddSheet, selectTab } from './support/add-sheet';
import {
  resetColorsAndSettings,
  resetEntriesAndNames,
  saveRunningSleep,
  saveSleeps,
} from './support/local-database';
import { PARENT_A, PARENT_B, signIn, signInOnAnotherPhone } from './support/parents';
import { getProfile, openProfile } from './support/profile';
import { answerDeleteEntryAlert, swipeEntryLeft, timelineEntry } from './support/timeline';
import {
  endSleepButton,
  expectAsleepOnSheet,
  expectAwakeOnSheet,
  moveFellAsleepBack,
  startSleepButton,
} from './support/sleep';
import { pickDateTime } from './support/wheels';

test.beforeEach(async () => {
  await resetEntriesAndNames();
  await resetColorsAndSettings();
});

/** A baby card's sleep line while the baby sleeps, e.g. "Asleep 12m ●". */
const ASLEEP_ON_CARD: RegExp = /^Asleep\b.*●$/;
/** A baby card's sleep line once the baby woke up, e.g. "Awake 5m" (the sheet's bare "Awake" isn't it). */
const AWAKE_ON_CARD: RegExp = /^Awake\s+\S/;

/** "Baby A: Woke up · slept 1h 24m": the wake-up row, with how long they slept. */
function wokeUpLine(page: Page, childName: string): Locator {
  return page.getByText(new RegExp(`^${childName}: Woke up ?· slept `));
}

test.describe('on one phone', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, PARENT_A);
  });

  test('Start Sleep with Fell asleep left at Now starts a sleep, and End Sleep ends it', async ({
    page,
  }) => {
    await expect(page.getByText('Sleep none')).toHaveCount(2);

    const sheet: Locator = await openAddSheet(page, 'Sleep');
    const babyA: Locator = childCard(sheet, 'Baby A');
    const babyB: Locator = childCard(sheet, 'Baby B');
    await expectAwakeOnSheet(babyA);
    await expect(babyA.getByRole('button', { name: 'Fell asleep at' })).toHaveText(/Now/);
    // Woke up shows once they're asleep.
    await expect(babyA.getByRole('button', { name: 'Woke up at' })).toHaveCount(0);

    await startSleepButton(babyA).click();
    await expectAsleepOnSheet(babyA);
    await expect(babyA.getByRole('button', { name: 'Woke up at' })).toHaveText(/Now/);
    await moveFellAsleepBack(babyA, 5);
    // Each baby sleeps on their own.
    await expectAwakeOnSheet(babyB);
    await closeSheet(sheet);

    await expect(page.getByText(ASLEEP_ON_CARD)).toHaveCount(1);
    await expect(page.getByText('Sleep none')).toHaveCount(1);
    const fellAsleepLine: Locator = page.getByText('Baby A: Fell asleep', { exact: true });
    await expect(fellAsleepLine).toBeVisible();

    const sheetAgain: Locator = await openAddSheet(page, 'Sleep');
    await endSleepButton(childCard(sheetAgain, 'Baby A')).click();
    await expectAwakeOnSheet(childCard(sheetAgain, 'Baby A'));
    await closeSheet(sheetAgain);

    await expect(page.getByText(AWAKE_ON_CARD)).toHaveCount(1);
    await expect(page.getByText(ASLEEP_ON_CARD)).toHaveCount(0);
    await expect(page.getByText('Sleep none')).toHaveCount(1);
    await expect(fellAsleepLine).toBeVisible();
    await expect(wokeUpLine(page, 'Baby A')).toBeVisible();
  });

  test('End Sleep waits until the sleep is a minute old, so no sleep is 0 minutes', async ({
    page,
  }) => {
    const sheet: Locator = await openAddSheet(page, 'Sleep');
    const babyA: Locator = childCard(sheet, 'Baby A');
    await startSleepButton(babyA).click();
    await expectAsleepOnSheet(babyA);

    await expect(endSleepButton(babyA)).toBeDisabled();
    await expect(babyA.getByText('End Sleep works once a minute has passed')).toBeVisible();

    await moveFellAsleepBack(babyA, 5);
    await expect(endSleepButton(babyA)).toBeEnabled();
    await expect(babyA.getByText('End Sleep works once a minute has passed')).toHaveCount(0);
  });

  test('Start Sleep starts the sleep at a picked Fell asleep time', async ({ page }) => {
    const sheet: Locator = await openAddSheet(page, 'Sleep');
    const babyA: Locator = childCard(sheet, 'Baby A');

    await pickDateTime(
      babyA.getByRole('button', { name: 'Fell asleep at' }),
      new Date(Date.now() - 7 * 60_000),
    );
    // Picking a time only fills it in: the baby is still awake.
    await expectAwakeOnSheet(babyA);
    await expect(page.getByText(ASLEEP_ON_CARD)).toHaveCount(0);

    await startSleepButton(babyA).click();
    await expectAsleepOnSheet(babyA);
    await closeSheet(sheet);

    // Started 7 minutes ago (give or take the minute the wheels can't show), not just now.
    await expect(page.getByText(/^Asleep\s*[678]m\s*●$/)).toBeVisible();
  });

  test('Past sleep saves a sleep that already happened, with both times', async ({ page }) => {
    const sheet: Locator = await openAddSheet(page, 'Sleep');
    await selectTab(sheet, 'Past sleep');
    const babyA: Locator = childCard(sheet, 'Baby A');
    const nowMs: number = Date.now();
    // Picking a time turns the baby on.
    await pickDateTime(
      babyA.getByRole('button', { name: 'Fell asleep at' }),
      new Date(nowMs - 2 * 60 * 60_000),
    );
    await pickDateTime(
      babyA.getByRole('button', { name: 'Woke up at' }),
      new Date(nowMs - 30 * 60_000),
    );
    await expect(babyA.getByText('1h 30m', { exact: true })).toBeVisible();

    await sheet.getByRole('button', { name: 'Save Selected' }).click();
    await expect(sheet).toBeHidden();

    await expect(page.getByText('Baby A: Fell asleep', { exact: true })).toBeVisible();
    await expect(page.getByText(/^Baby A: Woke up ?· slept 1h 30m/)).toBeVisible();
    await expect(page.getByText(/^Awake\s*(29|30|31)m$/)).toBeVisible();
    await expect(page.getByText(ASLEEP_ON_CARD)).toHaveCount(0);
  });

  test('a past sleep that wakes up before it fell asleep is not saved', async ({ page }) => {
    const sheet: Locator = await openAddSheet(page, 'Sleep');
    await selectTab(sheet, 'Past sleep');
    const babyA: Locator = childCard(sheet, 'Baby A');
    const nowMs: number = Date.now();
    await pickDateTime(
      babyA.getByRole('button', { name: 'Fell asleep at' }),
      new Date(nowMs - 60 * 60_000),
    );
    await pickDateTime(
      babyA.getByRole('button', { name: 'Woke up at' }),
      new Date(nowMs - 2 * 60 * 60_000),
    );

    await expect(babyA.getByText('Woke up must be after Fell asleep')).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'Save Selected' })).toBeDisabled();
  });

  test("a baby can't start sleeping before their last sleep ended", async ({ page }) => {
    // Baby A slept from 3 hours ago until an hour ago.
    await saveSleeps([1], 3, 1);
    await page.reload();
    const sheet: Locator = await openAddSheet(page, 'Sleep');
    const babyA: Locator = childCard(sheet, 'Baby A');

    await pickDateTime(
      babyA.getByRole('button', { name: 'Fell asleep at' }),
      new Date(Date.now() - 2 * 60 * 60_000),
    );
    await expect(babyA.getByText('Overlaps an existing sleep')).toBeVisible();
    await expect(startSleepButton(babyA)).toBeDisabled();

    await pickDateTime(
      babyA.getByRole('button', { name: 'Fell asleep at' }),
      new Date(Date.now() - 30 * 60_000),
    );
    await expect(babyA.getByText('Overlaps an existing sleep')).toHaveCount(0);
    await startSleepButton(babyA).click();
    await expectAsleepOnSheet(babyA);
  });

  test('a running sleep shows even when a later-starting finished sleep is saved', async ({
    page,
  }) => {
    // Baby A fell asleep 5 hours ago and is still asleep; a sleep from 3 to 2 hours ago is logged too.
    await saveRunningSleep(1, 5);
    await saveSleeps([1], 3, 2);
    await page.reload();

    await expect(page.getByText(ASLEEP_ON_CARD)).toHaveCount(1);
    await expect(page.getByRole('button', { name: /Sleeping/ })).toHaveAccessibleName(/Baby A/);
    const sheet: Locator = await openAddSheet(page, 'Sleep');
    await expectAsleepOnSheet(childCard(sheet, 'Baby A'));
  });

  test('the shared Fell asleep time starts both babies then', async ({ page }) => {
    const sheet: Locator = await openAddSheet(page, 'Sleep');
    await pickDateTime(
      sheet.getByRole('button', { name: 'Fell asleep at' }).first(),
      new Date(Date.now() - 20 * 60_000),
    );
    await sheet.getByRole('button', { name: 'Start Baby A and Baby B' }).click();
    await expectAsleepOnSheet(childCard(sheet, 'Baby A'));
    await expectAsleepOnSheet(childCard(sheet, 'Baby B'));
    await closeSheet(sheet);

    await expect(page.getByText(/^Asleep\s*(19|20|21)m\s*●$/)).toHaveCount(2);
  });

  test('the shared Fell asleep and Woke up times on Past sleep log a past sleep for both', async ({
    page,
  }) => {
    const sheet: Locator = await openAddSheet(page, 'Sleep');
    await selectTab(sheet, 'Past sleep');
    const nowMs: number = Date.now();
    await pickDateTime(
      sheet.getByRole('button', { name: 'Fell asleep at' }).first(),
      new Date(nowMs - 2 * 60 * 60_000),
    );
    await pickDateTime(
      sheet.getByRole('button', { name: 'Woke up at' }).first(),
      new Date(nowMs - 60 * 60_000),
    );
    await includeBaby(childCard(sheet, 'Baby A'), 'Include in this sleep');
    await includeBaby(childCard(sheet, 'Baby B'), 'Include in this sleep');
    await sheet.getByRole('button', { name: 'Save Selected' }).click();
    await expect(sheet).toBeHidden();

    await expect(page.getByText(AWAKE_ON_CARD)).toHaveCount(2);
    await expect(wokeUpLine(page, 'Baby A')).toBeVisible();
    await expect(wokeUpLine(page, 'Baby B')).toBeVisible();
  });

  test('with one baby asleep and one awake, each card does its own baby', async ({ page }) => {
    const sheet: Locator = await openAddSheet(page, 'Sleep');
    const babyA: Locator = childCard(sheet, 'Baby A');
    const babyB: Locator = childCard(sheet, 'Baby B');
    await startSleepButton(babyA).click();
    await expectAsleepOnSheet(babyA);
    await moveFellAsleepBack(babyA, 5);
    // One of each: no shared rows.
    await expect(sheet.getByRole('button', { name: /^(Start|End) Baby/ })).toHaveCount(0);

    await endSleepButton(babyA).click();
    await expectAwakeOnSheet(babyA);
    await startSleepButton(babyB).click();
    await expectAsleepOnSheet(babyB);
    await closeSheet(sheet);

    await expect(wokeUpLine(page, 'Baby A')).toBeVisible();
    await expect(page.getByText('Baby B: Fell asleep', { exact: true })).toBeVisible();
  });

  test('a sleep started by mistake is removed with its ×, after a confirm', async ({ page }) => {
    const sheet: Locator = await openAddSheet(page, 'Sleep');
    const babyA: Locator = childCard(sheet, 'Baby A');
    await startSleepButton(babyA).click();
    await expectAsleepOnSheet(babyA);

    await babyA.getByRole('button', { name: "Remove Baby A's sleep" }).click();
    await confirmInAlert(page, "Remove Baby A's sleep?", 'Remove');
    await expectAwakeOnSheet(babyA);
    await closeSheet(sheet);

    await expect(page.getByText('Sleep none')).toHaveCount(2);
    await expect(page.getByText('Baby A: Fell asleep', { exact: true })).toHaveCount(0);
  });

  test('a Sleeping banner shows while a baby sleeps, and opens the Sleep tab', async ({ page }) => {
    const banner: Locator = page.getByRole('button', { name: /Sleeping/ });
    await expect(banner).toHaveCount(0);

    const sheet: Locator = await openAddSheet(page, 'Sleep');
    await startSleepButton(childCard(sheet, 'Baby A')).click();
    await expectAsleepOnSheet(childCard(sheet, 'Baby A'));
    await moveFellAsleepBack(childCard(sheet, 'Baby A'), 5);
    await closeSheet(sheet);
    await expect(banner).toHaveAccessibleName(/Baby A/);
    await expect(banner).not.toHaveAccessibleName(/Baby B/);

    await banner.click();
    await expect(sheet.getByRole('tab', { name: 'Sleep', selected: true })).toBeVisible();
    await endSleepButton(childCard(sheet, 'Baby A')).click();
    await expectAwakeOnSheet(childCard(sheet, 'Baby A'));
    await closeSheet(sheet);
    await expect(banner).toHaveCount(0);
  });

  test('Start Baby A and Baby B, then End Baby A and Baby B, at Now', async ({ page }) => {
    const sheet: Locator = await openAddSheet(page, 'Sleep');
    const babyA: Locator = childCard(sheet, 'Baby A');
    const babyB: Locator = childCard(sheet, 'Baby B');

    await expect(sheet.getByRole('button', { name: 'Fell asleep at' }).first()).toHaveText(/Now/);
    await sheet.getByRole('button', { name: 'Start Baby A and Baby B' }).click();
    await expectAsleepOnSheet(babyA);
    await expectAsleepOnSheet(babyB);
    await expect(page.getByText(ASLEEP_ON_CARD)).toHaveCount(2);
    await moveFellAsleepBack(babyA, 5);
    await moveFellAsleepBack(babyB, 5);

    await expect(sheet.getByRole('button', { name: 'Woke up at' }).first()).toHaveText(/Now/);
    await sheet.getByRole('button', { name: 'End Baby A and Baby B' }).click();
    await expectAwakeOnSheet(babyA);
    await expectAwakeOnSheet(babyB);
    await closeSheet(sheet);

    await expect(page.getByText(AWAKE_ON_CARD)).toHaveCount(2);
    await expect(page.getByText(ASLEEP_ON_CARD)).toHaveCount(0);
    await expect(wokeUpLine(page, 'Baby A')).toBeVisible();
    await expect(wokeUpLine(page, 'Baby B')).toBeVisible();
  });

  test('End Sleep ends a sleep at a picked Woke up time, and picking it alone ends nothing', async ({
    page,
  }) => {
    const sheet: Locator = await openAddSheet(page, 'Sleep');
    const babyA: Locator = childCard(sheet, 'Baby A');
    const nowMs: number = Date.now();
    await pickDateTime(
      babyA.getByRole('button', { name: 'Fell asleep at' }),
      new Date(nowMs - 2 * 60 * 60_000),
    );
    await startSleepButton(babyA).click();
    await expectAsleepOnSheet(babyA);
    await pickDateTime(
      babyA.getByRole('button', { name: 'Woke up at' }),
      new Date(nowMs - 60 * 60_000),
    );
    // The picked time waits for End Sleep.
    await expect(page.getByText(ASLEEP_ON_CARD)).toHaveCount(1);

    await endSleepButton(babyA).click();
    await expectAwakeOnSheet(babyA);
    await closeSheet(sheet);
    await expect(page.getByText('Baby A: Fell asleep', { exact: true })).toBeVisible();
    await expect(wokeUpLine(page, 'Baby A')).toBeVisible();
    await expect(page.getByText(AWAKE_ON_CARD)).toHaveCount(1);

    const sheetAgain: Locator = await openAddSheet(page, 'Sleep');
    const babyB: Locator = childCard(sheetAgain, 'Baby B');
    await pickDateTime(
      babyB.getByRole('button', { name: 'Fell asleep at' }),
      new Date(nowMs - 60 * 60_000),
    );
    await startSleepButton(babyB).click();
    await expectAsleepOnSheet(babyB);
    await pickDateTime(
      babyB.getByRole('button', { name: 'Woke up at' }),
      new Date(nowMs - 2 * 60 * 60_000),
    );

    await expect(babyB.getByText('Woke up must be after Fell asleep')).toBeVisible();
    await expect(endSleepButton(babyB)).toBeDisabled();
  });

  test('a bottle logged at the minute a baby woke up shows above their Woke up line', async ({
    page,
  }) => {
    let sheet: Locator = await openAddSheet(page, 'Sleep');
    const babyA: Locator = childCard(sheet, 'Baby A');
    await pickDateTime(
      babyA.getByRole('button', { name: 'Fell asleep at' }),
      new Date(Date.now() - 30 * 60_000),
    );
    await startSleepButton(babyA).click();
    await expectAsleepOnSheet(babyA);
    await endSleepButton(babyA).click();
    await expectAwakeOnSheet(babyA);
    await closeSheet(sheet);

    // The Time wheel is to the minute, so the bottle is saved a few seconds before the wake-up.
    sheet = await openAddSheet(page, 'Bottle');
    await includeBaby(childCard(sheet, 'Baby A'), 'Include in this feed');
    await sheet.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(sheet).toBeHidden();

    const lines: string[] = await page.getByRole('listitem').allTextContents();
    const bottleIndex: number = lines.findIndex((line: string) => /Baby A: \d.* oz/.test(line));
    const wokeUpIndex: number = lines.findIndex((line: string) => /Baby A: Woke up/.test(line));
    expect(bottleIndex).toBeGreaterThanOrEqual(0);
    expect(wokeUpIndex).toBeGreaterThan(bottleIndex);
  });

  test('deleting either line of a sleep removes both', async ({ page }) => {
    const sheet: Locator = await openAddSheet(page, 'Sleep');
    await startSleepButton(childCard(sheet, 'Baby A')).click();
    await expectAsleepOnSheet(childCard(sheet, 'Baby A'));
    await moveFellAsleepBack(childCard(sheet, 'Baby A'), 5);
    await endSleepButton(childCard(sheet, 'Baby A')).click();
    await expectAwakeOnSheet(childCard(sheet, 'Baby A'));
    await closeSheet(sheet);
    const fellAsleepLine: Locator = page.getByText('Baby A: Fell asleep', { exact: true });
    await expect(fellAsleepLine).toBeVisible();
    await expect(wokeUpLine(page, 'Baby A')).toBeVisible();

    await swipeEntryLeft(page, timelineEntry(page, wokeUpLine(page, 'Baby A')));
    await page.getByRole('button', { name: 'Delete' }).click();
    await answerDeleteEntryAlert(
      page,
      "Baby A's sleep",
      'Delete',
      'Both its Fell asleep and Woke up lines are removed for everyone in your household.',
    );

    await expect(wokeUpLine(page, 'Baby A')).toBeHidden();
    await expect(fellAsleepLine).toBeHidden();
    await expect(page.getByText('Sleep none')).toHaveCount(2);
  });

  test('turning off Sleep takes it off the cards, and it stays off', async ({ page }) => {
    await expect(page.getByText('Sleep none')).toHaveCount(2);

    const profile: Locator = await openProfile(page);
    const sleepSwitch: Locator = profile.getByRole('switch', { name: 'Sleep', exact: true });
    await expect(sleepSwitch).toBeChecked();
    await sleepSwitch.click();
    await expect(sleepSwitch).not.toBeChecked();
    await profile.getByRole('button', { name: 'Close' }).click();
    await expect(getProfile(page)).toBeHidden();

    await expect(page.getByText('Sleep none')).toHaveCount(0);
    await expect(page.getByText('Feed none')).toHaveCount(2);

    await page.reload();
    await expect(page.getByText('Feed none')).toHaveCount(2);
    await expect(page.getByText('Sleep none')).toHaveCount(0);

    const profileAfterReload: Locator = await openProfile(page);
    const sleepSwitchAfterReload: Locator = profileAfterReload.getByRole('switch', {
      name: 'Sleep',
      exact: true,
    });
    await expect(sleepSwitchAfterReload).not.toBeChecked();
    await sleepSwitchAfterReload.click();
    await expect(sleepSwitchAfterReload).toBeChecked();
    await profileAfterReload.getByRole('button', { name: 'Close' }).click();
    await expect(getProfile(page)).toBeHidden();
    await expect(page.getByText('Sleep none')).toHaveCount(2);
  });

  test('a gap both babies slept through says so', async ({ page }) => {
    await saveSleeps([1, 2], 3, 1);
    await page.reload();

    await expect(page.getByText('Baby A: Fell asleep', { exact: true })).toBeVisible();
    await expect(page.getByText('Baby B: Fell asleep', { exact: true })).toBeVisible();
    await expect(page.getByText('~2 hours · both asleep', { exact: true })).toBeVisible();
  });
});

test('a sleep saved on one phone shows on the other', async ({ page, browser }) => {
  await signIn(page, PARENT_A);
  const otherPhone: Page = await signInOnAnotherPhone(browser, PARENT_B);
  await expect(otherPhone.getByText('Sleep none')).toHaveCount(2);

  const sheet: Locator = await openAddSheet(page, 'Sleep');
  await startSleepButton(childCard(sheet, 'Baby A')).click();

  await expect(otherPhone.getByText(ASLEEP_ON_CARD)).toHaveCount(1);
  await expect(otherPhone.getByText('Sleep none')).toHaveCount(1);
  await expect(otherPhone.getByText('Baby A: Fell asleep', { exact: true })).toBeVisible();
});
