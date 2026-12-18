import { Locator } from '@playwright/test';
import { pickDateTime } from './wheels';

/**
 * Moves an asleep baby's Fell asleep time back, so End Sleep can end it now: a sleep has to end in
 * a later minute than it started.
 */
export async function moveFellAsleepBack(card: Locator, minutes: number): Promise<void> {
  await pickDateTime(
    card.getByRole('button', { name: 'Fell asleep at' }),
    new Date(Date.now() - minutes * 60_000),
  );
}
