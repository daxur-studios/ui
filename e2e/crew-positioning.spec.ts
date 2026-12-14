import { test, expect, type Page } from '@playwright/test';

const board = '/gantt?view=assignments&locations=1';
const bar = (page: Page, id: string) => page.locator('button[data-id="' + id + '"]');
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const member = (page: Page, name: string) => page.locator('button[data-person="' + name + '"]');
const flight = 'First officer/DX 105';
const benTrip = 'transfer/Ben Lee/DX 208';
const robinTrip = 'transfer/Robin Shaw/DX 105';
test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 936 });
});

test('filtered seat review distinguishes both missed connections, keeps travel provisional and restores capacity', async ({
  page,
}) => {
  await page.goto(board + '&q=Ada');
  await bar(page, 'Captain/DX 105').click();
  await button(page, 'Find cover on board').click();
  await expect(member(page, 'Noor Hill')).toBeDisabled();
  await expect(member(page, 'Noor Hill')).toHaveAccessibleName(/70m short.*DX 220/);
  await expect(member(page, 'Ana West')).toHaveAccessibleName(/80m short.*Next DX 407/);
  await expect(member(page, 'Ben Lee')).toContainText('At AMS');
  await member(page, 'Robin Shaw').click();
  await expect(bar(page, robinTrip)).toHaveAccessibleName(/LHR → AMS.*07:00–08:30.*unbooked/);
  await bar(page, robinTrip).click();
  await expect(page.getByRole('dialog')).toContainText('Travel unbooked');
  await page.keyboard.press('Escape');
  await expect(bar(page, 'draft/DX 105')).toBeVisible();
  await button(page, 'Apply assignment').click();
  await expect(bar(page, flight)).toBeFocused();
  await expect(bar(page, robinTrip)).toBeVisible();
  await page.getByLabel('Filter team').fill('Robin');
  await button(page, 'Week').click();
  await expect(bar(page, 'day/Robin Shaw/0')).toContainText('21h free');
  await button(page, '↶ Undo').click();
  await expect(bar(page, 'day/Robin Shaw/0')).toContainText('24h free');
});
test('substituting a flight for estimated travel works from the adjacent gap and the estimate', async ({
  page,
}) => {
  await page.goto(board + '&q=Ben');
  const gap = bar(page, 'gap/Ben Lee/465');
  await expect(gap).toHaveAccessibleName(/07:45–09:25/);
  await gap.press('Enter');
  const choice = page.getByRole('button', { name: /DX 105.*Replan transfer/ });
  await choice.press('Enter');
  await expect(bar(page, benTrip)).toHaveCount(0);
  await expect(page.locator('.itinerary')).toContainText('Next DX 208');
  await page.keyboard.press('Escape');
  await expect(gap).toBeFocused();
  await bar(page, benTrip).click();
  await button(page, 'Find flights instead').click();
  await choice.click();
  await button(page, 'Apply assignment').click();
  await expect(bar(page, flight)).toHaveAccessibleName(/Ben Lee.*Cleared/);
  await expect(bar(page, benTrip)).toHaveCount(0);
  await button(page, '↶ Undo').click();
  await expect(bar(page, benTrip)).toBeVisible();
});
test('location mode follows the crew into the fleet editor and proposal alternatives', async ({
  page,
}) => {
  await page.goto('/gantt?view=assignments');
  await button(page, 'Check locations').click();
  await expect(page).toHaveURL(/locations=1/);
  await page.reload();
  await button(page, 'Flights').click();
  await button(page, 'Crew').click();
  await expect(button(page, 'Check locations')).toHaveAttribute('aria-pressed', 'true');
  await bar(page, 'DX 105').click();
  await button(page, 'Change crew').click();
  const candidates = page.getByRole('group', { name: 'Candidates' });
  await expect(candidates.getByRole('button', { name: /Noor Hill/ })).toBeDisabled();
  await candidates.getByRole('button', { name: /Robin Shaw/ }).click();
  await expect(page.getByRole('dialog')).toContainText('Travel unbooked');
  await page.keyboard.press('Escape');
  await bar(page, 'DX 105').press('ArrowRight');
  const sheet = page.getByRole('dialog', { name: /Review move/ });
  await expect(sheet).toContainText('CDG → AMS');
  await expect(sheet).not.toContainText('Noor Hill');
  await sheet.getByRole('button', { name: /Ada Ross \/ Robin Shaw/ }).click();
  await expect(sheet).toContainText('07:05–08:35 UTC');
  await expect(button(page, 'Apply changes')).toBeEnabled();
  await page.keyboard.press('Escape');
  await button(page, 'Check locations').click();
  await expect(button(page, 'Review moves')).toHaveAttribute('aria-pressed', 'false');
});
test('light phone view keeps the transfer and flight visible together for a later occurrence', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(board + '&q=Robin&theme=light&t=1800');
  await bar(page, 'gap/Robin Shaw/1440').click();
  await page.getByRole('button', { name: /DX 105.*Replace Sam Dale/ }).click();
  await expect(bar(page, 'transfer/Robin Shaw/1/DX 105')).toBeInViewport();
  await expect(bar(page, 'draft/1/DX 105')).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await button(page, 'Cancel').click();
  await expect(bar(page, 'gap/Robin Shaw/1440')).toBeFocused();
});
