import { expect, Locator, Page, test } from '@playwright/test';
import { confirmInAlert } from './support/alerts';
import { childCard, closeSheet, includeBaby, openAddSheet } from './support/add-sheet';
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
  expectAsleepOnSheet,
  expectSleepEndedOnSheet,
  moveFellAsleepBack,
  openRunningSleeps,
  saveButton,
  saveNewSleeps,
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

  test('Save with the times left at Now starts a sleep, then ends it', async ({ page }) => {
    await expect(page.getByText('Sleep none')).toHaveCount(2);

    const sheet: Locator = await openAddSheet(page, 'Sleep');
    const babyA: Locator = childCard(sheet, 'Baby A');
    await expect(babyA.getByText('Awake', { exact: true })).toBeVisible();
    await expect(babyA.getByRole('button', { name: 'Fell asleep at' })).toHaveText(/Now/);
    // Woke up shows once there's a Fell asleep time.
    await expect(babyA.getByRole('button', { name: 'Woke up at' })).toHaveCount(0);
    await saveNewSleeps(sheet, ['Baby A']);

    // Each baby sleeps on their own.
    await expect(page.getByText(ASLEEP_ON_CARD)).toHaveCount(1);
    await expect(page.getByText('Sleep none')).toHaveCount(1);
    const fellAsleepLine: Locator = page.getByText('Baby A: Fell asleep', { exact: true });
    await expect(fellAsleepLine).toBeVisible();

    const editSheet: Locator = await openRunningSleeps(page);
    const editedBabyA: Locator = childCard(editSheet, 'Baby A');
    await expect(editedBabyA.getByRole('button', { name: 'Woke up at' })).toHaveText(/Now/);
    await moveFellAsleepBack(editedBabyA, 5);
    await saveButton(editedBabyA).click();
    await expectSleepEndedOnSheet(editedBabyA);
    await closeSheet(editSheet);

    await expect(page.getByText(AWAKE_ON_CARD)).toHaveCount(1);
    await expect(page.getByText(ASLEEP_ON_CARD)).toHaveCount(0);
    await expect(page.getByText('Sleep none')).toHaveCount(1);
    await expect(fellAsleepLine).toBeVisible();
    await expect(wokeUpLine(page, 'Baby A')).toBeVisible();
  });

  test('ending a sleep now waits until it is a minute old, so no sleep is 0 minutes', async ({
    page,
  }) => {
    await saveNewSleeps(await openAddSheet(page, 'Sleep'), ['Baby A']);
    const sheet: Locator = await openRunningSleeps(page);
    const babyA: Locator = childCard(sheet, 'Baby A');

    await expect(saveButton(babyA)).toBeDisabled();
    await expect(babyA.getByText('Save works once a minute has passed')).toBeVisible();

    await moveFellAsleepBack(babyA, 5);
    await expect(saveButton(babyA)).toBeEnabled();
    await expect(babyA.getByText('Save works once a minute has passed')).toHaveCount(0);
  });

  test('picking a Fell asleep time waits for Save, which starts the sleep then', async ({
    page,
  }) => {
    const sheet: Locator = await openAddSheet(page, 'Sleep');
    const babyA: Locator = childCard(sheet, 'Baby A');

    // Picking a time turns the baby on.
    await pickDateTime(
      babyA.getByRole('button', { name: 'Fell asleep at' }),
      new Date(Date.now() - 7 * 60_000),
    );
    await expect(babyA.getByRole('switch', { name: 'Include in this sleep' })).toBeChecked();
    await expect(babyA.getByText('Awake', { exact: true })).toBeVisible();
    // Woke up shows, left empty: the baby is still asleep.
    await expect(babyA.getByRole('button', { name: 'Woke up at' })).toHaveText(/Still asleep/);
    await expect(page.getByText(ASLEEP_ON_CARD)).toHaveCount(0);

    await sheet.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(sheet).toBeHidden();

    // Started 7 minutes ago (give or take the minute the wheels can't show), not just now.
    await expect(page.getByText(/^Asleep\s*[678]m\s*●$/)).toBeVisible();
  });

  test('a past sleep is saved in one go with both times, and the baby stays awake', async ({
    page,
  }) => {
    const sheet: Locator = await openAddSheet(page, 'Sleep');
    const babyA: Locator = childCard(sheet, 'Baby A');
    const nowMs: number = Date.now();
    await pickDateTime(
      babyA.getByRole('button', { name: 'Fell asleep at' }),
      new Date(nowMs - 2 * 60 * 60_000),
    );
    await pickDateTime(
      babyA.getByRole('button', { name: 'Woke up at' }),
      new Date(nowMs - 30 * 60_000),
    );
    await expect(babyA.getByText('1h 30m', { exact: true })).toBeVisible();

    await sheet.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(sheet).toBeHidden();

    await expect(page.getByText('Baby A: Fell asleep', { exact: true })).toBeVisible();
    await expect(page.getByText(/^Baby A: Woke up ?· slept 1h 30m/)).toBeVisible();
    await expect(page.getByText(/^Awake\s*(29|30|31)m$/)).toBeVisible();
    await expect(page.getByText(ASLEEP_ON_CARD)).toHaveCount(0);
  });

  test('a past sleep that wakes up before it fell asleep is not saved', async ({ page }) => {
    const sheet: Locator = await openAddSheet(page, 'Sleep');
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
    await expect(sheet.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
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
    await expect(sheet.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();

    await pickDateTime(
      babyA.getByRole('button', { name: 'Fell asleep at' }),
      new Date(Date.now() - 30 * 60_000),
    );
    await expect(babyA.getByText('Overlaps an existing sleep')).toHaveCount(0);
    await sheet.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(sheet).toBeHidden();
    await expect(page.getByText(ASLEEP_ON_CARD)).toHaveCount(1);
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
    const sheet: Locator = await openRunningSleeps(page);
    await expectAsleepOnSheet(childCard(sheet, 'Baby A'));
  });

  test('the shared Fell asleep time, with Save, starts both babies then', async ({ page }) => {
    const sheet: Locator = await openAddSheet(page, 'Sleep');
    await pickDateTime(
      sheet.getByRole('button', { name: 'Fell asleep at' }).first(),
      new Date(Date.now() - 20 * 60_000),
    );
    await saveNewSleeps(sheet, ['Baby A', 'Baby B']);

    await expect(page.getByText(/^Asleep\s*(19|20|21)m\s*●$/)).toHaveCount(2);
  });

  test('the shared Fell asleep and Woke up times, with Save, log a past sleep for both', async ({
    page,
  }) => {
    const sheet: Locator = await openAddSheet(page, 'Sleep');
    const nowMs: number = Date.now();
    await expect(sheet.getByRole('button', { name: 'Woke up at' })).toHaveCount(0);
    await pickDateTime(
      sheet.getByRole('button', { name: 'Fell asleep at' }).first(),
      new Date(nowMs - 2 * 60 * 60_000),
    );
    // The shared row's Woke up is the first on the sheet, above the cards.
    await pickDateTime(
      sheet.getByRole('button', { name: 'Woke up at' }).first(),
      new Date(nowMs - 60 * 60_000),
    );
    await saveNewSleeps(sheet, ['Baby A', 'Baby B']);

    await expect(page.getByText(AWAKE_ON_CARD)).toHaveCount(2);
    await expect(wokeUpLine(page, 'Baby A')).toBeVisible();
    await expect(wokeUpLine(page, 'Baby B')).toBeVisible();
  });

  test('with one baby asleep, the Sleep tab puts the other to sleep on their own', async ({
    page,
  }) => {
    await saveRunningSleep(1, 1);
    await page.reload();

    const sheet: Locator = await openAddSheet(page, 'Sleep');
    // Baby A isn't included, so their sleep going doesn't stop Baby B's.
    await expect(childCard(sheet, 'Baby A').getByText('Overlaps an existing sleep')).toHaveCount(0);
    await saveNewSleeps(sheet, ['Baby B']);

    await expect(page.getByText(ASLEEP_ON_CARD)).toHaveCount(2);
    await expect(page.getByText('Baby B: Fell asleep', { exact: true })).toBeVisible();
  });

  test('a sleep started by mistake is removed with its ×, after a confirm', async ({ page }) => {
    await saveNewSleeps(await openAddSheet(page, 'Sleep'), ['Baby A']);
    const sheet: Locator = await openRunningSleeps(page);

    await childCard(sheet, 'Baby A').getByRole('button', { name: "Remove Baby A's sleep" }).click();
    await confirmInAlert(page, "Remove Baby A's sleep?", 'Remove');
    await expect(childCard(sheet, 'Baby A')).toHaveCount(0);
    await closeSheet(sheet);

    await expect(page.getByText('Sleep none')).toHaveCount(2);
    await expect(page.getByText('Baby A: Fell asleep', { exact: true })).toHaveCount(0);
  });

  test('a Sleeping banner shows while a baby sleeps, and opens their sleep to edit', async ({
    page,
  }) => {
    const banner: Locator = page.getByRole('button', { name: /Sleeping/ });
    await expect(banner).toHaveCount(0);

    await saveNewSleeps(await openAddSheet(page, 'Sleep'), ['Baby A']);
    await expect(banner).toHaveAccessibleName(/Baby A/);
    await expect(banner).not.toHaveAccessibleName(/Baby B/);

    const sheet: Locator = await openRunningSleeps(page);
    await expect(childCard(sheet, 'Baby B')).toHaveCount(0);
    await moveFellAsleepBack(childCard(sheet, 'Baby A'), 5);
    await saveButton(childCard(sheet, 'Baby A')).click();
    await expectSleepEndedOnSheet(childCard(sheet, 'Baby A'));
    await closeSheet(sheet);
    await expect(banner).toHaveCount(0);
  });

  test('Save with the times left at Now puts both to sleep, then Save Both wakes both', async ({
    page,
  }) => {
    let sheet: Locator = await openAddSheet(page, 'Sleep');
    await expect(sheet.getByRole('button', { name: 'Fell asleep at' }).first()).toHaveText(/Now/);
    await saveNewSleeps(sheet, ['Baby A', 'Baby B']);
    await expect(page.getByText(ASLEEP_ON_CARD)).toHaveCount(2);

    sheet = await openRunningSleeps(page);
    await moveFellAsleepBack(childCard(sheet, 'Baby A'), 5);
    await moveFellAsleepBack(childCard(sheet, 'Baby B'), 5);
    await expect(sheet.getByRole('button', { name: 'Woke up at' }).first()).toHaveText(/Now/);
    await sheet.getByRole('button', { name: 'Save Both' }).click();
    await expect(sheet).toBeHidden();

    await expect(page.getByText(AWAKE_ON_CARD)).toHaveCount(2);
    await expect(page.getByText(ASLEEP_ON_CARD)).toHaveCount(0);
    await expect(wokeUpLine(page, 'Baby A')).toBeVisible();
    await expect(wokeUpLine(page, 'Baby B')).toBeVisible();
  });

  test('a running sleep ends at a picked Woke up time, and picking it alone ends nothing', async ({
    page,
  }) => {
    const nowMs: number = Date.now();
    let sheet: Locator = await openAddSheet(page, 'Sleep');
    await pickDateTime(
      childCard(sheet, 'Baby A').getByRole('button', { name: 'Fell asleep at' }),
      new Date(nowMs - 2 * 60 * 60_000),
    );
    await sheet.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(sheet).toBeHidden();

    sheet = await openRunningSleeps(page);
    const babyA: Locator = childCard(sheet, 'Baby A');
    await pickDateTime(
      babyA.getByRole('button', { name: 'Woke up at' }),
      new Date(nowMs - 60 * 60_000),
    );
    // The picked time waits for Save.
    await expect(page.getByText(ASLEEP_ON_CARD)).toHaveCount(1);
    await saveButton(babyA).click();
    await expectSleepEndedOnSheet(babyA);
    await closeSheet(sheet);
    await expect(page.getByText('Baby A: Fell asleep', { exact: true })).toBeVisible();
    await expect(wokeUpLine(page, 'Baby A')).toBeVisible();
    await expect(page.getByText(AWAKE_ON_CARD)).toHaveCount(1);

    sheet = await openAddSheet(page, 'Sleep');
    await pickDateTime(
      childCard(sheet, 'Baby B').getByRole('button', { name: 'Fell asleep at' }),
      new Date(nowMs - 60 * 60_000),
    );
    await sheet.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(sheet).toBeHidden();

    sheet = await openRunningSleeps(page);
    const babyB: Locator = childCard(sheet, 'Baby B');
    await pickDateTime(
      babyB.getByRole('button', { name: 'Woke up at' }),
      new Date(nowMs - 2 * 60 * 60_000),
    );
    await expect(babyB.getByText('Woke up must be after Fell asleep')).toBeVisible();
    await expect(saveButton(babyB)).toBeDisabled();
  });

  test('a bottle logged at the minute a baby woke up shows above their Woke up line', async ({
    page,
  }) => {
    let sheet: Locator = await openAddSheet(page, 'Sleep');
    await pickDateTime(
      childCard(sheet, 'Baby A').getByRole('button', { name: 'Fell asleep at' }),
      new Date(Date.now() - 30 * 60_000),
    );
    await sheet.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(sheet).toBeHidden();
    sheet = await openRunningSleeps(page);
    await saveButton(childCard(sheet, 'Baby A')).click();
    await expectSleepEndedOnSheet(childCard(sheet, 'Baby A'));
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
    await saveNewSleeps(await openAddSheet(page, 'Sleep'), ['Baby A']);
    const sheet: Locator = await openRunningSleeps(page);
    await moveFellAsleepBack(childCard(sheet, 'Baby A'), 5);
    await saveButton(childCard(sheet, 'Baby A')).click();
    await expectSleepEndedOnSheet(childCard(sheet, 'Baby A'));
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

  await saveNewSleeps(await openAddSheet(page, 'Sleep'), ['Baby A']);

  await expect(otherPhone.getByText(ASLEEP_ON_CARD)).toHaveCount(1);
  await expect(otherPhone.getByText('Sleep none')).toHaveCount(1);
  await expect(otherPhone.getByText('Baby A: Fell asleep', { exact: true })).toBeVisible();
});
