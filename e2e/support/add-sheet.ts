import { expect, Locator, Page } from '@playwright/test';

/**
 * The "+ Add" sheet (open or not). Ionic's ion-modal puts the dialog role and its name
 * inside its shadow DOM, while the sheet's content sits outside it, so the sheet is the ion-modal
 * that holds that dialog. It's hidden once the sheet closes.
 */
export function getAddSheet(page: Page): Locator {
  return page.locator('ion-modal', {
    has: page.getByRole('dialog', { name: 'Add', exact: true }),
  });
}

/** Opens the "+ Add" sheet on a tab and returns the sheet. */
export async function openAddSheet(
  page: Page,
  tab: 'Bottle' | 'Breast' | 'Diaper' | 'Note' | 'Sleep',
): Promise<Locator> {
  await page.getByRole('button', { name: '+ Add' }).click();
  const sheet: Locator = getAddSheet(page);
  await selectTab(sheet, tab);
  return sheet;
}

/**
 * Taps a tab in the sheet (e.g. "Breast") and waits until it's selected.
 * Ionic's segment button takes the tap on its outer ion-segment-button, not on the inner element
 * that has the tab role, so the tap goes to the ion-segment-button that holds the tab.
 */
export async function selectTab(sheet: Locator, name: string): Promise<void> {
  const tab: Locator = sheet.page().getByRole('tab', { name, exact: true });
  const segmentButton: Locator = sheet.locator('ion-segment-button', { has: tab });
  await segmentButton.click();
  await expect(segmentButton.getByRole('tab')).toHaveAttribute('aria-selected', 'true');
}

/** Closes the open sheet with its × and waits for it to close. */
export async function closeSheet(sheet: Locator): Promise<void> {
  await sheet.getByRole('button', { name: 'Close' }).click();
  await expect(sheet).toBeHidden();
}

/** Taps a timeline line (e.g. "Baby A: 3 oz formula"), which opens the sheet to edit its entries. */
export async function openEditSheet(page: Page, line: Locator): Promise<Locator> {
  await line.click();
  const sheet: Locator = getAddSheet(page);
  await expect(sheet.getByText(/^Edit /)).toBeVisible();
  return sheet;
}

/** One baby's card inside the sheet (named after the baby, e.g. "Baby A"). */
export function childCard(sheet: Locator, childName: string): Locator {
  return sheet.getByRole('group', { name: childName });
}

/**
 * The text box showing this placeholder, e.g. the note. Ionic's ion-textarea wrapper carries the
 * placeholder too, and while the keyboard opens Ionic briefly adds a copy of the box (class
 * "cloned-input"), so this takes only the box that's typed in.
 */
export function textBoxWithPlaceholder(sheet: Locator, placeholder: string): Locator {
  return sheet
    .getByRole('textbox')
    .and(sheet.getByPlaceholder(placeholder))
    .and(sheet.locator(':not(.cloned-input)'));
}

/**
 * The text box with this label, e.g. "Name for A" or "Current password". While the keyboard opens
 * Ionic briefly adds a copy of the box (class "cloned-input"), so this takes only the box that's
 * typed in.
 */
export function textBoxWithLabel(scope: Locator, label: string): Locator {
  return scope
    .getByRole('textbox', { name: label, exact: true })
    .and(scope.locator(':not(.cloned-input)'));
}

/**
 * Turns on a baby's include switch ("Include in this feed", "Include in this change" or "Include in
 * this sleep"); every baby
 * starts switched off. Ionic's toggle shows the change a frame after the tap, too late for
 * Playwright's check(), so this taps it and waits until it reads as on.
 */
export async function includeBaby(
  card: Locator,
  switchName: 'Include in this feed' | 'Include in this change' | 'Include in this sleep',
): Promise<void> {
  const includeSwitch: Locator = card.getByRole('switch', { name: switchName });
  await includeSwitch.click();
  await expect(includeSwitch).toBeChecked();
}

/** A time button (e.g. "Started" or "Time"), which reads like "1:40 PM ▾" and opens time wheels. */
export function timeButton(scope: Locator, title: string): Locator {
  return scope.getByRole('button', { name: title, exact: true });
}

/**
 * The time of day a time button shows, as the timeline writes it (e.g. "1:40 PM"): without the ▾
 * that says it opens a picker, and without "Yesterday" (the timeline says that in its day heading).
 */
export async function readTimeButton(button: Locator): Promise<string> {
  const text: string = (await button.textContent()) ?? '';
  return text.replace('▾', '').replace('Yesterday', '').trim();
}

/**
 * Matches a time button showing one of `timeTexts` (e.g. "1:40 PM"), as "1:40 PM ▾", or as
 * "Yesterday 1:40 PM ▾" just after midnight.
 */
export function showsTime(...timeTexts: string[]): RegExp {
  const escaped: string[] = timeTexts.map((timeText: string) =>
    timeText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
  );
  return new RegExp(`^\\s*(Yesterday )?(${escaped.join('|')})\\s*▾\\s*$`);
}
