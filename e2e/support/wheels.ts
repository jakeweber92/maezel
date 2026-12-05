import { expect, Locator, Page } from '@playwright/test';

/**
 * A wheel in an open picker sheet (Ionic's ion-picker-column), by its accessible name, e.g.
 * "How much", "How long" or "Select an hour". Ionic puts the slider role inside the column's shadow
 * DOM and the rows outside it, so the wheel is the ion-picker-column that holds that slider.
 */
function getWheel(page: Page, wheelName: string): Locator {
  return page.locator('ion-picker-column', {
    has: page.getByRole('slider', { name: wheelName, exact: true }),
  });
}

/** Matches a row's text: `rowText` alone, or followed by the row's detail ("20 min 3:12 PM"). */
function getRowText(rowText: string): RegExp {
  const escaped: string = rowText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^${escaped}(\\s|$)`);
}

/**
 * Turns a wheel to a row (e.g. "4 oz", "20 min" or "PM") by tapping it, and waits until the wheel
 * has settled on it, so Done picks that row.
 */
export async function turnWheelTo(page: Page, wheelName: string, rowText: string): Promise<void> {
  const wheel: Locator = getWheel(page, wheelName);
  const slider: Locator = wheel.getByRole('slider');
  const row: RegExp = getRowText(rowText);
  // Already on that row (e.g. "Today"): leave it, as a person would. Tapping it anyway can make
  // Safari's wheel drift to another row a moment later.
  if (row.test((await slider.getAttribute('aria-valuetext')) ?? '')) return;
  await wheel.getByRole('button', { name: row }).click();
  // The wheel reports the row it has settled on as its value.
  await expect(slider).toHaveAttribute('aria-valuetext', row);
}

/** Taps Done on the open picker sheet, which keeps what's on the wheels, and waits for it to close. */
export async function tapPickerDone(page: Page): Promise<void> {
  const done: Locator = page.getByRole('button', { name: 'Done', exact: true });
  await done.click();
  await expect(done).toBeHidden();
}

/**
 * Picks an amount: taps the baby's big amount (e.g. "3 oz"), turns the wheel to `amount` and taps
 * Done. `unit` is the amount's unit, "oz" for a bottle or "min" for a breastfeed.
 */
export async function pickAmount(card: Locator, amount: number, unit: 'oz' | 'min'): Promise<void> {
  // The wheel's title for each unit.
  const wheelNames: Record<'oz' | 'min', string> = { oz: 'How much', min: 'How long' };
  const amountButton: Locator = card.getByRole('button', { name: `Amount in ${unit}` });
  await amountButton.click();
  await turnWheelTo(card.page(), wheelNames[unit], `${amount} ${unit}`);
  await tapPickerDone(card.page());
  await expect(amountButton).toHaveText(new RegExp(`^${amount}\\s*${unit}\\b`));
}

/**
 * Picks a date and time on a time button (e.g. "Started") and taps Done: Ionic's date, hour, minute
 * and AM/PM wheels, turned to `date` the way the phone shows it (e.g. "Today", "9", "05", "PM").
 */
export async function pickDateTime(timeButton: Locator, date: Date): Promise<void> {
  const page: Page = timeButton.page();
  // The rows as the phone writes them, in its own locale.
  const rows: { day: string; hour: string; minute: string; dayPeriod: string } =
    await page.evaluate((dateMs: number) => {
      const picked: Date = new Date(dateMs);
      const isToday: boolean = picked.toDateString() === new Date().toDateString();
      return {
        day: isToday
          ? 'Today'
          : picked.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }),
        hour: String(picked.getHours() % 12 || 12),
        minute: String(picked.getMinutes()).padStart(2, '0'),
        dayPeriod: picked.getHours() < 12 ? 'AM' : 'PM',
      };
    }, date.getTime());
  await timeButton.click();
  // The day and AM/PM first: they decide which hours and minutes can be picked.
  await turnWheelTo(page, 'Select a date', rows.day);
  await turnWheelTo(page, 'Select a day period', rows.dayPeriod);
  await turnWheelTo(page, 'Select an hour', rows.hour);
  await turnWheelTo(page, 'Select a minute', rows.minute);
  await tapPickerDone(page);
}
