import { expect, Download, Locator, Page, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import {
  resetEntriesAndNames,
  saveBottle,
  saveDiaperChange,
  saveFinishedBreastfeed,
  saveSleeps,
} from './support/local-database';
import { PARENT_A, signIn } from './support/parents';
import { tapPickerDone, turnWheelTo } from './support/wheels';

test.beforeEach(async () => {
  await resetEntriesAndNames();
});

/** How many hours ago it was at this time `daysAgo` days ago (0 is today), local time. */
function getHoursAgo(daysAgo: number, hours: number, minutes: number): number {
  const time: Date = new Date();
  time.setDate(time.getDate() - daysAgo);
  time.setHours(hours, minutes, 0, 0);
  return (Date.now() - time.getTime()) / 3600000;
}

/** "Friday, Dec 25" for `daysAgo` days ago, the way the phone writes it. */
async function getDayLabel(page: Page, daysAgo: number): Promise<string> {
  return page.evaluate((days: number): string => {
    const day: Date = new Date();
    day.setDate(day.getDate() - days);
    return day.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
  }, daysAgo);
}

/** Taps the chart button on Home, and waits for the Analytics page. */
async function openAnalytics(page: Page): Promise<void> {
  await page.getByRole('link', { name: 'Analytics' }).click();
  await expect(page.getByRole('heading', { name: 'Feeds', exact: true })).toBeVisible();
}

/** One day's line under a chart, e.g. Feeds today: "Friday, Dec 25  2". */
async function getDayLine(page: Page, heading: string, daysAgo: number): Promise<Locator> {
  return page
    .getByRole('list', { name: `${heading} by day` })
    .getByRole('listitem')
    .filter({ hasText: await getDayLabel(page, daysAgo) });
}

test('the chart button opens Analytics, with each total day by day for each baby', async ({
  page,
}) => {
  await saveBottle(1, 3, 'formula', 0.1);
  await saveBottle(1, 2, 'formula', 0.2);
  await saveDiaperChange(1, 'both', 0.15);
  await saveBottle(1, 4, 'formula', getHoursAgo(1, 12, 0));
  await saveFinishedBreastfeed(1, getHoursAgo(1, 14, 0), 20);
  await signIn(page, PARENT_A);
  await openAnalytics(page);

  await expect(page.getByRole('checkbox', { name: 'Baby A' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await expect(page.getByRole('checkbox', { name: 'Baby B' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await expectDayValue(page, 'Feeds', 0, '2', 'Baby A');
  await expectDayValue(page, 'Feeds', 1, '2', 'Baby A');
  await expectDayValue(page, 'Feeds', 2, '0', 'Baby A');
  await expectDayValue(page, 'Bottle ounces', 0, '5 oz', 'Baby A');
  await expectDayValue(page, 'Bottle ounces', 1, '4 oz', 'Baby A');
  await expectDayValue(page, 'Breastfeed minutes', 1, '20m', 'Baby A');
  await expectDayValue(page, 'Wet diapers', 0, '1', 'Baby A');
  await expectDayValue(page, 'Dirty diapers', 0, '1', 'Baby A');
  await expect(page.getByRole('list', { name: 'Feeds by day' }).getByRole('listitem')).toHaveCount(
    7,
  );
});

test("every baby shows side by side, and turning a baby's chip off hides their numbers", async ({
  page,
}) => {
  await saveBottle(1, 3, 'formula', 0.1);
  await saveBottle(2, 2, 'breast_milk', 0.1);
  await saveBottle(2, 2, 'breast_milk', 0.2);
  await signIn(page, PARENT_A);
  await openAnalytics(page);
  await expectDayValue(page, 'Feeds', 0, '1', 'Baby A');
  await expectDayValue(page, 'Feeds', 0, '2', 'Baby B');
  await expectDayValue(page, 'Bottle ounces', 0, '4 oz', 'Baby B');

  await page.getByRole('checkbox', { name: 'Baby A' }).click();
  await expect(page.getByRole('checkbox', { name: 'Baby A' })).toHaveAttribute(
    'aria-checked',
    'false',
  );
  await expect(
    (await getDayLine(page, 'Feeds', 0)).getByText('Baby A 1', { exact: true }),
  ).toHaveCount(0);
  await expectDayValue(page, 'Feeds', 0, '2', 'Baby B');
});

test('a sleep across midnight counts on each day', async ({ page }) => {
  await saveSleeps([1], getHoursAgo(1, 23, 0), getHoursAgo(0, 0, 30));
  await signIn(page, PARENT_A);
  await openAnalytics(page);

  await expectDayValue(page, 'Sleep', 1, '1h 0m', 'Baby A');
  await expectDayValue(page, 'Sleep', 0, '30m', 'Baby A');
});

test('To picks the last day shown', async ({ page }) => {
  await saveBottle(1, 3, 'formula', 0.1);
  await saveBottle(1, 4, 'formula', getHoursAgo(1, 12, 0));
  await signIn(page, PARENT_A);
  await openAnalytics(page);

  const yesterday: Date = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  await page.getByRole('button', { name: 'To', exact: true }).click();
  await turnWheelTo(
    page,
    'Select a month',
    yesterday.toLocaleDateString('en-US', { month: 'long' }),
  );
  await turnWheelTo(page, 'Select a day', `${yesterday.getDate()}`);
  await tapPickerDone(page);

  await expect(page.getByRole('button', { name: 'To', exact: true })).toHaveText(/Yesterday/);
  await expect(await getDayLine(page, 'Feeds', 0)).toHaveCount(0);
  await expectDayValue(page, 'Feeds', 1, '1', 'Baby A');
  await expect(page.getByRole('list', { name: 'Feeds by day' }).getByRole('listitem')).toHaveCount(
    6,
  );
});

test('Export gives a CSV with a row per baby per day, every total in it', async ({ page }) => {
  await saveBottle(1, 3, 'formula', 0.1);
  await saveBottle(2, 2, 'breast_milk', 0.1);
  await signIn(page, PARENT_A);
  await openAnalytics(page);

  const downloadPromise: Promise<Download> = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export' }).click();
  const download: Download = await downloadPromise;

  expect(download.suggestedFilename()).toMatch(
    /^maezel-\d{4}-\d{2}-\d{2}-to-\d{4}-\d{2}-\d{2}\.csv$/,
  );
  const csv: string = await readFile(await download.path(), 'utf8');
  const lines: string[] = csv.replace(/^﻿/, '').trim().split('\r\n');
  expect(lines[0]).toBe(
    '"Date","Baby","Feeds","Sleep (minutes)","Wet diapers","Dirty diapers","Bottle (oz)","Breastfeed (minutes)"',
  );
  expect(lines).toHaveLength(1 + 2 * 7);
  const today: string = new Date(Date.now() - 6 * 60_000).toLocaleDateString('sv-SE');
  expect(lines).toContain(`"${today}","Baby A","1","0","0","0","3","0"`);
  expect(lines).toContain(`"${today}","Baby B","1","0","0","0","2","0"`);
});

/** The day's line under this chart shows exactly `valueText` for the baby, e.g. Feeds today "2". */
async function expectDayValue(
  page: Page,
  heading: string,
  daysAgo: number,
  valueText: string,
  babyName: string,
): Promise<void> {
  const line: Locator = await getDayLine(page, heading, daysAgo);
  await expect(line.getByText(`${babyName} ${valueText}`, { exact: true })).toBeVisible();
}
