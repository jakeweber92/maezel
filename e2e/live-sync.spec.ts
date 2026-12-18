import { expect, test } from '@playwright/test';
import { childCard, getAddSheet, openAddSheet } from './support/add-sheet';
import { resetEntriesAndNames } from './support/local-database';
import { PARENT_A, PARENT_B, signIn, signInOnAnotherPhone } from './support/parents';
import { pickAmount } from './support/wheels';

test.beforeEach(async () => {
  await resetEntriesAndNames();
});

test("the other parent's phone shows a new feed without reloading", async ({ page, browser }) => {
  await signIn(page, PARENT_A);
  const otherPhone = await signInOnAnotherPhone(browser, PARENT_B);

  const sheet = await openAddSheet(page, 'Bottle');
  await pickAmount(childCard(sheet, 'Baby A'), 4, 'oz');
  await pickAmount(childCard(sheet, 'Baby B'), 2, 'oz');
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();

  await expect(otherPhone.getByText('Baby A: 4 oz breast milk')).toBeVisible();
  await expect(otherPhone.getByText('Baby B: 2 oz breast milk')).toBeVisible();
  // Saved together, both babies' bottles share one line, with who logged it (Parent A) once.
  await expect(otherPhone.getByText('Parent A', { exact: true })).toHaveCount(1);
});

test("the other parent's phone sees a breastfeed start", async ({ page, browser }) => {
  await signIn(page, PARENT_A);
  const otherPhone = await signInOnAnotherPhone(browser, PARENT_B);

  const sheet = await openAddSheet(page, 'Breast');
  await sheet.getByRole('button', { name: 'Start Both' }).click();

  const banner = otherPhone.getByRole('button', { name: /Breastfeeding/ });
  await expect(banner).toBeVisible();
  // Both babies' stopwatches are running on the other phone too.
  await banner.click();
  const otherSheet = getAddSheet(otherPhone);
  await expect(
    childCard(otherSheet, 'Baby A').getByRole('button', { name: 'Pause' }),
  ).toBeVisible();
  await expect(
    childCard(otherSheet, 'Baby B').getByRole('button', { name: 'Pause' }),
  ).toBeVisible();
});
