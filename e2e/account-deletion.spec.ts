import { expect, Locator, test } from '@playwright/test';
import { confirmInAlert } from './support/alerts';
import {
  getHasHousehold,
  getSeededHouseholdId,
  resetEntriesAndNames,
  saveConfirmedUser,
  saveHouseholdMember,
  saveHouseholdWithOneBaby,
  saveNoteLoggedBy,
} from './support/local-database';
import { getNewParent, PARENT_A, signIn } from './support/parents';
import { openProfile } from './support/profile';

test.beforeEach(async () => {
  await resetEntriesAndNames();
});

test('deleting your account as the last member deletes the household too', async ({ page }) => {
  const parent = getNewParent('Solo');
  const userId: string = await saveConfirmedUser(parent.email, parent.password);
  const householdId: string = await saveHouseholdWithOneBaby();
  await saveHouseholdMember(householdId, userId, parent.name);
  await signIn(page, parent);

  const profile: Locator = await openProfile(page);
  await profile.getByRole('button', { name: 'Delete Account' }).click();
  await confirmInAlert(page, 'Delete your account?', 'Delete Account');

  await expect(page.getByRole('button', { name: 'Sign In' })).toBeVisible();
  expect(await getHasHousehold(householdId)).toBe(false);

  // The login is gone too.
  await page.goto('/login');
  await page.getByLabel('Email').fill(parent.email);
  await page.getByLabel('Password', { exact: true }).fill(parent.password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page.getByText('Wrong email or password.')).toBeVisible();
});

test('deleting your account leaves the household, and what you logged, for the others', async ({
  page,
}) => {
  const parent = getNewParent('Grandma');
  const userId: string = await saveConfirmedUser(parent.email, parent.password);
  const householdId: string = await getSeededHouseholdId();
  await saveHouseholdMember(householdId, userId, parent.name);
  await saveNoteLoggedBy(householdId, userId, 'Slept through');
  await signIn(page, parent);
  await expect(page.getByText('Slept through')).toBeVisible();

  const profile: Locator = await openProfile(page);
  await profile.getByRole('button', { name: 'Delete Account' }).click();
  await confirmInAlert(page, 'Delete your account?', 'Delete Account');
  await expect(page.getByRole('button', { name: 'Sign In' })).toBeVisible();

  // The others still have the household and the note, just without who logged it.
  expect(await getHasHousehold(householdId)).toBe(true);
  await signIn(page, PARENT_A);
  await expect(page.getByText('Slept through')).toBeVisible();
  await expect(page.getByText('Grandma')).toHaveCount(0);
});

test('Cancel keeps the account', async ({ page }) => {
  await signIn(page, PARENT_A);
  const profile: Locator = await openProfile(page);
  await profile.getByRole('button', { name: 'Delete Account' }).click();
  await confirmInAlert(page, 'Delete your account?', 'Cancel');

  await expect(profile.getByText(`Signed in as ${PARENT_A.email}`)).toBeVisible();
});
