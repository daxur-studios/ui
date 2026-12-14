import { test, expect, type Page } from '@playwright/test';

const flight = (page: Page, code: string) => page.locator('button[data-id="' + code + '"]');
const toggle = (page: Page) => page.getByRole('button', { name: 'Check continuity' });
const review = (page: Page) => page.getByRole('dialog', { name: 'Review move' });
const apply = (page: Page) => review(page).getByRole('button', { name: 'Apply changes' });
const aircraft = (page: Page) => review(page).getByLabel('Aircraft for DX 304');
const preview = (page: Page) => page.locator('dialog[open] demo-ferry-preview');

test('opt-in overnight ferry is unbooked and independent of handling and filtering', async ({
  page,
}) => {
  await page.goto('/gantt?t=180&q=G-AX01');
  const first = flight(page, 'DX 104');
  await expect(first).not.toHaveAccessibleName(/Aircraft gap/);
  await toggle(page).click();
  await expect(first).toHaveAccessibleName(/Aircraft gap.*BCN → LHR.*unbooked/);
  await expect(page.locator('ui-gantt .comparison line')).toHaveCount(1);
  await expect(page.locator('ui-gantt path.attention').first()).toBeVisible();
  await expect(page).toHaveURL(/continuity=1/);
  await page.reload();
  await page.getByLabel('Filter timeline').fill('DX 104');
  await first.click();
  await expect(preview(page)).toContainText('Sat 12 Dec');
  await expect(preview(page)).toContainText('Sun 13 Dec · 03:50–06:00 UTC');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Grid', exact: true }).click();
  await expect(page.locator('tr[data-occurrence="DX 104"]')).toContainText(
    'Aircraft gap · BCN → LHR',
  );
  await page.getByRole('button', { name: 'Timeline', exact: true }).click();
  await toggle(page).click();
  await expect(page.locator('ui-gantt .comparison')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Review moves' })).toBeEnabled();
  await expect(page.getByRole('button', { name: /Undo/ })).toBeDisabled();
});

test('real drag checks the vacated and destination aircraft before and after drop', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 936 });
  await page.goto('/gantt?continuity=1');
  const out = flight(page, 'DX 304'),
    target = flight(page, 'DX 503');
  await out.hover();
  const a = (await out.boundingBox())!,
    b = (await target.boundingBox())!;
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 54, b.y + b.height / 2, { steps: 10 });
  await expect(page.locator('output')).toContainText('Missing flight DUB → LHR');
  await page.mouse.up();
  await expect(preview(page)).toHaveCount(3);
  await expect(preview(page).first()).toContainText('27 min between flights');
  await expect(preview(page).filter({ hasText: 'LHR → CDG' })).toContainText('09:52–11:12');
  await expect(preview(page).filter({ hasText: 'CDG → DUB' })).toContainText('Mon 14 Dec');
  await expect(apply(page)).toBeDisabled();
  await review(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(out).toHaveAccessibleName(/09:15.*G-AX02/);
  await expect(page.getByRole('button', { name: /Undo/ })).toBeDisabled();
});

test('hidden aircraft remain checked after a crew swap, correcting the draft allows apply and undo', async ({
  page,
}) => {
  await page.goto('/gantt?continuity=1&q=DX%20304');
  const leg = flight(page, 'DX 304');
  await leg.press('ArrowRight');
  await review(page).getByLabel('Proposed time UTC').fill('09:45');
  await expect(aircraft(page).locator('option[value=G-AX04]')).toContainText('Route gap');
  await aircraft(page).selectOption('G-AX04');
  await review(page)
    .getByRole('button', { name: /Mia Dean \/ Kit Park/ })
    .click();
  await expect(review(page)).toContainText('Crew checks passed');
  await expect(apply(page)).toBeDisabled();
  await expect(preview(page)).toHaveCount(3);
  await review(page).getByText('Restore original crew').click();
  await aircraft(page).selectOption('G-AX02');
  await expect(review(page)).toContainText('No new route gaps');
  await apply(page).click();
  await expect(leg).toHaveAccessibleName(/09:45.*G-AX02/);
  await page.getByRole('button', { name: /Undo/ }).click();
  await expect(leg).toHaveAccessibleName(/09:15.*G-AX02/);
});

test('narrow inspector keeps both warnings distinct and the preview readable', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/gantt?q=G-AX02&handling=1&continuity=1&theme=light&t=400');
  await flight(page, 'DX 220').click();
  await expect(preview(page)).toContainText('LHR → EDI');
  expect(await preview(page).evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Check handling' }).click();
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true');
});
