import { expect, Locator, Page } from '@playwright/test';
import { childCard, getAddSheet, includeBaby } from './add-sheet';
import { pickDateTime } from './wheels';

/**
 * Moves an asleep baby's Fell asleep time back, so Save can end their sleep now: a sleep has to end
 * in a later minute than it started.
 */
export async function moveFellAsleepBack(card: Locator, minutes: number): Promise<void> {
  await pickDateTime(
    card.getByRole('button', { name: 'Fell asleep at' }),
    new Date(Date.now() - minutes * 60_000),
  );
}

/** A baby's Save button on their sleep card. */
export function saveButton(card: Locator): Locator {
  return card.getByRole('button', { name: 'Save', exact: true });
}

/** Waits until a sleep card shows the baby asleep: their running sleep has an × to remove it. */
export async function expectAsleepOnSheet(card: Locator): Promise<void> {
  await expect(card.getByRole('button', { name: /^Remove .+'s sleep$/ })).toBeVisible();
}

/** Waits until a sleep card on the Edit sheet shows the sleep ended: it has no × any more. */
export async function expectSleepEndedOnSheet(card: Locator): Promise<void> {
  await expect(card.getByRole('button', { name: /^Remove .+'s sleep$/ })).toHaveCount(0);
}

/** Taps the Sleeping banner, which opens the sleeps going now to edit, and returns the sheet. */
export async function openRunningSleeps(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: /Sleeping/ }).click();
  const sheet: Locator = getAddSheet(page);
  await expect(sheet.getByText('Edit sleep', { exact: true })).toBeVisible();
  return sheet;
}

/** On the Sleep tab: turns on each named baby's switch, then Save, and waits for the sheet to close. */
export async function saveNewSleeps(sheet: Locator, names: string[]): Promise<void> {
  for (const name of names) await includeBaby(childCard(sheet, name), 'Include in this sleep');
  await sheet.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(sheet).toBeHidden();
}
