import { expect, Locator, Page, test } from '@playwright/test';
import {
  resetColorsAndSettings,
  resetEntriesAndNames,
  saveBottle,
  saveDiaperChange,
  saveFinishedBreastfeed,
  saveRunningSleep,
  saveSleeps,
} from './support/local-database';
import { PARENT_A, PARENT_B, signIn, signInOnAnotherPhone } from './support/parents';
import { getProfile, openProfile } from './support/profile';

test.beforeEach(async () => {
  await resetEntriesAndNames();
  await resetColorsAndSettings();
});

/** One baby's card on the home screen, under their name (e.g. "Baby A"). */
function babyCard(page: Page, childName: string): Locator {
  return page
    .getByRole('main')
    .getByRole('group')
    .filter({ has: page.getByRole('heading', { name: childName, exact: true }) });
}

/** Flips these switches in Profile → Baby cards, then closes the profile. */
async function toggleCardLines(page: Page, switchNames: string[]): Promise<void> {
  const profile: Locator = await openProfile(page);
  for (const switchName of switchNames) {
    await profile.getByRole('switch', { name: switchName }).click();
  }
  await profile.getByRole('button', { name: 'Close' }).click();
  await expect(getProfile(page)).toBeHidden();
}

test('by default the cards show the number of feeds, wet and dirty diapers in the last 24 hours', async ({
  page,
}) => {
  await signIn(page, PARENT_A);

  await expect(page.getByText('Last 24 h', { exact: true })).toHaveCount(2);
  await expect(page.getByText('Feeds 0', { exact: true })).toHaveCount(2);
  await expect(page.getByText('Wet 0', { exact: true })).toHaveCount(2);
  await expect(page.getByText('Dirty 0', { exact: true })).toHaveCount(2);
  await expect(page.getByText('Bottle 0 oz', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Breast 0m', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Sleep 0m', { exact: true })).toHaveCount(0);
});

test('bottles and breastfeeds count as feeds, while ounces and breastfeed minutes stay apart', async ({
  page,
}) => {
  await saveBottle(1, 3, 'formula', 1);
  await saveBottle(1, 4, 'formula', 3);
  await saveFinishedBreastfeed(1, 5, 20);
  await saveBottle(1, 5, 'formula', 25);
  await saveBottle(2, 2, 'breast_milk', 2);
  await signIn(page, PARENT_A);

  await expect(babyCard(page, 'Baby A').getByText('Feeds 3', { exact: true })).toBeVisible();
  await expect(babyCard(page, 'Baby B').getByText('Feeds 1', { exact: true })).toBeVisible();

  await toggleCardLines(page, ['Bottle ounces', 'Breastfeed minutes']);
  await expect(babyCard(page, 'Baby A').getByText('Bottle 7 oz', { exact: true })).toBeVisible();
  await expect(babyCard(page, 'Baby A').getByText('Breast 20m', { exact: true })).toBeVisible();
  await expect(babyCard(page, 'Baby B').getByText('Bottle 2 oz', { exact: true })).toBeVisible();
  await expect(babyCard(page, 'Baby B').getByText('Breast 0m', { exact: true })).toBeVisible();
});

test('a diaper with both counts as wet and dirty, and one from 30 hours ago does not count', async ({
  page,
}) => {
  await saveDiaperChange(1, 'pee', 1);
  await saveDiaperChange(1, 'both', 2);
  await saveDiaperChange(1, 'poop', 3);
  await saveDiaperChange(1, 'pee', 30);
  await saveDiaperChange(2, 'poop', 4);
  await signIn(page, PARENT_A);

  await expect(babyCard(page, 'Baby A').getByText('Wet 2', { exact: true })).toBeVisible();
  await expect(babyCard(page, 'Baby A').getByText('Dirty 2', { exact: true })).toBeVisible();
  await expect(babyCard(page, 'Baby B').getByText('Wet 0', { exact: true })).toBeVisible();
  await expect(babyCard(page, 'Baby B').getByText('Dirty 1', { exact: true })).toBeVisible();
});

test('total sleep counts only the part inside the 24 hours, and a sleep still going up to now', async ({
  page,
}) => {
  await saveSleeps([1], 26, 22);
  await saveRunningSleep(1, 1);
  await saveRunningSleep(2, 2);
  await signIn(page, PARENT_A);

  await toggleCardLines(page, ['Total sleep']);
  await expect(babyCard(page, 'Baby A').getByText(/^Sleep 3h [01]m$/)).toBeVisible();
  await expect(babyCard(page, 'Baby B').getByText(/^Sleep 2h [01]m$/)).toBeVisible();
});

test('turning off Number of feeds takes it off the cards, it stays off, and only for this parent', async ({
  page,
  browser,
}) => {
  await signIn(page, PARENT_A);
  await expect(page.getByText('Feeds 0', { exact: true })).toHaveCount(2);

  await toggleCardLines(page, ['Number of feeds']);
  await expect(page.getByText('Feeds 0', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Wet 0', { exact: true })).toHaveCount(2);

  await page.reload();
  await expect(page.getByText('Wet 0', { exact: true })).toHaveCount(2);
  await expect(page.getByText('Feeds 0', { exact: true })).toHaveCount(0);

  const otherParent: Page = await signInOnAnotherPhone(browser, PARENT_B);
  await expect(otherParent.getByText('Feeds 0', { exact: true })).toHaveCount(2);
});

test('with every Last 24 h line off, the cards have no Last 24 h heading', async ({ page }) => {
  await signIn(page, PARENT_A);
  await toggleCardLines(page, ['Number of feeds', 'Wet diapers', 'Dirty diapers']);

  await expect(page.getByText('Last 24 h', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Since last', { exact: true })).toHaveCount(2);
});
