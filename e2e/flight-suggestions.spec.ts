import { expect, test, type Page } from '@playwright/test';

const leg = (page: Page, code: string) => page.locator('button[data-id="' + code + '"]');
const sheet = (page: Page) => page.locator('dialog[open]');
const action = (page: Page, name: string | RegExp) => sheet(page).getByRole('button', { name });
const time = (page: Page) => sheet(page).getByLabel('Proposed time UTC');
const list = (page: Page) => sheet(page).getByRole('region', { name: 'Ranked schedules' });
const plan = (page: Page, branch: string) =>
  sheet(page).getByRole('region', { name: 'Plan ' + branch });

test('compare two ranked aircraft for a round trip, apply the shorter ferry plan, undo once', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 936 });
  await page.goto('/gantt?continuity=1&q=G-AX02&t=480');
  const flight = leg(page, 'DX 304');
  await flight.press('ArrowRight');
  await time(page).fill('11:30');
  await action(page, /Include DX 305/).click();
  await action(page, 'Find alternatives').click();
  await expect(list(page)).toBeFocused();
  await expect(list(page)).toContainText('Crew travel unchecked');
  await expect(action(page, 'Apply changes')).toHaveCount(0);
  await expect(action(page, /1 · G-AX02 · 11:30/)).toContainText('Ferry 80 min · Seat swaps 0');
  const longer = action(page, /G-AX04 · 11:30/);
  await expect(longer).toContainText('Ferry 250 min · Seat swaps 4');
  await page.screenshot({ path: 'artifacts/gantt/ranked-desktop.png' });
  await longer.click();
  await expect(plan(page, 'B')).toContainText('Added ferry · 250 min');
  await expect(plan(page, 'A')).toContainText('Added ferry · 0 min');
  await expect(plan(page, 'B')).toContainText('13:42');
  await action(page, 'Back to alternatives').click();
  await action(page, /1 · G-AX02 · 11:30/).click();
  await expect(plan(page, 'B')).toContainText('Added ferry · 80 min');
  await expect(plan(page, 'A')).toContainText('Existing gap remains');
  await expect(flight).toHaveAccessibleName(/09:15.*G-AX02/);
  await action(page, 'Apply plan B').click();
  await expect(flight).toHaveAccessibleName(/11:30.*G-AX02/);
  await expect(leg(page, 'DX 305')).toHaveAccessibleName(/13:42.*G-AX02/);
  await page.getByRole('button', { name: /Undo/ }).click();
  await expect(flight).toHaveAccessibleName(/09:15.*G-AX02/);
  await expect(leg(page, 'DX 305')).toHaveAccessibleName(/11:27/);
});

test('keyboard preview on mobile, location checks and stale results', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/gantt?continuity=1&locations=1&q=DX220&t=360&theme=light');
  await leg(page, 'DX 220').press('ArrowRight');
  await time(page).fill('06:30');
  await action(page, 'Find alternatives').press('Enter');
  await expect(list(page)).toContainText('3 options');
  await expect(list(page)).toBeFocused();
  await page.screenshot({ path: 'artifacts/gantt/ranked-mobile.png' });
  expect(await list(page).evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await page.keyboard.press('Tab');
  await expect(action(page, /1 · G-AX02 · 06:30/)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(plan(page, 'B')).toContainText('Kai Wells / Robin Shaw');
  await expect(plan(page, 'B')).toContainText('Lea King / Gus Bell');
  await expect(plan(page, 'A')).toContainText('Noor Hill');
  await action(page, 'Back to alternatives').click();
  await time(page).fill('07:00');
  await expect(list(page)).toHaveCount(0);
  await action(page, 'Find alternatives').click();
  await expect(list(page)).toContainText('1 option');
  await sheet(page).getByText('Simulate a schedule update').click();
  await action(page, /Another planner moves/).click();
  await expect(list(page)).toHaveCount(0);
  await action(page, 'Review latest').click();
  await expect(list(page)).toHaveCount(0);
  await expect(time(page)).toHaveValue('07:00');
  await action(page, 'Cancel').click();
  await expect(leg(page, 'DX 220')).toHaveAccessibleName(/06:55/);
});

test('no viable option is explicit and an edited B cannot be overwritten', async ({ page }) => {
  await page.goto('/gantt?continuity=1&locations=1&t=270');
  await leg(page, 'DX 220').press('ArrowRight');
  await time(page).fill('08:30');
  await action(page, 'Find alternatives').click();
  await expect(list(page)).toContainText('No other clear schedule');
  await action(page, 'Close alternatives').click();
  await time(page).fill('07:00');
  await action(page, 'Find alternatives').click();
  await action(page, /1 · G-AX02 · 07:00/).click();
  await action(page, 'Remove ferry').click();
  await expect(action(page, 'Back to alternatives')).toHaveCount(0);
  await action(page, 'Edit A').click();
  await expect(action(page, 'Find alternatives')).toHaveCount(0);
  await expect(plan(page, 'B')).toContainText('Added ferry · 0 min');
  await action(page, 'Cancel').click();
  await expect(leg(page, 'DX 220')).toHaveAccessibleName(/06:50/);
});
