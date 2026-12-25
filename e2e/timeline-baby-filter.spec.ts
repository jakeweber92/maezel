import { expect, Locator, Page, test } from '@playwright/test';
import { selectTab } from './support/add-sheet';
import {
  deleteAddedBabies,
  resetEntriesAndNames,
  saveAddedBabies,
  saveBottle,
  saveBottlesTogether,
  saveConfirmedUser,
  saveHouseholdMember,
  saveHouseholdWithOneBaby,
  saveNote,
  saveSleeps,
} from './support/local-database';
import { getNewParent, Parent, PARENT_A, signIn } from './support/parents';
import { timelineEntry } from './support/timeline';

test.beforeEach(async () => {
  await deleteAddedBabies();
  await resetEntriesAndNames();
});

// The other tests expect the seed's two babies.
test.afterAll(async () => {
  await deleteAddedBabies();
});

/** Taps one of the tabs above the timeline ("All", "Baby A", ...). */
async function showBaby(page: Page, tabName: string): Promise<void> {
  await selectTab(page.getByRole('main'), tabName);
}

/** The tabs above the timeline are exactly these, in this order. */
async function expectTabs(page: Page, tabNames: string[]): Promise<void> {
  await expect(page.getByRole('tab')).toHaveCount(tabNames.length);
  for (const [index, tabName] of tabNames.entries()) {
    await expect(page.getByRole('tab').nth(index)).toHaveAccessibleName(tabName);
  }
}

test('with one baby there are no tabs above the timeline', async ({ page }) => {
  const parent: Parent = getNewParent('Solo');
  const userId: string = await saveConfirmedUser(parent.email, parent.password);
  const householdId: string = await saveHouseholdWithOneBaby();
  await saveHouseholdMember(householdId, userId, parent.name);
  await signIn(page, parent);

  await expect(page.getByText('Nothing logged yet.')).toBeVisible();
  await expect(page.getByRole('tab')).toHaveCount(0);
});

test("two babies: a baby's tab shows only their lines, and All shows everyone's again", async ({
  page,
}) => {
  await saveBottle(2, 3, 'formula', 1);
  await saveBottlesTogether([1, 2], 4, 'formula', 2);
  await saveBottle(1, 2, 'breast_milk', 3);
  await signIn(page, PARENT_A);

  await expectTabs(page, ['All', 'Baby A', 'Baby B']);

  await showBaby(page, 'Baby A');
  await expect(page.getByText('Baby A: 4 oz formula')).toBeVisible();
  await expect(page.getByText('Baby A: 2 oz breast milk')).toBeVisible();
  await expect(page.getByText('Baby B: 4 oz formula')).toHaveCount(0);
  await expect(page.getByText('Baby B: 3 oz formula')).toHaveCount(0);

  await showBaby(page, 'Baby B');
  await expect(page.getByText('Baby B: 3 oz formula')).toBeVisible();
  await expect(page.getByText('Baby B: 4 oz formula')).toBeVisible();
  await expect(page.getByText('Baby A: 4 oz formula')).toHaveCount(0);
  await expect(page.getByText('Baby A: 2 oz breast milk')).toHaveCount(0);

  await showBaby(page, 'All');
  const sharedLine: Locator = timelineEntry(page, page.getByText('Baby A: 4 oz formula'));
  await expect(sharedLine.getByText('Baby B: 4 oz formula')).toBeVisible();
  await expect(page.getByText('Baby A: 2 oz breast milk')).toBeVisible();
  await expect(page.getByText('Baby B: 3 oz formula')).toBeVisible();
});

test('a note for some babies shows under their tabs; a household note shows under every tab', async ({
  page,
}) => {
  await saveNote('Ordered more formula', [], 1);
  await saveNote('Spit up after the bottle', [2], 2);
  await saveNote('Both woke at 2am', [1, 2], 3);
  await signIn(page, PARENT_A);

  await showBaby(page, 'Baby A');
  await expect(page.getByText('Ordered more formula')).toBeVisible();
  await expect(page.getByText('Both woke at 2am')).toBeVisible();
  await expect(page.getByText('Spit up after the bottle')).toHaveCount(0);

  await showBaby(page, 'Baby B');
  await expect(page.getByText('Ordered more formula')).toBeVisible();
  await expect(page.getByText('Both woke at 2am')).toBeVisible();
  await expect(page.getByText('Spit up after the bottle')).toBeVisible();
});

test("under a baby's tab, a gap doesn't say both babies were asleep", async ({ page }) => {
  await saveSleeps([1, 2], 5, 2);
  await signIn(page, PARENT_A);

  await expect(page.getByText('~3 hours · both asleep')).toBeVisible();

  await showBaby(page, 'Baby A');
  await expect(page.getByText('~3 hours', { exact: true })).toBeVisible();
  await expect(page.getByText('~3 hours · both asleep')).toHaveCount(0);
});

test("three babies: each has a tab, and Baby C's shows only Baby C", async ({ page }) => {
  await saveAddedBabies(1);
  await saveBottlesTogether([1, 2, 3], 4, 'formula', 1);
  await saveNote('Baby A and Baby C napped in the car', [1, 3], 2);
  await signIn(page, PARENT_A);

  await expectTabs(page, ['All', 'Baby A', 'Baby B', 'Baby C']);

  await showBaby(page, 'Baby C');
  await expect(page.getByText('Baby C: 4 oz formula')).toBeVisible();
  await expect(page.getByText('Baby A: 4 oz formula')).toHaveCount(0);
  await expect(page.getByText('Baby B: 4 oz formula')).toHaveCount(0);
  await expect(page.getByText('Baby A and Baby C napped in the car')).toBeVisible();

  await showBaby(page, 'Baby B');
  await expect(page.getByText('Baby B: 4 oz formula')).toBeVisible();
  await expect(page.getByText('Baby A and Baby C napped in the car')).toHaveCount(0);
});

test("four babies: each has a tab, and Baby D's shows only Baby D", async ({ page }) => {
  await saveAddedBabies(2);
  await saveBottlesTogether([1, 2, 3, 4], 4, 'formula', 1);
  await saveBottle(4, 2, 'breast_milk', 2);
  await signIn(page, PARENT_A);

  await expectTabs(page, ['All', 'Baby A', 'Baby B', 'Baby C', 'Baby D']);

  await showBaby(page, 'Baby D');
  await expect(page.getByText('Baby D: 4 oz formula')).toBeVisible();
  await expect(page.getByText('Baby D: 2 oz breast milk')).toBeVisible();
  for (const otherBaby of ['Baby A', 'Baby B', 'Baby C']) {
    await expect(page.getByText(`${otherBaby}: 4 oz formula`)).toHaveCount(0);
  }
});

test('the timeline opens on All again after a reload', async ({ page }) => {
  await saveBottle(1, 4, 'formula', 1);
  await saveBottle(2, 3, 'formula', 2);
  await signIn(page, PARENT_A);

  await showBaby(page, 'Baby A');
  await expect(page.getByText('Baby B: 3 oz formula')).toHaveCount(0);

  await page.reload();

  await expect(page.getByRole('tab', { name: 'All', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByText('Baby A: 4 oz formula')).toBeVisible();
  await expect(page.getByText('Baby B: 3 oz formula')).toBeVisible();
});
