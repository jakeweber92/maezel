import { expect, Locator } from '@playwright/test';
import { pickDateTime } from './wheels';

/**
 * Moves an asleep baby's Fell asleep time back, so End Sleep can end their sleep now: a sleep has
 * to end in a later minute than it started.
 */
export async function moveFellAsleepBack(card: Locator, minutes: number): Promise<void> {
  await pickDateTime(
    card.getByRole('button', { name: 'Fell asleep at' }),
    new Date(Date.now() - minutes * 60_000),
  );
}

/** An awake baby's Start Sleep button on their card. */
export function startSleepButton(card: Locator): Locator {
  return card.getByRole('button', { name: 'Start Sleep', exact: true });
}

/** An asleep baby's End Sleep button on their card. */
export function endSleepButton(card: Locator): Locator {
  return card.getByRole('button', { name: 'End Sleep', exact: true });
}

/** Waits until a sleep card shows the baby asleep: End Sleep, and an × to remove the sleep. */
export async function expectAsleepOnSheet(card: Locator): Promise<void> {
  await expect(endSleepButton(card)).toBeVisible();
  await expect(card.getByRole('button', { name: /^Remove .+'s sleep$/ })).toBeVisible();
}

/** Waits until a sleep card shows the baby awake: Start Sleep. */
export async function expectAwakeOnSheet(card: Locator): Promise<void> {
  await expect(startSleepButton(card)).toBeVisible();
}
