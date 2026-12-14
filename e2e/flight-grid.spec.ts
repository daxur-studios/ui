import { expect, test, type Page } from '@playwright/test';

const row = (p: Page, id: string) => p.locator('[data-occurrence="' + id + '"]');
const bar = (p: Page, id: string) => p.locator('button[data-id="' + id + '"]');
const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true });
const filter = (p: Page) => p.getByLabel('Filter timeline');
const pick = (p: Page, id: string) => row(p, id).getByRole('checkbox');
const selection = (p: Page) => button(p, 'Clear selection');

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1360, height: 900 });
});

test('same selection, exact crew, filters and hidden group protection in both directions', async ({
  page,
}) => {
  await page.goto('/gantt?lens=Tasks');
  await filter(page).fill('LHR');
  await bar(page, 'DX 105').press('Control+Space');
  await button(page, 'Grid').click();
  await expect(pick(page, 'DX 105')).toBeChecked();
  await expect(row(page, 'DX 105')).toContainText('2 open');
  await expect(row(page, 'DX 105')).toContainText('Sam Dale');
  await expect(row(page, 'DX 105')).toContainText('08:30');
  await expect(row(page, 'DX 105')).toContainText('10:00');
  await expect(row(page, 'DX 612')).toHaveCount(0);
  await pick(page, 'DX 304').check();
  await filter(page).fill('DX 304');
  await expect(selection(page)).toContainText('2 selected · 1 hidden');
  await button(page, 'Move selected').click();
  await expect(page.locator('output')).toContainText('Blocked');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await button(page, 'Selected only').click();
  await expect(page.locator('tbody tr')).toHaveCount(2);
  await button(page, 'Move selected').click();
  await expect(page.getByRole('dialog')).toContainText('2 items');
  await page.keyboard.press('Escape');
  await button(page, 'Selected only').click();
  await button(page, 'Timeline').click();
  await expect(filter(page)).toHaveValue('DX 304');
  await expect(bar(page, 'DX 304')).toHaveAttribute('aria-pressed', 'true');
  await filter(page).clear();
  await expect(bar(page, 'DX 105')).toHaveAttribute('aria-pressed', 'true');
});
test('keyboard review, focus recovery, locate and undo share one local result', async ({
  page,
}) => {
  await page.goto('/gantt?view=grid&q=G-AX02');
  await button(page, 'Review move for DX 304').press('Enter');
  await page.getByLabel('Proposed time UTC').fill('09:35');
  await expect(row(page, 'DX 304')).toContainText('09:15');
  await button(page, 'Apply changes').press('Enter');
  await expect(row(page, 'DX 304')).toContainText('09:35');
  await expect(row(page, 'DX 304').getByRole('button', { name: /Inspect/ })).toBeFocused();
  await button(page, 'Locate DX 304 on timeline').press('Enter');
  await expect(bar(page, 'DX 304')).toBeFocused();
  await expect(bar(page, 'DX 304')).toContainText('09:35');
  await page.getByRole('button', { name: /Undo/ }).click();
  await button(page, 'Grid').click();
  await expect(row(page, 'DX 304')).toContainText('09:15');
});
test('sorting and Shift selection follow displayed order without moving the timeline anchor', async ({
  page,
}) => {
  await page.goto('/gantt?view=grid&lens=Tasks&issues=1');
  await expect(row(page, 'DX 105')).toBeVisible();
  await expect(row(page, 'DX 104')).toHaveCount(0);
  await button(page, 'Start').click();
  await expect(page.locator('th[aria-sort]')).toHaveAttribute('aria-sort', 'descending');
  const boxes = page.getByRole('checkbox');
  await boxes.first().click();
  await boxes.nth(2).click({ modifiers: ['Shift'] });
  await expect(page.locator('input:checked')).toHaveCount(3);
  await expect(selection(page)).toContainText('3 selected');
  await expect(page).toHaveURL(/desc=1/);
  const start = new URL(page.url()).searchParams.get('t');
  await button(page, 'Timeline').click();
  await expect(page.locator('button[data-id][aria-pressed=true]')).toHaveCount(3);
  await button(page, 'Grid').click();
  await expect(page.locator('th[aria-sort]')).toHaveAttribute('aria-sort', 'descending');
  expect(new URL(page.url()).searchParams.get('t')).toBe(start);
  await page.screenshot({ path: 'artifacts/gantt/grid-desktop.png' });
});
test('same flight code on different days keeps distinct selection, Find and dates', async ({
  page,
}) => {
  await page.goto('/gantt?view=grid&q=DX105');
  await pick(page, 'DX 105').check();
  await page.getByLabel('Go to date').fill('2026-12-14');
  await pick(page, '1/DX 105').check();
  await expect(selection(page)).toContainText('1 hidden');
  await button(page, 'Selected only').click();
  await expect(row(page, 'DX 105')).toContainText('Sun 13 Dec');
  await expect(row(page, '1/DX 105')).toContainText('Mon 14 Dec');
  await button(page, 'Selected only').click();
  await page.keyboard.press('Control+f');
  const find = page.getByLabel('Search all bars');
  await find.fill('DX 304');
  await find.press('Enter');
  await expect(row(page, '1/DX 304')).toHaveClass(/current/);
  await expect(find).toBeFocused();
  await find.press('Escape');
  await expect(row(page, '1/DX 304')).toHaveCount(0);
  await expect(filter(page)).toHaveValue('DX105');
  await expect(selection(page)).toContainText('2 selected');
});
test('month paging stays bounded and mobile light mode keeps actions accessible', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/gantt?view=grid&period=month&theme=light');
  await expect(page.locator('tbody tr')).toHaveCount(50);
  const pager = await page.locator('.pager').boundingBox();
  const header = await page.locator('thead').boundingBox();
  expect(pager!.y + pager!.height).toBeLessThanOrEqual(header!.y);
  await button(page, 'Next page').click();
  await expect(page.locator('.pager')).toContainText('51–100');
  await page.getByRole('checkbox').first().check();
  await expect(page.locator('.pager')).toContainText('51–100');
  await expect(page.getByRole('checkbox').first()).toBeChecked();
  await button(page, 'Previous page').click();
  await page.screenshot({ path: 'artifacts/gantt/grid-phone.png' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await filter(page).fill('DX 304');
  await page.getByRole('button', { name: 'Locate DX 304 on timeline' }).first().click();
  await expect(page.locator('button[data-id]:focus')).toHaveCount(1);
  await expect(page.getByLabel('Time scale')).toHaveValue('hours');
});
