import { expect, Locator, Page } from '@playwright/test';
import { confirmInAlert } from './alerts';

/** The timeline entry holding `line` (e.g. "Baby A: 4 oz formula"): its feed line, note and who logged it. */
export function timelineEntry(page: Page, line: Locator): Locator {
  return page.getByRole('listitem').filter({ has: line });
}

/**
 * Swipes a timeline entry to the left with a finger, which shows its Delete button: touches near
 * the right edge of the row and slides to its left edge, a few steps at a time like a real swipe.
 * Sent as touch events, because Safari's swipe ignores a mouse drag.
 */
export async function swipeEntryLeft(page: Page, entry: Locator): Promise<void> {
  const entryBox: { x: number; y: number; width: number; height: number } | null =
    await entry.boundingBox();
  const viewport: { width: number; height: number } | null = page.viewportSize();
  if (!entryBox || !viewport) throw new Error('The entry is not on screen');
  const rowMiddleY: number = entryBox.y + entryBox.height / 2;
  const startX: number = viewport.width - 20;
  const endX: number = 20;
  const steps: number = 12;
  const fingerAt = (x: number): { identifier: number; clientX: number; clientY: number }[] => [
    { identifier: 1, clientX: x, clientY: rowMiddleY },
  ];
  await entry.dispatchEvent('touchstart', {
    touches: fingerAt(startX),
    targetTouches: fingerAt(startX),
    changedTouches: fingerAt(startX),
  });
  for (let step: number = 1; step <= steps; step++) {
    const x: number = startX - ((startX - endX) * step) / steps;
    await entry.dispatchEvent('touchmove', {
      touches: fingerAt(x),
      targetTouches: fingerAt(x),
      changedTouches: fingerAt(x),
    });
  }
  await entry.dispatchEvent('touchend', {
    touches: [],
    targetTouches: [],
    changedTouches: fingerAt(endX),
  });
}

/**
 * Answers the alert that asks to delete an entry, e.g. "Delete Baby A's wet diaper at 11:07 AM?"
 * for `description` "Baby A's wet diaper", after checking it says the entry goes for everyone.
 */
export async function answerDeleteEntryAlert(
  page: Page,
  description: string,
  answer: 'Delete' | 'Cancel',
  message: string = "It's removed for everyone in your household.",
): Promise<void> {
  const escapedDescription: string = description.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const question: RegExp = new RegExp(`^Delete ${escapedDescription} at \\d{1,2}:\\d{2} [AP]M\\?$`);
  await expect(page.getByRole('alertdialog', { name: question })).toContainText(message);
  await confirmInAlert(page, question, answer);
}
