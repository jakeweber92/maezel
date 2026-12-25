import { expect, Locator, Page, test } from '@playwright/test';
import { confirmInAlert } from './support/alerts';
import { childCard, includeBaby, openAddSheet } from './support/add-sheet';
import {
  resetColorsAndSettings,
  resetEntriesAndNames,
  saveRunningSleep,
  saveSleeps,
} from './support/local-database';
import { PARENT_A, PARENT_B, signIn, signInOnAnotherPhone } from './support/parents';
import { getProfile, openProfile } from './support/profile';
import { answerDeleteEntryAlert, swipeEntryLeft, timelineEntry } from './support/timeline';
import { moveFellAsleepBack } from './support/sleep';
import { pickDateTime } from './support/wheels';

test.beforeEach(async () => {
  await resetEntriesAndNames();
  await resetColorsAndSettings();
});

/** A baby card's sleep line while the baby sleeps, e.g. "Asleep 12m ●". */
const ASLEEP_ON_CARD: RegExp = /^Asleep\b.*●$/;
/** A baby card's sleep line once the baby woke up, e.g. "Awake 5m" (the sheet's bare "Awake" isn't it). */
const AWAKE_ON_CARD: RegExp = /^Awake\s+\S/;

/** Closes the open sheet with its × and waits for it to close. */
async function closeSheet(sheet: Locator): Promise<void> {
  await sheet.getByRole('button', { name: 'Close' }).click();
  await expect(sheet).toBeHidden();
}

/** "Baby A: Woke up · slept 1h 24m": the wake-up row, with how long they slept. */
function wokeUpLine(page: Page, childName: string): Locator {
  return page.getByText(new RegExp(`^${childName}: Woke up ?· slept `));
}

test.describe('on one phone', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page, PARENT_A);
  });

  test('Asleep Now, then Woke Up Now, shows on the card and the timeline', async ({ page }) => {
    await expect(page.getByText('Sleep none')).toHaveCount(2);

    const sheet: Locator = await openAddSheet(page, 'Sleep');
    const babyA: Locator = childCard(sheet, 'Baby A');
    const babyB: Locator = childCard(sheet, 'Baby B');
    await expect(babyA.getByText('Awake', { exact: true })).toBeVisible();
    await expect(babyA.getByRole('button', { name: 'Fell asleep at' })).toHaveText(/Set time/);
    // Woke up shows once there's a Fell asleep time.
    await expect(babyA.getByRole('button', { name: 'Woke up at' })).toHaveCount(0);

    await babyA.getByRole('button', { name: 'Asleep Now' }).click();
    await expect(babyA.getByRole('button', { name: 'Woke Up Now' })).toBeVisible();
    await expect(babyA.getByRole('button', { name: 'Woke up at' })).toHaveText(/Set time/);
    await moveFellAsleepBack(babyA, 5);
    // Each baby sleeps on their own.
    await expect(babyB.getByRole('button', { name: 'Asleep Now' })).toBeVisible();
    await closeSheet(sheet);

    await expect(page.getByText(ASLEEP_ON_CARD)).toHaveCount(1);
    await expect(page.getByText('Sleep none')).toHaveCount(1);
    const fellAsleepLine: Locator = page.getByText('Baby A: Fell asleep', { exact: true });
    await expect(fellAsleepLine).toBeVisible();

    const sheetAgain: Locator = await openAddSheet(page, 'Sleep');
    await childCard(sheetAgain, 'Baby A').getByRole('button', { name: 'Woke Up Now' }).click();
    await expect(
      childCard(sheetAgain, 'Baby A').getByRole('button', { name: 'Asleep Now' }),
    ).toBeVisible();
    await closeSheet(sheetAgain);

    await expect(page.getByText(AWAKE_ON_CARD)).toHaveCount(1);
    await expect(page.getByText(ASLEEP_ON_CARD)).toHaveCount(0);
    await expect(page.getByText('Sleep none')).toHaveCount(1);
    await expect(fellAsleepLine).toBeVisible();
    await expect(wokeUpLine(page, 'Baby A')).toBeVisible();
    await expect(timelineEntry(page, fellAsleepLine).getByText(/^Asleep \d+m$/)).toHaveCount(0);
  });

  test('Woke Up Now waits until the sleep is a minute old, so no sleep is 0 minutes', async ({
    page,
  }) => {
    const sheet: Locator = await openAddSheet(page, 'Sleep');
    const babyA: Locator = childCard(sheet, 'Baby A');
    await babyA.getByRole('button', { name: 'Asleep Now' }).click();

    await expect(babyA.getByRole('button', { name: 'Woke Up Now' })).toBeDisabled();
    await expect(babyA.getByText('Woke Up Now works once a minute has passed')).toBeVisible();

    await moveFellAsleepBack(babyA, 5);
    await expect(babyA.getByRole('button', { name: 'Woke Up Now' })).toBeEnabled();
    await expect(babyA.getByText('Woke Up Now works once a minute has passed')).toHaveCount(0);
  });

  test('picking a Fell asleep time waits for Start Sleep, which starts the sleep then', async ({
    page,
  }) => {
    const sheet: Locator = await openAddSheet(page, 'Sleep');
    const babyA: Locator = childCard(sheet, 'Baby A');

    await pickDateTime(
      babyA.getByRole('button', { name: 'Fell asleep at' }),
      new Date(Date.now() - 7 * 60_000),
    );
    await expect(babyA.getByText('Awake', { exact: true })).toBeVisible();
    // Woke up shows, left empty: the baby is still asleep.
    await expect(babyA.getByRole('button', { name: 'Woke up at' })).toHaveText(/Set time/);
    await expect(page.getByText(ASLEEP_ON_CARD)).toHaveCount(0);

    await babyA.getByRole('button', { name: 'Start Sleep' }).click();
    await expect(babyA.getByRole('button', { name: 'Woke Up Now' })).toBeVisible();
    await closeSheet(sheet);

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

    await babyA.getByRole('button', { name: 'Save Sleep' }).click();
    await expect(babyA.getByRole('button', { name: 'Asleep Now' })).toBeVisible();
    await expect(babyA.getByRole('button', { name: 'Fell asleep at' })).toHaveText(/Set time/);
    await closeSheet(sheet);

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
    await expect(babyA.getByRole('button', { name: 'Save Sleep' })).toBeDisabled();
    await expect(sheet.getByRole('button', { name: 'Save All' })).toBeDisabled();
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
    await expect(
      babyA.getByText(/^Fell asleep must be after Baby A's last sleep ended/),
    ).toBeVisible();
    await expect(babyA.getByRole('button', { name: 'Start Sleep' })).toBeDisabled();

    await pickDateTime(
      babyA.getByRole('button', { name: 'Fell asleep at' }),
      new Date(Date.now() - 30 * 60_000),
    );
    await expect(babyA.getByText(/^Fell asleep must be after/)).toHaveCount(0);
    await babyA.getByRole('button', { name: 'Start Sleep' }).click();
    await expect(babyA.getByRole('button', { name: 'Woke Up Now' })).toBeVisible();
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
    await expect(
      childCard(sheet, 'Baby A').getByRole('button', { name: 'Woke Up Now' }),
    ).toBeVisible();
  });

  test('the shared Fell asleep time, with Save All, starts both babies then', async ({ page }) => {
    const sheet: Locator = await openAddSheet(page, 'Sleep');
    await expect(sheet.getByRole('button', { name: 'Both Asleep Now' })).toBeVisible();
    await pickDateTime(
      sheet.getByRole('button', { name: 'Fell asleep at' }).first(),
      new Date(Date.now() - 20 * 60_000),
    );
    await sheet.getByRole('button', { name: 'Save All' }).click();
    await expect(
      childCard(sheet, 'Baby A').getByRole('button', { name: 'Woke Up Now' }),
    ).toBeVisible();
    await expect(
      childCard(sheet, 'Baby B').getByRole('button', { name: 'Woke Up Now' }),
    ).toBeVisible();
    await closeSheet(sheet);

    await expect(page.getByText(/^Asleep\s*(19|20|21)m\s*●$/)).toHaveCount(2);
  });

  test('the shared Fell asleep and Woke up times, with Save All, log a past sleep for both', async ({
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
    await sheet.getByRole('button', { name: 'Save All' }).click();
    await expect(
      childCard(sheet, 'Baby A').getByRole('button', { name: 'Asleep Now' }),
    ).toBeVisible();
    await expect(
      childCard(sheet, 'Baby B').getByRole('button', { name: 'Asleep Now' }),
    ).toBeVisible();
    await closeSheet(sheet);

    await expect(page.getByText(AWAKE_ON_CARD)).toHaveCount(2);
    await expect(wokeUpLine(page, 'Baby A')).toBeVisible();
    await expect(wokeUpLine(page, 'Baby B')).toBeVisible();
  });

  test('with one baby asleep and nothing picked, Save All waits for a time', async ({ page }) => {
    const sheet: Locator = await openAddSheet(page, 'Sleep');
    const babyA: Locator = childCard(sheet, 'Baby A');
    await babyA.getByRole('button', { name: 'Asleep Now' }).click();
    await moveFellAsleepBack(babyA, 5);

    await expect(sheet.getByRole('button', { name: 'Save All' })).toBeDisabled();
    await expect(sheet.getByText('Pick a time first')).toBeVisible();
    await babyA.getByRole('button', { name: 'Woke Up Now' }).click();
    await expect(sheet.getByRole('button', { name: 'Both Asleep Now' })).toBeEnabled();
    await closeSheet(sheet);

    await expect(wokeUpLine(page, 'Baby A')).toBeVisible();
    await expect(page.getByText('Baby B: Fell asleep', { exact: true })).toHaveCount(0);
  });

  test('a sleep started by mistake is removed with its ×, after a confirm', async ({ page }) => {
    const sheet: Locator = await openAddSheet(page, 'Sleep');
    const babyA: Locator = childCard(sheet, 'Baby A');
    await babyA.getByRole('button', { name: 'Asleep Now' }).click();
    await expect(babyA.getByRole('button', { name: 'Woke Up Now' })).toBeVisible();

    await babyA.getByRole('button', { name: "Remove Baby A's sleep" }).click();
    await confirmInAlert(page, "Remove Baby A's sleep?", 'Remove');
    await expect(babyA.getByRole('button', { name: 'Asleep Now' })).toBeVisible();
    await closeSheet(sheet);

    await expect(page.getByText('Sleep none')).toHaveCount(2);
    await expect(page.getByText('Baby A: Fell asleep', { exact: true })).toHaveCount(0);
  });

  test('a Sleeping banner shows while a baby sleeps, and opens the Sleep tab', async ({ page }) => {
    const banner: Locator = page.getByRole('button', { name: /Sleeping/ });
    await expect(banner).toHaveCount(0);

    const sheet: Locator = await openAddSheet(page, 'Sleep');
    await childCard(sheet, 'Baby A').getByRole('button', { name: 'Asleep Now' }).click();
    await moveFellAsleepBack(childCard(sheet, 'Baby A'), 5);
    await closeSheet(sheet);
    await expect(banner).toHaveAccessibleName(/Baby A/);
    await expect(banner).not.toHaveAccessibleName(/Baby B/);

    await banner.click();
    await expect(sheet.getByRole('tab', { name: 'Sleep', selected: true })).toBeVisible();
    await childCard(sheet, 'Baby A').getByRole('button', { name: 'Woke Up Now' }).click();
    await closeSheet(sheet);
    await expect(banner).toHaveCount(0);
  });

  test('Both Asleep Now, then Both Woke Up Now, updates both babies', async ({ page }) => {
    const sheet: Locator = await openAddSheet(page, 'Sleep');
    const babyA: Locator = childCard(sheet, 'Baby A');
    const babyB: Locator = childCard(sheet, 'Baby B');

    await sheet.getByRole('button', { name: 'Both Asleep Now' }).click();
    await expect(babyA.getByRole('button', { name: 'Woke Up Now' })).toBeVisible();
    await expect(babyB.getByRole('button', { name: 'Woke Up Now' })).toBeVisible();
    await expect(page.getByText(ASLEEP_ON_CARD)).toHaveCount(2);
    await moveFellAsleepBack(babyA, 5);
    await moveFellAsleepBack(babyB, 5);

    await sheet.getByRole('button', { name: 'Both Woke Up Now' }).click();
    await expect(babyA.getByRole('button', { name: 'Asleep Now' })).toBeVisible();
    await expect(babyB.getByRole('button', { name: 'Asleep Now' })).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'Both Asleep Now' })).toBeVisible();
    await closeSheet(sheet);

    await expect(page.getByText(AWAKE_ON_CARD)).toHaveCount(2);
    await expect(page.getByText(ASLEEP_ON_CARD)).toHaveCount(0);
    await expect(wokeUpLine(page, 'Baby A')).toBeVisible();
    await expect(wokeUpLine(page, 'Baby B')).toBeVisible();
  });

  test('a running sleep ends at a picked Woke up time, and picking it alone ends nothing', async ({
    page,
  }) => {
    const sheet: Locator = await openAddSheet(page, 'Sleep');
    const babyA: Locator = childCard(sheet, 'Baby A');
    const nowMs: number = Date.now();
    await pickDateTime(
      babyA.getByRole('button', { name: 'Fell asleep at' }),
      new Date(nowMs - 2 * 60 * 60_000),
    );
    await babyA.getByRole('button', { name: 'Start Sleep' }).click();
    await pickDateTime(
      babyA.getByRole('button', { name: 'Woke up at' }),
      new Date(nowMs - 60 * 60_000),
    );
    // The picked time waits for End Sleep.
    await expect(babyA.getByRole('button', { name: 'End Sleep', exact: true })).toBeVisible();
    await expect(page.getByText(ASLEEP_ON_CARD)).toHaveCount(1);

    await babyA.getByRole('button', { name: 'End Sleep', exact: true }).click();
    await expect(babyA.getByRole('button', { name: 'Asleep Now' })).toBeVisible();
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
    await babyB.getByRole('button', { name: 'Start Sleep' }).click();
    await pickDateTime(
      babyB.getByRole('button', { name: 'Woke up at' }),
      new Date(nowMs - 2 * 60 * 60_000),
    );

    await expect(babyB.getByText('Woke up must be after Fell asleep')).toBeVisible();
    await expect(babyB.getByRole('button', { name: 'End Sleep', exact: true })).toBeDisabled();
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
    await babyA.getByRole('button', { name: 'Start Sleep' }).click();
    await babyA.getByRole('button', { name: 'Woke Up Now' }).click();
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
    await childCard(sheet, 'Baby A').getByRole('button', { name: 'Asleep Now' }).click();
    await moveFellAsleepBack(childCard(sheet, 'Baby A'), 5);
    await childCard(sheet, 'Baby A').getByRole('button', { name: 'Woke Up Now' }).click();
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

test('Asleep Now on one phone shows on the other', async ({ page, browser }) => {
  await signIn(page, PARENT_A);
  const otherPhone: Page = await signInOnAnotherPhone(browser, PARENT_B);
  await expect(otherPhone.getByText('Sleep none')).toHaveCount(2);

  const sheet: Locator = await openAddSheet(page, 'Sleep');
  await childCard(sheet, 'Baby A').getByRole('button', { name: 'Asleep Now' }).click();

  await expect(otherPhone.getByText(ASLEEP_ON_CARD)).toHaveCount(1);
  await expect(otherPhone.getByText('Sleep none')).toHaveCount(1);
  await expect(otherPhone.getByText('Baby A: Fell asleep', { exact: true })).toBeVisible();
});
