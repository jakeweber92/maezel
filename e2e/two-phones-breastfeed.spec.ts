import { Browser, expect, Locator, Page, test } from '@playwright/test';
import { childCard, getAddSheet, openAddSheet, showsTime, timeButton } from './support/add-sheet';
import { resetEntriesAndNames } from './support/local-database';
import { confirmInAlert } from './support/alerts';
import { PARENT_A, PARENT_B, signIn, signInOnAnotherPhone } from './support/parents';
import { moveStartBack, savedFeedLine, STOPWATCH_TIME } from './support/stopwatch';
import { timelineEntry } from './support/timeline';

/**
 * Both parents run the same breastfeed from their own phones: one starts it, the other pauses,
 * resumes, fixes the start time, saves or discards it, and both phones always agree. Each step
 * waits for the other phone to show the change first, the way two parents hand off in real life.
 */

test.beforeEach(async () => {
  await resetEntriesAndNames();
});

/** Parent A on this test's phone, Parent B on a second phone. */
async function signInBothPhones(
  page: Page,
  browser: Browser,
): Promise<{ parentAPhone: Page; parentBPhone: Page }> {
  await signIn(page, PARENT_A);
  const parentBPhone = await signInOnAnotherPhone(browser, PARENT_B);
  return { parentAPhone: page, parentBPhone };
}

/** Taps the "Breastfeeding" banner to open the running feed's stopwatches, and returns the sheet. */
async function openRunningBreastfeed(phone: Page): Promise<Locator> {
  await phone.getByRole('button', { name: /Breastfeeding/ }).click();
  return getAddSheet(phone);
}

/**
 * The other phone ended the feed (saved or discarded it): this phone's open sheet stays open, with
 * both stopwatches back at Start. Then closes it with the ×.
 */
async function expectStopwatchesBackAtStartThenClose(sheet: Locator): Promise<void> {
  await expect(sheet).toBeVisible();
  await expect(
    childCard(sheet, 'Baby A').getByRole('button', { name: 'Start', exact: true }),
  ).toBeVisible();
  await expect(
    childCard(sheet, 'Baby B').getByRole('button', { name: 'Start', exact: true }),
  ).toBeVisible();
  await sheet.getByRole('button', { name: 'Close' }).click();
  await expect(sheet).toBeHidden();
}

test("opening the stopwatches without starting one doesn't create anything", async ({
  page,
  browser,
}) => {
  const { parentAPhone, parentBPhone } = await signInBothPhones(page, browser);

  // Opened by accident and closed again.
  const sheet = await openAddSheet(parentAPhone, 'Breast');
  await expect(
    childCard(sheet, 'Baby A').getByRole('button', { name: 'Start', exact: true }),
  ).toBeVisible();
  await sheet.getByRole('button', { name: 'Close' }).click();

  // Reload the other phone so it shows exactly what's saved.
  await parentBPhone.reload();
  await expect(parentBPhone.getByRole('button', { name: '+ Add' })).toBeEnabled();
  await expect(parentBPhone.getByRole('button', { name: /Breastfeeding/ })).toHaveCount(0);
  await expect(parentBPhone.getByText('Nothing logged yet.')).toBeVisible();
  await expect(parentAPhone.getByRole('button', { name: /Breastfeeding/ })).toHaveCount(0);
});

test('one parent starts a feed, the other joins in and saves it', async ({ page, browser }) => {
  const { parentAPhone, parentBPhone } = await signInBothPhones(page, browser);

  // Parent A starts Baby A, who actually latched 14 minutes ago. That's when the feed began.
  const parentASheet = await openAddSheet(parentAPhone, 'Breast');
  await childCard(parentASheet, 'Baby A')
    .getByRole('button', { name: 'Start', exact: true })
    .click();
  const babyAStart = await moveStartBack(childCard(parentASheet, 'Baby A'), 14);

  // Parent B opens the same feed from the banner and sees Baby A running, with Parent A's start time.
  const parentBSheet = await openRunningBreastfeed(parentBPhone);
  await expect(
    childCard(parentBSheet, 'Baby A').getByRole('button', { name: 'Pause' }),
  ).toBeVisible();
  await expect(childCard(parentBSheet, 'Baby A').getByText(/^14:\d\d$/)).toBeVisible();
  await expect(timeButton(childCard(parentBSheet, 'Baby A'), 'Started')).toHaveText(
    showsTime(babyAStart),
  );

  // Parent B starts Baby B, who latched 9 minutes ago. Parent A's phone shows it.
  await childCard(parentBSheet, 'Baby B')
    .getByRole('button', { name: 'Start', exact: true })
    .click();
  const babyBStart = await moveStartBack(childCard(parentBSheet, 'Baby B'), 9);
  await expect(
    childCard(parentASheet, 'Baby B').getByRole('button', { name: 'Pause' }),
  ).toBeVisible();
  await expect(childCard(parentASheet, 'Baby B').getByText(/^9:\d\d$/)).toBeVisible();
  await expect(timeButton(childCard(parentASheet, 'Baby B'), 'Started')).toHaveText(
    showsTime(babyBStart),
  );
  // Baby B starting didn't change Baby A's start on either phone.
  await expect(timeButton(childCard(parentASheet, 'Baby A'), 'Started')).toHaveText(
    showsTime(babyAStart),
  );
  await expect(timeButton(childCard(parentBSheet, 'Baby A'), 'Started')).toHaveText(
    showsTime(babyAStart),
  );

  // Parent B saves it.
  await parentBSheet.getByRole('button', { name: 'Done & save' }).click();
  await expect(parentBSheet).toBeHidden();

  // Parent A's open sheet stays open, with the stopwatches back at Start: the feed is over.
  await expectStopwatchesBackAtStartThenClose(parentASheet);

  // Both phones show each baby's own entry, at the time that baby started, and no running feed.
  for (const phone of [parentAPhone, parentBPhone]) {
    await expect(phone.getByRole('button', { name: /Breastfeeding/ })).toBeHidden();
    await expect(savedFeedLine(phone, 'Baby A', 14)).toHaveCount(1);
    await expect(savedFeedLine(phone, 'Baby B', 9)).toHaveCount(1);
    await expect(
      timelineEntry(phone, savedFeedLine(phone, 'Baby A', 14)).getByText(babyAStart, {
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      timelineEntry(phone, savedFeedLine(phone, 'Baby B', 9)).getByText(babyBStart, {
        exact: true,
      }),
    ).toBeVisible();
    // Both logged by the parent who pressed Done & save, not the one who started Baby A.
    await expect(phone.getByText('Parent B', { exact: true })).toHaveCount(2);
    await expect(phone.getByText('Parent A', { exact: true })).toHaveCount(0);
  }
});

test('the other parent pauses and resumes the stopwatches', async ({ page, browser }) => {
  const { parentAPhone, parentBPhone } = await signInBothPhones(page, browser);

  // Parent B starts both babies: Baby A latched 12 minutes ago, Baby B 8.
  const parentBSheet = await openAddSheet(parentBPhone, 'Breast');
  await parentBSheet.getByRole('button', { name: 'Start both' }).click();
  const babyAStart = await moveStartBack(childCard(parentBSheet, 'Baby A'), 12);
  const babyBStart = await moveStartBack(childCard(parentBSheet, 'Baby B'), 8);

  // Parent A pauses Baby B for them.
  const parentASheet = await openRunningBreastfeed(parentAPhone);
  await childCard(parentASheet, 'Baby B').getByRole('button', { name: 'Pause' }).click();

  // Parent B's phone shows Baby B paused: their stopwatch stops while Baby A's keeps going.
  const babyBOnParentBPhone = childCard(parentBSheet, 'Baby B');
  const babyAOnParentBPhone = childCard(parentBSheet, 'Baby A');
  await expect(babyBOnParentBPhone.getByRole('button', { name: 'Resume' })).toBeVisible();
  const babyBPausedAt = await babyBOnParentBPhone.getByText(STOPWATCH_TIME).textContent();
  const babyABeforeWaiting = await babyAOnParentBPhone.getByText(STOPWATCH_TIME).textContent();
  await parentBPhone.waitForTimeout(2000);
  await expect(babyBOnParentBPhone.getByText(STOPWATCH_TIME)).toHaveText(babyBPausedAt!);
  await expect(babyAOnParentBPhone.getByText(STOPWATCH_TIME)).not.toHaveText(babyABeforeWaiting!);

  // Parent B resumes Baby B; Parent A's phone shows it running again.
  await babyBOnParentBPhone.getByRole('button', { name: 'Resume' }).click();
  await expect(
    childCard(parentASheet, 'Baby B').getByRole('button', { name: 'Pause' }),
  ).toBeVisible();

  // Now the other way round: Parent B pauses Baby A, and Parent A resumes them.
  await babyAOnParentBPhone.getByRole('button', { name: 'Pause' }).click();
  await expect(
    childCard(parentASheet, 'Baby A').getByRole('button', { name: 'Resume' }),
  ).toBeVisible();
  await childCard(parentASheet, 'Baby A').getByRole('button', { name: 'Resume' }).click();
  await expect(babyAOnParentBPhone.getByRole('button', { name: 'Pause' })).toBeVisible();

  // After pauses and resumes from both phones, both still show when each baby first started.
  for (const sheet of [parentASheet, parentBSheet]) {
    await expect(timeButton(childCard(sheet, 'Baby A'), 'Started')).toHaveText(
      showsTime(babyAStart),
    );
    await expect(timeButton(childCard(sheet, 'Baby B'), 'Started')).toHaveText(
      showsTime(babyBStart),
    );
  }

  // Parent A saves it.
  await parentASheet.getByRole('button', { name: 'Done & save' }).click();
  await expect(parentASheet).toBeHidden();
  // Parent B's open sheet stays open, with the stopwatches back at Start.
  await expectStopwatchesBackAtStartThenClose(parentBSheet);

  // Each baby's own entry, at their own start. The pauses were only a couple of seconds, so each
  // baby's minutes are what was set.
  for (const phone of [parentAPhone, parentBPhone]) {
    await expect(phone.getByRole('button', { name: /Breastfeeding/ })).toBeHidden();
    await expect(savedFeedLine(phone, 'Baby A', 12)).toHaveCount(1);
    await expect(savedFeedLine(phone, 'Baby B', 8)).toHaveCount(1);
    await expect(
      timelineEntry(phone, savedFeedLine(phone, 'Baby A', 12)).getByText(babyAStart, {
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      timelineEntry(phone, savedFeedLine(phone, 'Baby B', 8)).getByText(babyBStart, {
        exact: true,
      }),
    ).toBeVisible();
    // Parent B started them, but Parent A pressed Done & save.
    await expect(phone.getByText('Parent A', { exact: true })).toHaveCount(2);
    await expect(phone.getByText('Parent B', { exact: true })).toHaveCount(0);
  }
});

test('the other parent fixes when a baby started', async ({ page, browser }) => {
  const { parentAPhone, parentBPhone } = await signInBothPhones(page, browser);

  // Parent A starts both babies just now.
  const parentASheet = await openAddSheet(parentAPhone, 'Breast');
  await parentASheet.getByRole('button', { name: 'Start both' }).click();
  await expect(
    childCard(parentASheet, 'Baby B').getByRole('button', { name: 'Pause' }),
  ).toBeVisible();

  // Parent B knows Baby B really latched 20 minutes ago, and fixes it from their phone.
  const parentBSheet = await openRunningBreastfeed(parentBPhone);
  const babyBStart = await moveStartBack(childCard(parentBSheet, 'Baby B'), 20);

  // Parent A's phone shows the new time on Baby B; Baby A is untouched.
  await expect(childCard(parentASheet, 'Baby B').getByText(/^20:\d\d$/)).toBeVisible();
  await expect(timeButton(childCard(parentASheet, 'Baby B'), 'Started')).toHaveText(
    showsTime(babyBStart),
  );
  await expect(childCard(parentASheet, 'Baby A').getByText(/^0:\d\d$/)).toBeVisible();

  // Parent A moves Baby A back 6 minutes, saves, and both phones show the fixed minutes.
  const babyAStart = await moveStartBack(childCard(parentASheet, 'Baby A'), 6);
  await expect(childCard(parentBSheet, 'Baby A').getByText(/^6:\d\d$/)).toBeVisible();
  await expect(timeButton(childCard(parentBSheet, 'Baby A'), 'Started')).toHaveText(
    showsTime(babyAStart),
  );
  await parentASheet.getByRole('button', { name: 'Done & save' }).click();
  await expect(parentASheet).toBeHidden();
  // Parent B's open sheet stays open, with the stopwatches back at Start.
  await expectStopwatchesBackAtStartThenClose(parentBSheet);

  // Each baby's own entry, at their fixed start, on both phones.
  for (const phone of [parentAPhone, parentBPhone]) {
    await expect(savedFeedLine(phone, 'Baby A', 6)).toHaveCount(1);
    await expect(savedFeedLine(phone, 'Baby B', 20)).toHaveCount(1);
    await expect(
      timelineEntry(phone, savedFeedLine(phone, 'Baby A', 6)).getByText(babyAStart, {
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      timelineEntry(phone, savedFeedLine(phone, 'Baby B', 20)).getByText(babyBStart, {
        exact: true,
      }),
    ).toBeVisible();
  }
});

test('the other parent discards the feed', async ({ page, browser }) => {
  const { parentAPhone, parentBPhone } = await signInBothPhones(page, browser);

  // Parent A starts Baby A by mistake; Parent B discards it.
  let parentASheet = await openAddSheet(parentAPhone, 'Breast');
  await childCard(parentASheet, 'Baby A')
    .getByRole('button', { name: 'Start', exact: true })
    .click();
  let parentBSheet = await openRunningBreastfeed(parentBPhone);
  await expect(
    childCard(parentBSheet, 'Baby A').getByRole('button', { name: 'Pause' }),
  ).toBeVisible();
  await parentBSheet.getByRole('button', { name: 'Discard' }).click();
  await confirmInAlert(parentBPhone, 'Discard this feed?', 'Discard');

  // Parent B's sheet, who discarded it, closes. Parent A's stays open with the stopwatches back at
  // Start.
  await expect(parentBSheet).toBeHidden();
  await expectStopwatchesBackAtStartThenClose(parentASheet);
  // Nothing was saved.
  for (const phone of [parentAPhone, parentBPhone]) {
    await expect(phone.getByRole('button', { name: /Breastfeeding/ })).toBeHidden();
    await expect(phone.getByText('Nothing logged yet.')).toBeVisible();
  }

  // The other way round: Parent B starts Baby B, and Parent A discards it.
  parentBSheet = await openAddSheet(parentBPhone, 'Breast');
  await childCard(parentBSheet, 'Baby B')
    .getByRole('button', { name: 'Start', exact: true })
    .click();
  parentASheet = await openRunningBreastfeed(parentAPhone);
  await expect(
    childCard(parentASheet, 'Baby B').getByRole('button', { name: 'Pause' }),
  ).toBeVisible();
  await parentASheet.getByRole('button', { name: 'Discard' }).click();
  await confirmInAlert(parentAPhone, 'Discard this feed?', 'Discard');

  // Parent A's sheet, who discarded it, closes. Parent B's stays open with the stopwatches back at
  // Start.
  await expect(parentASheet).toBeHidden();
  await expectStopwatchesBackAtStartThenClose(parentBSheet);
  for (const phone of [parentAPhone, parentBPhone]) {
    await expect(phone.getByRole('button', { name: /Breastfeeding/ })).toBeHidden();
    await expect(phone.getByText('Nothing logged yet.')).toBeVisible();
  }
});
