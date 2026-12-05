import { expect, Locator, Page, test } from '@playwright/test';
import { textBoxWithLabel } from './support/add-sheet';
import {
  saveConfirmedUser,
  saveHouseholdMember,
  saveHouseholdWithOneBaby,
} from './support/local-database';
import { getNewParent, Parent, signIn } from './support/parents';
import { openProfile } from './support/profile';

const NEW_PASSWORD: string = 'new-password456';

/** A parent made just for this test, in their own household, signed in. */
async function signInAsNewParent(page: Page): Promise<Parent> {
  const parent: Parent = getNewParent('Changer');
  const userId: string = await saveConfirmedUser(parent.email, parent.password);
  const householdId: string = await saveHouseholdWithOneBaby();
  await saveHouseholdMember(householdId, userId, parent.name);
  await signIn(page, parent);
  return parent;
}

/** Opens Profile → Change password, and returns the Profile. */
async function openChangePassword(page: Page): Promise<Locator> {
  const profile: Locator = await openProfile(page);
  await profile.getByRole('button', { name: 'Change password' }).click();
  await expect(textBoxWithLabel(profile, 'Current password')).toBeVisible();
  return profile;
}

async function fillPasswords(
  profile: Locator,
  currentPassword: string,
  newPassword: string,
  confirmPassword: string,
): Promise<void> {
  await textBoxWithLabel(profile, 'Current password').fill(currentPassword);
  await textBoxWithLabel(profile, 'New password').fill(newPassword);
  await textBoxWithLabel(profile, 'Confirm new password').fill(confirmPassword);
  await textBoxWithLabel(profile, 'Confirm new password').blur();
}

test('a wrong current password is shown under that field', async ({ page }) => {
  await signInAsNewParent(page);
  const profile: Locator = await openChangePassword(page);

  await fillPasswords(profile, 'not-my-password', NEW_PASSWORD, NEW_PASSWORD);
  await profile.getByRole('button', { name: 'Save', exact: true }).click();

  await expect(profile.getByText("That isn't your current password")).toBeVisible();
  await expect(textBoxWithLabel(profile, 'Current password')).toHaveAccessibleDescription(
    "That isn't your current password",
  );
});

test("new passwords that don't match can't be saved", async ({ page }) => {
  const parent: Parent = await signInAsNewParent(page);
  const profile: Locator = await openChangePassword(page);

  await fillPasswords(profile, parent.password, NEW_PASSWORD, 'something-else789');

  await expect(profile.getByText("The passwords don't match")).toBeVisible();
  await expect(profile.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
});

test('a changed password signs in, and the old one no longer does', async ({ page }) => {
  const parent: Parent = await signInAsNewParent(page);
  const profile: Locator = await openChangePassword(page);

  await fillPasswords(profile, parent.password, NEW_PASSWORD, NEW_PASSWORD);
  await profile.getByRole('button', { name: 'Save', exact: true }).click();

  // Saving goes back to Profile.
  await expect(profile.getByRole('button', { name: 'Sign out' })).toBeVisible();
  await expect(textBoxWithLabel(profile, 'Current password')).toBeHidden();
  await profile.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();

  await page.getByLabel('Email').fill(parent.email);
  await page.getByLabel('Password', { exact: true }).fill(parent.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('Wrong email or password.')).toBeVisible();

  await signIn(page, { ...parent, password: NEW_PASSWORD });
});
