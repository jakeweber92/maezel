import { expect, Locator, Page, test } from '@playwright/test';
import { childCard, includeBaby, openAddSheet } from './support/add-sheet';
import { confirmInAlert } from './support/alerts';
import { deleteAddedBabies, resetEntriesAndNames, saveSleeps } from './support/local-database';
import { PARENT_A, signIn } from './support/parents';
import { getProfile, openProfile } from './support/profile';
import { moveStartBack, pickStopwatchMinutes, savedFeedLine } from './support/stopwatch';
import { moveFellAsleepBack } from './support/sleep';
import { pickAmount, pickDateTime } from './support/wheels';

test.beforeEach(async ({ page }) => {
  await deleteAddedBabies();
  await resetEntriesAndNames();
  await signIn(page, PARENT_A);
});

// The other tests expect the seed's two babies.
test.afterAll(async () => {
  await deleteAddedBabies();
});

/**
 * Adds `count` babies in Profile → Household ("Baby C", "Baby D"), each saved as it's added, then
 * goes back to Profile and closes it.
 */
async function addBabies(page: Page, count: number): Promise<void> {
  const profile: Locator = await openProfile(page);
  await profile.getByRole('button', { name: 'Household' }).click();
  const newSlotLetters: string[] = ['C', 'D'];
  for (let added: number = 0; added < count; added++) {
    await profile.getByRole('button', { name: 'Add a Baby' }).click();
    await expect(profile.getByLabel(`Name for ${newSlotLetters[added]}`)).toBeVisible();
  }
  await closeHouseholdAndProfile(page, profile);
}

/** From the Household page: the back arrow to Profile, then Close. */
async function closeHouseholdAndProfile(page: Page, profile: Locator): Promise<void> {
  await profile.getByRole('button', { name: 'back' }).click();
  await profile.getByRole('button', { name: 'Close' }).click();
  await expect(getProfile(page)).toBeHidden();
}

/** Switches each named baby on in the Bottle tab. */
async function includeInBottle(sheet: Locator, names: string[]): Promise<void> {
  for (const name of names) await includeBaby(childCard(sheet, name), 'Include in this feed');
}

/** How far down the screen each locator is, rounded, so cards on one row read the same. */
async function getTops(locators: Locator[]): Promise<number[]> {
  const tops: number[] = [];
  for (const locator of locators) {
    const box: { y: number } | null = await locator.boundingBox();
    tops.push(Math.round(box?.y ?? -1));
  }
  return tops;
}

/** Whether the page is wider than the screen (so it would scroll sideways). */
function isWiderThanScreen(page: Page): Promise<boolean> {
  return page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
}

test('three babies sit side by side', async ({ page }) => {
  await addBabies(page, 1);

  const babyCardNames: Locator[] = ['Baby A', 'Baby B', 'Baby C'].map((name: string) =>
    page.getByRole('heading', { name, exact: true }),
  );
  for (const name of babyCardNames) await expect(name).toBeVisible();
  const [topA, topB, topC]: number[] = await getTops(babyCardNames);
  expect(topB).toBe(topA);
  expect(topC).toBe(topA);
  expect(await isWiderThanScreen(page)).toBe(false);

  // The Breast tab starts "all" of them, and its cards sit side by side too.
  const sheet: Locator = await openAddSheet(page, 'Breast');
  await expect(sheet.getByRole('button', { name: 'Start All' })).toBeVisible();
  const [sheetTopA, sheetTopB, sheetTopC]: number[] = await getTops(
    ['Baby A', 'Baby B', 'Baby C'].map((name: string) => childCard(sheet, name)),
  );
  expect(sheetTopB).toBe(sheetTopA);
  expect(sheetTopC).toBe(sheetTopA);
});

test('four babies sit two by two, and a bottle logs all four', async ({ page }) => {
  await addBabies(page, 2);

  const [topA, topB, topC, topD]: number[] = await getTops(
    ['Baby A', 'Baby B', 'Baby C', 'Baby D'].map((name: string) =>
      page.getByRole('heading', { name, exact: true }),
    ),
  );
  expect(topB).toBe(topA);
  expect(topD).toBe(topC);
  expect(topC).toBeGreaterThan(topA);
  expect(await isWiderThanScreen(page)).toBe(false);

  const sheet: Locator = await openAddSheet(page, 'Bottle');
  await includeInBottle(sheet, ['Baby A', 'Baby B', 'Baby C', 'Baby D']);
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(sheet).toBeHidden();
  for (const name of ['Baby A', 'Baby B', 'Baby C', 'Baby D']) {
    await expect(page.getByText(`${name}: 3 oz breast milk`)).toBeVisible();
  }
});

test("four babies is the most: there's no Add a baby", async ({ page }) => {
  await addBabies(page, 2);

  const profile: Locator = await openProfile(page);
  await profile.getByRole('button', { name: 'Household' }).click();
  await expect(profile.getByLabel('Name for D')).toBeVisible();
  await expect(profile.getByRole('button', { name: 'Add a Baby' })).toBeHidden();
});

test('removing a baby takes away their card and their entries', async ({ page }) => {
  await addBabies(page, 1);
  const sheet: Locator = await openAddSheet(page, 'Bottle');
  await includeInBottle(sheet, ['Baby A', 'Baby B', 'Baby C']);
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Baby C: 3 oz breast milk')).toBeVisible();

  const profile: Locator = await openProfile(page);
  await profile.getByRole('button', { name: 'Household' }).click();
  await profile.getByRole('button', { name: 'Remove baby C' }).click();
  await confirmInAlert(page, 'Remove Baby C?', 'Remove');
  await expect(profile.getByLabel('Name for C')).toBeHidden();
  await closeHouseholdAndProfile(page, profile);

  await expect(page.getByRole('heading', { name: 'Baby C', exact: true })).toBeHidden();
  await expect(page.getByText('Baby C: 3 oz breast milk')).toBeHidden();
  await expect(page.getByText('Baby A: 3 oz breast milk')).toBeVisible();
});

test("four babies' bottles each get their own row", async ({ page }) => {
  await addBabies(page, 2);

  let sheet: Locator = await openAddSheet(page, 'Bottle');
  await pickAmount(childCard(sheet, 'Baby A'), 2, 'oz');
  await pickAmount(childCard(sheet, 'Baby B'), 4, 'oz');
  await childCard(sheet, 'Baby B').getByRole('radio', { name: 'Formula' }).click();
  await pickAmount(childCard(sheet, 'Baby C'), 5, 'oz');
  await pickAmount(childCard(sheet, 'Baby D'), 6, 'oz');
  await childCard(sheet, 'Baby D').getByRole('radio', { name: 'Formula' }).click();
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(sheet).toBeHidden();

  await expect(page.getByText('Baby A: 2 oz breast milk', { exact: true })).toBeVisible();
  await expect(page.getByText('Baby B: 4 oz formula', { exact: true })).toBeVisible();
  await expect(page.getByText('Baby C: 5 oz breast milk', { exact: true })).toBeVisible();
  await expect(page.getByText('Baby D: 6 oz formula', { exact: true })).toBeVisible();

  // Then only Baby B and Baby D, each starting from their own last amount and milk.
  sheet = await openAddSheet(page, 'Bottle');
  await includeInBottle(sheet, ['Baby B', 'Baby D']);
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(sheet).toBeHidden();

  await expect(page.getByText('Baby B: 4 oz formula', { exact: true })).toHaveCount(2);
  await expect(page.getByText('Baby D: 6 oz formula', { exact: true })).toHaveCount(2);
  await expect(page.getByText(/^Baby A:/)).toHaveCount(1);
  await expect(page.getByText(/^Baby B:/)).toHaveCount(2);
  await expect(page.getByText(/^Baby C:/)).toHaveCount(1);
  await expect(page.getByText(/^Baby D:/)).toHaveCount(2);
});

test("four babies' diapers each get their own row", async ({ page }) => {
  await addBabies(page, 2);

  // Every baby starts left out with nothing picked. Switching Baby A on isn't enough to save until
  // what was in it is picked.
  const sheet: Locator = await openAddSheet(page, 'Diaper');
  await includeBaby(childCard(sheet, 'Baby A'), 'Include in this change');
  await expect(sheet.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
  await expect(sheet.getByText('Pick Wet, Dirty or Both')).toBeVisible();
  await childCard(sheet, 'Baby A').getByRole('radio', { name: 'Wet' }).click();
  await childCard(sheet, 'Baby B').getByRole('radio', { name: 'Dirty' }).click();
  await childCard(sheet, 'Baby C').getByRole('radio', { name: 'Both' }).click();
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(sheet).toBeHidden();

  await expect(page.getByText('Baby A: wet diaper', { exact: true })).toBeVisible();
  await expect(page.getByText('Baby B: dirty diaper', { exact: true })).toBeVisible();
  await expect(page.getByText('Baby C: wet and dirty diaper', { exact: true })).toBeVisible();
  await expect(page.getByText(/^Baby D:/)).toHaveCount(0);
  // Wet still none for Baby B and Baby D; dirty still none for Baby A and Baby D.
  await expect(page.getByText('Wet none')).toHaveCount(2);
  await expect(page.getByText('Dirty none')).toHaveCount(2);
});

test("four babies' breastfeeds each get their own row", async ({ page }) => {
  await addBabies(page, 2);

  const sheet: Locator = await openAddSheet(page, 'Breast');
  const babyA: Locator = childCard(sheet, 'Baby A');
  const babyC: Locator = childCard(sheet, 'Baby C');
  const babyD: Locator = childCard(sheet, 'Baby D');

  // Baby A and Baby C feed, Baby C pauses; Baby D fed earlier; Baby B doesn't feed.
  await babyA.getByRole('button', { name: 'Start', exact: true }).click();
  await moveStartBack(babyA, 7);
  await babyC.getByRole('button', { name: 'Start', exact: true }).click();
  await moveStartBack(babyC, 12);
  await babyC.getByRole('button', { name: 'Pause' }).click();
  await expect(babyC.getByRole('button', { name: 'Resume' })).toBeVisible();
  await pickStopwatchMinutes(babyD, 15);
  await sheet.getByRole('button', { name: 'Done & Save' }).click();
  await confirmInAlert(page, 'Baby A still feeding', 'Finish All');

  await expect(sheet).toBeHidden();
  await expect(savedFeedLine(page, 'Baby A', 7)).toBeVisible();
  await expect(savedFeedLine(page, 'Baby C', 12)).toBeVisible();
  await expect(savedFeedLine(page, 'Baby D', 15)).toBeVisible();
  await expect(page.getByText(/^Baby A:/)).toHaveCount(1);
  await expect(page.getByText(/^Baby B:/)).toHaveCount(0);
  await expect(page.getByText(/^Baby C:/)).toHaveCount(1);
  await expect(page.getByText(/^Baby D:/)).toHaveCount(1);
});

test("Start all and Pause all control all four, and one baby's × takes only theirs", async ({
  page,
}) => {
  await addBabies(page, 2);
  const names: string[] = ['Baby A', 'Baby B', 'Baby C', 'Baby D'];

  const sheet: Locator = await openAddSheet(page, 'Breast');
  await sheet.getByRole('button', { name: 'Start All' }).click();
  for (const name of names) {
    await expect(childCard(sheet, name).getByRole('button', { name: 'Pause' })).toBeVisible();
  }
  await sheet.getByRole('button', { name: 'Pause All' }).click();
  for (const name of names) {
    await expect(childCard(sheet, name).getByRole('button', { name: 'Resume' })).toBeVisible();
  }

  await childCard(sheet, 'Baby B').getByRole('button', { name: "Remove Baby B's timer" }).click();
  await confirmInAlert(page, "Remove Baby B's timer?", 'Remove');
  await expect(
    childCard(sheet, 'Baby B').getByRole('button', { name: 'Start', exact: true }),
  ).toBeVisible();
  for (const name of ['Baby A', 'Baby C', 'Baby D']) {
    await expect(childCard(sheet, name).getByRole('button', { name: 'Resume' })).toBeVisible();
  }
});

test("four babies' sleeps each get their own row", async ({ page }) => {
  await addBabies(page, 2);
  const names: string[] = ['Baby A', 'Baby B', 'Baby C', 'Baby D'];

  const sheet: Locator = await openAddSheet(page, 'Sleep');
  for (const name of names) {
    await childCard(sheet, name).getByRole('button', { name: 'Asleep Now' }).click();
    await expect(childCard(sheet, name).getByRole('button', { name: 'Woke Up Now' })).toBeVisible();
  }
  await sheet.getByRole('button', { name: 'Close' }).click();
  await expect(sheet).toBeHidden();

  for (const name of names) {
    await expect(page.getByText(`${name}: Fell asleep`, { exact: true })).toBeVisible();
  }
  await expect(page.getByText(/^Asleep\b.*●$/)).toHaveCount(4);
});

test("All Asleep Now and All Woke Up Now control all four, and one baby's Woke up ends only theirs", async ({
  page,
}) => {
  // Six picks on the time wheels take longer than the usual 30 seconds.
  test.slow();
  await addBabies(page, 2);
  const names: string[] = ['Baby A', 'Baby B', 'Baby C', 'Baby D'];

  const sheet: Locator = await openAddSheet(page, 'Sleep');
  await sheet.getByRole('button', { name: 'All Asleep Now' }).click();
  for (const name of names) {
    await expect(childCard(sheet, name).getByRole('button', { name: 'Woke Up Now' })).toBeVisible();
    await moveFellAsleepBack(childCard(sheet, name), 5);
  }

  // Baby B woke up 3 minutes ago, so their next sleep can start 2 minutes ago without overlapping.
  await pickDateTime(
    childCard(sheet, 'Baby B').getByRole('button', { name: 'Woke up at' }),
    new Date(Date.now() - 3 * 60_000),
  );
  await childCard(sheet, 'Baby B').getByRole('button', { name: 'End Sleep' }).click();
  await expect(
    childCard(sheet, 'Baby B').getByRole('button', { name: 'Asleep Now' }),
  ).toBeVisible();
  for (const name of ['Baby A', 'Baby C', 'Baby D']) {
    await expect(childCard(sheet, name).getByRole('button', { name: 'Woke Up Now' })).toBeVisible();
  }
  // One awake and three asleep with nothing picked: Save All waits for a time.
  await expect(sheet.getByRole('button', { name: 'Save All' })).toBeDisabled();

  await childCard(sheet, 'Baby B').getByRole('button', { name: 'Asleep Now' }).click();
  await expect(
    childCard(sheet, 'Baby B').getByRole('button', { name: 'Woke Up Now' }),
  ).toBeVisible();
  await moveFellAsleepBack(childCard(sheet, 'Baby B'), 2);
  await sheet.getByRole('button', { name: 'All Woke Up Now' }).click();
  for (const name of names) {
    await expect(childCard(sheet, name).getByRole('button', { name: 'Asleep Now' })).toBeVisible();
  }
});

test('with two asleep and two awake, the awake pair starts together at their shared time', async ({
  page,
}) => {
  test.slow();
  await addBabies(page, 2);
  const sheet: Locator = await openAddSheet(page, 'Sleep');
  for (const name of ['Baby A', 'Baby B']) {
    await childCard(sheet, name).getByRole('button', { name: 'Asleep Now' }).click();
    await moveFellAsleepBack(childCard(sheet, name), 5);
  }

  // The shared row's Fell asleep is the first on the sheet, above the cards.
  await pickDateTime(
    sheet.getByRole('button', { name: 'Fell asleep at' }).first(),
    new Date(Date.now() - 10 * 60_000),
  );
  // Only the babies with a picked time are saved: Baby A and Baby B stay asleep.
  await sheet.getByRole('button', { name: 'Save All' }).click();
  for (const name of ['Baby A', 'Baby B', 'Baby C', 'Baby D']) {
    await expect(childCard(sheet, name).getByRole('button', { name: 'Woke Up Now' })).toBeVisible();
  }
  await expect(sheet.getByRole('button', { name: 'All Woke Up Now' })).toBeVisible();
  await sheet.getByRole('button', { name: 'Close' }).click();

  await expect(page.getByText(/^Asleep\s*(9|10|11)m\s*●$/)).toHaveCount(2);
  await expect(page.getByText(/^Asleep\s*[456]m\s*●$/)).toHaveCount(2);
});

test('with three babies, two asleep end together at the shared Woke up and the awake one is left alone', async ({
  page,
}) => {
  await addBabies(page, 1);
  const sheet: Locator = await openAddSheet(page, 'Sleep');
  for (const name of ['Baby A', 'Baby B']) {
    await childCard(sheet, name).getByRole('button', { name: 'Asleep Now' }).click();
    await moveFellAsleepBack(childCard(sheet, name), 5);
  }
  // Baby C is the only one awake: their own card starts them, so there's no shared Fell asleep.
  await expect(sheet.getByRole('button', { name: 'Fell asleep at' })).toHaveCount(3);

  // The shared row's Woke up is the first on the sheet, above the cards.
  await pickDateTime(
    sheet.getByRole('button', { name: 'Woke up at' }).first(),
    new Date(Date.now() - 2 * 60_000),
  );
  await sheet.getByRole('button', { name: 'Save All' }).click();
  for (const name of ['Baby A', 'Baby B', 'Baby C']) {
    await expect(childCard(sheet, name).getByRole('button', { name: 'Asleep Now' })).toBeVisible();
  }
  await expect(sheet.getByRole('button', { name: 'All Asleep Now' })).toBeVisible();
  await sheet.getByRole('button', { name: 'Close' }).click();

  await expect(page.getByText(/^Baby A: Woke up/)).toBeVisible();
  await expect(page.getByText(/^Baby B: Woke up/)).toBeVisible();
  await expect(page.getByText('Baby C: Fell asleep', { exact: true })).toHaveCount(0);
});

test('a gap all four babies slept through says so', async ({ page }) => {
  await addBabies(page, 2);
  await saveSleeps([1, 2, 3, 4], 3, 1);
  await page.reload();

  await expect(page.getByText('~2 hours · all asleep', { exact: true })).toBeVisible();
});
