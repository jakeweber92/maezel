import { expect, Locator, Page } from '@playwright/test';
import { readTimeButton, timeButton } from './add-sheet';
import { pickDateTime, tapPickerDone, turnWheelTo } from './wheels';

/** The elapsed time on a stopwatch ring, e.g. "12:03". */
export const STOPWATCH_TIME = /^\d+:\d\d$/;

/**
 * Moves a running stopwatch's start back `minutesAgo` minutes ("we actually started 5 minutes
 * ago"), so the feed has real minutes to save: picks the start on the Started wheels, and the time
 * follows (the paused time stays). Returns the time Started then shows, as the timeline writes it
 * (e.g. "1:40 PM").
 */
export async function moveStartBack(card: Locator, minutesAgo: number): Promise<string> {
  const startedAtMs: number = Date.now() - minutesAgo * 60_000;
  await pickDateTime(timeButton(card, 'Started'), new Date(startedAtMs));
  // The wheels pick whole minutes, so if a minute ticks over between picking and checking, the
  // stopwatch reads one minute more (as in savedFeedLine).
  await expect(
    card.getByText(new RegExp(`^(${minutesAgo}|${minutesAgo + 1}):\\d\\d$`)),
  ).toBeVisible();
  return readTimeButton(timeButton(card, 'Started'));
}

/**
 * The saved feed line for a stopwatch moved back `minutes` minutes. The stopwatch then read
 * `minutes`:00 to `minutes`:59, and the saved feed is that time rounded to the nearest minute:
 * `minutes` or one more.
 */
export function savedFeedLine(page: Page, childName: string, minutes: number): Locator {
  return page.getByText(new RegExp(`^${childName}: Breastfed (${minutes}|${minutes + 1}) min$`));
}

/** Taps a stopwatch's time and picks `minutes` on the "How long" wheel. */
export async function pickStopwatchMinutes(card: Locator, minutes: number): Promise<void> {
  await card.getByRole('button', { name: 'Time in minutes' }).click();
  await turnWheelTo(card.page(), 'How long', `${minutes} min`);
  await tapPickerDone(card.page());
}
