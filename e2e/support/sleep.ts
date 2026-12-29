import { expect, Locator } from '@playwright/test';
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

/** Waits until a sleep card shows the baby awake. */
export async function expectAwakeOnSheet(card: Locator): Promise<void> {
  await expect(card.getByText('Awake', { exact: true })).toBeVisible();
}
