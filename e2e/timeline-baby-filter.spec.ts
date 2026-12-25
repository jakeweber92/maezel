import { expect, Locator, Page, test } from '@playwright/test';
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

/** Taps a baby's chip above the timeline, turning them on or off. */
async function toggleBaby(page: Page, babyName: string): Promise<void> {
  await page.getByRole('checkbox', { name: babyName, exact: true }).click();
}

/** Shows only this baby: turns their chip on and every other baby's off. */
async function showOnlyBaby(page: Page, babyName: string): Promise<void> {
  const chips: Locator[] = await page.getByRole('checkbox').all();
  for (const chip of chips) {
    const isThisBaby: boolean = (await chip.textContent())?.trim() === babyName;
    const isOn: boolean = (await chip.getAttribute('aria-checked')) === 'true';
    if (isThisBaby !== isOn) await chip.click();
    await expect(chip).toHaveAttribute('aria-checked', String(isThisBaby));
  }
}

/** The chips above the timeline are exactly these babies, in this order, all on. */
async function expectBabyChips(page: Page, babyNames: string[]): Promise<void> {
  await expect(page.getByRole('checkbox')).toHaveCount(babyNames.length);
  for (const [index, babyName] of babyNames.entries()) {
    const chip: Locator = page.getByRole('checkbox').nth(index);
    await expect(chip).toHaveAccessibleName(babyName);
    await expect(chip).toHaveAttribute('aria-checked', 'true');
  }
}

test('with one baby there are no baby chips above the timeline', async ({ page }) => {
  const parent: Parent = getNewParent('Solo');
  const userId: string = await saveConfirmedUser(parent.email, parent.password);
  const householdId: string = await saveHouseholdWithOneBaby();
  await saveHouseholdMember(householdId, userId, parent.name);
  await signIn(page, parent);

  await expect(page.getByText('Nothing logged yet.')).toBeVisible();
  await expect(page.getByRole('checkbox')).toHaveCount(0);
});

test("two babies: turning one off shows only the other's lines, and turning them back on shows everyone's again", async ({
  page,
}) => {
  await saveBottle(2, 3, 'formula', 1);
  await saveBottlesTogether([1, 2], 4, 'formula', 2);
  await saveBottle(1, 2, 'breast_milk', 3);
  await signIn(page, PARENT_A);

  await expectBabyChips(page, ['Baby A', 'Baby B']);

  await toggleBaby(page, 'Baby B');
  await expect(page.getByText('Baby A: 4 oz formula')).toBeVisible();
  await expect(page.getByText('Baby A: 2 oz breast milk')).toBeVisible();
  await expect(page.getByText('Baby B: 4 oz formula')).toHaveCount(0);
  await expect(page.getByText('Baby B: 3 oz formula')).toHaveCount(0);

  await showOnlyBaby(page, 'Baby B');
  await expect(page.getByText('Baby B: 3 oz formula')).toBeVisible();
  await expect(page.getByText('Baby B: 4 oz formula')).toBeVisible();
  await expect(page.getByText('Baby A: 4 oz formula')).toHaveCount(0);
  await expect(page.getByText('Baby A: 2 oz breast milk')).toHaveCount(0);

  await toggleBaby(page, 'Baby A');
  const sharedLine: Locator = timelineEntry(page, page.getByText('Baby A: 4 oz formula'));
  await expect(sharedLine.getByText('Baby B: 4 oz formula')).toBeVisible();
  await expect(page.getByText('Baby A: 2 oz breast milk')).toBeVisible();
  await expect(page.getByText('Baby B: 3 oz formula')).toBeVisible();
});

test('a note for some babies shows while any of them is shown; a household note always shows', async ({
  page,
}) => {
  await saveNote('Ordered more formula', [], 1);
  await saveNote('Spit up after the bottle', [2], 2);
  await saveNote('Both woke at 2am', [1, 2], 3);
  await signIn(page, PARENT_A);

  await showOnlyBaby(page, 'Baby A');
  await expect(page.getByText('Ordered more formula')).toBeVisible();
  await expect(page.getByText('Both woke at 2am')).toBeVisible();
  await expect(page.getByText('Spit up after the bottle')).toHaveCount(0);

  await showOnlyBaby(page, 'Baby B');
  await expect(page.getByText('Ordered more formula')).toBeVisible();
  await expect(page.getByText('Both woke at 2am')).toBeVisible();
  await expect(page.getByText('Spit up after the bottle')).toBeVisible();

  await toggleBaby(page, 'Baby B');
  await expect(page.getByText('Ordered more formula')).toBeVisible();
  await expect(page.getByText('Both woke at 2am')).toHaveCount(0);
  await expect(page.getByText('Spit up after the bottle')).toHaveCount(0);
});

test("with a baby turned off, a gap doesn't say both babies were asleep", async ({ page }) => {
  await saveSleeps([1, 2], 5, 2);
  await signIn(page, PARENT_A);

  await expect(page.getByText('~3 hours · both asleep')).toBeVisible();

  await toggleBaby(page, 'Baby B');
  await expect(page.getByText('~3 hours', { exact: true })).toBeVisible();
  await expect(page.getByText('~3 hours · both asleep')).toHaveCount(0);
});

test('three babies: each has a chip, and showing only Baby C shows only Baby C', async ({
  page,
}) => {
  await saveAddedBabies(1);
  await saveBottlesTogether([1, 2, 3], 4, 'formula', 1);
  await saveNote('Baby A and Baby C napped in the car', [1, 3], 2);
  await signIn(page, PARENT_A);

  await expectBabyChips(page, ['Baby A', 'Baby B', 'Baby C']);

  await showOnlyBaby(page, 'Baby C');
  await expect(page.getByText('Baby C: 4 oz formula')).toBeVisible();
  await expect(page.getByText('Baby A: 4 oz formula')).toHaveCount(0);
  await expect(page.getByText('Baby B: 4 oz formula')).toHaveCount(0);
  await expect(page.getByText('Baby A and Baby C napped in the car')).toBeVisible();

  await showOnlyBaby(page, 'Baby B');
  await expect(page.getByText('Baby B: 4 oz formula')).toBeVisible();
  await expect(page.getByText('Baby A and Baby C napped in the car')).toHaveCount(0);
});

test('four babies: each has a chip, and showing only Baby D shows only Baby D', async ({
  page,
}) => {
  await saveAddedBabies(2);
  await saveBottlesTogether([1, 2, 3, 4], 4, 'formula', 1);
  await saveBottle(4, 2, 'breast_milk', 2);
  await signIn(page, PARENT_A);

  await expectBabyChips(page, ['Baby A', 'Baby B', 'Baby C', 'Baby D']);

  await showOnlyBaby(page, 'Baby D');
  await expect(page.getByText('Baby D: 4 oz formula')).toBeVisible();
  await expect(page.getByText('Baby D: 2 oz breast milk')).toBeVisible();
  for (const otherBaby of ['Baby A', 'Baby B', 'Baby C']) {
    await expect(page.getByText(`${otherBaby}: 4 oz formula`)).toHaveCount(0);
  }
});

test('the timeline shows every baby again after a reload', async ({ page }) => {
  await saveBottle(1, 4, 'formula', 1);
  await saveBottle(2, 3, 'formula', 2);
  await signIn(page, PARENT_A);

  await toggleBaby(page, 'Baby B');
  await expect(page.getByText('Baby B: 3 oz formula')).toHaveCount(0);

  await page.reload();

  await expectBabyChips(page, ['Baby A', 'Baby B']);
  await expect(page.getByText('Baby A: 4 oz formula')).toBeVisible();
  await expect(page.getByText('Baby B: 3 oz formula')).toBeVisible();
});
