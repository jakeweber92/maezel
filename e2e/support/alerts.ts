import { expect, Locator, Page } from '@playwright/test';

/**
 * Answers an "Are you sure?" alert (e.g. "Delete this entry?") by tapping one of its buttons
 * (e.g. "Delete" or "Cancel"), and waits for it to close.
 */
export async function confirmInAlert(
  page: Page,
  question: string | RegExp,
  answer: string,
): Promise<void> {
  const alert: Locator = page.getByRole('alertdialog', { name: question });
  await alert.getByRole('button', { name: answer, exact: true }).click();
  await expect(alert).toBeHidden();
}
