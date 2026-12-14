import { test, expect, type Page } from '@playwright/test';

/** Native targets remain the source of truth even for custom bar shapes. */
const action = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const bar = (page: Page, id: string) => page.locator('[data-id="' + id + '"]');
const person = (page: Page, id: string) => page.locator('[data-person="' + id + '"]');
const param = (page: Page, key: string) => new URL(page.url()).searchParams.get(key);

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1360, height: 930 });
});
test('Latch indicates real trim regions and flight type survives a change of lens', async ({
  page,
}) => {
  await page.goto('/gantt');
  const pos = bar(page, 'DX 220');
  await expect(pos).toHaveAccessibleName(/Positioning/);
  await expect(pos.locator('demo-leg-shell')).toHaveClass(/left/);
  await expect(pos.locator('[data-edge]')).toHaveCount(2);
  await expect(bar(page, 'DX 104').locator('demo-leg-shell')).not.toHaveClass(/left|right/);
  await expect(bar(page, 'DX 104').locator('[data-edge]')).toHaveCount(0);
  await action(page, 'Later').click();
  await expect(pos.locator('demo-leg-shell')).not.toHaveClass(/left/);
  await expect(pos.locator('[data-edge]')).toHaveCount(1);
  await page.getByTitle('Reset view').click();
  await action(page, 'Tasks').click();
  await expect(pos).toContainText('POS');
  await expect(pos).toContainText('All done');
  await expect(bar(page, 'DX 105')).toContainText('2 open');
  await pos.click();
  await expect(page.getByRole('dialog')).toContainText('Positioning');
});
test('find, cycle, restore lens and filter, keep foreign parameters and reject invalid positions', async ({
  page,
}) => {
  await page.goto('/gantt?z=77&t=Infinity&lens=bad&source=test');
  await expect(bar(page, 'DX 105')).toBeVisible();
  await action(page, 'Tasks').click();
  const q = page.getByLabel('Filter timeline');
  await q.fill('positioning');
  await q.press('Enter');
  await expect(bar(page, 'DX 220').locator('.current')).toBeVisible();
  await action(page, 'Next match').click();
  await expect(bar(page, 'DX 503').locator('.current')).toBeVisible();
  await expect.poll(() => param(page, 'focus')).toBe('DX 503');
  expect(param(page, 'source')).toBe('test');
  expect(param(page, 'z')).toBe('2');
  await page.reload();
  await expect(q).toHaveValue('positioning');
  await expect(action(page, 'Tasks')).toHaveAttribute('aria-pressed', 'true');
  await expect(bar(page, 'DX 503').locator('.current')).toBeVisible();
  await q.press('Shift+Enter');
  await expect(bar(page, 'DX 220').locator('.current')).toBeVisible();
});
test('crew activities share a duty rail and seven days of reserve form a single span', async ({
  page,
}) => {
  await page.goto('/gantt?view=crew');
  await expect(bar(page, 'C0001/0/Ready')).toBeVisible();
  await expect(page.locator('[data-comparison="C0001/0/Taxi to LHR"]')).toBeVisible();
  await bar(page, 'C0002/0/DX 220').click();
  await expect(page.getByRole('dialog')).toContainText('Duty 05:30 – 12:47');
  await action(page, 'Close').click();
  await bar(page, 'C0004/0/standby').click();
  await expect(page.getByRole('dialog')).toContainText('7 days');
  await action(page, 'Show week').click();
  await expect(bar(page, 'C0004/0/standby')).toHaveCount(1);
  await expect(bar(page, 'C0001/0/duty')).toBeVisible();
  await expect(bar(page, 'C0005/-7/standby')).toHaveCount(0);
  await bar(page, 'C0001/1/duty').click();
  await expect(bar(page, 'C0001/1/DX 104')).toBeVisible();
});
test('virtual roster restores the last crew member from a URL, resets and wraps results', async ({
  page,
}) => {
  await page.goto('/gantt');
  await action(page, 'Crewing').click();
  await action(page, 'Sample roster').click();
  const q = page.getByLabel('Find crew');
  await q.fill('C5000');
  await q.press('Enter');
  await expect(person(page, 'C5000')).toHaveClass(/match/);
  await expect(page.locator('[data-id^="C5000/"]').first()).toBeVisible();
  await expect.poll(() => param(page, 'focus')).toBe('C5000');
  await page.reload();
  await expect(person(page, 'C5000')).toHaveClass(/match/);
  await expect(q).toHaveValue('C5000');
  await action(page, 'Next day').click();
  await action(page, 'Reset view').click();
  await expect(person(page, 'C0001')).toBeVisible();
  await expect(bar(page, 'C0001/0/Taxi to LHR')).toBeVisible();
  await q.fill('no such person');
  await expect(action(page, 'Next match')).toBeDisabled();
  await q.fill('DX 105');
  await action(page, 'Previous match').click();
  await expect(page.locator('.member.match')).not.toHaveAttribute('data-person', 'C0001');
  await action(page, 'Next match').click();
  await expect(person(page, 'C0001')).toHaveClass(/match/);
});
test('large scroll jumps recenter in both directions with bounded activity DOM', async ({
  page,
}) => {
  await page.goto('/gantt?view=crew');
  const scroll = page.getByRole('region', { name: 'Timeline' });
  await expect(person(page, 'C0001')).toBeVisible();
  for (const [index, offset] of [5000, 1, 3333, 2048, 5000, 1].entries()) {
    const left = index < 3 ? 31000 : 1768;
    await scroll.evaluate((el, [row, x]) => el.scrollTo(x, (row - 1) * 80), [offset, left]);
    await expect(person(page, 'C' + String(offset).padStart(4, '0'))).toBeVisible();
    await expect.poll(() => scroll.evaluate((el) => el.scrollLeft)).toBe(16384);
    expect(await page.locator('.member').count()).toBeLessThan(12);
    expect(await page.locator('.bar').count()).toBeLessThan(75);
  }
  await expect(bar(page, 'C0001/0/Taxi to LHR')).toBeVisible();
});
test('narrow roster can locate a distant person and return to the fleet', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/gantt?view=crew&row=C4990&t=-1440&theme=light');
  await expect(person(page, 'C4990')).toBeVisible();
  await page.getByLabel('Find crew').fill('C0002');
  await action(page, 'Next match').click();
  await expect(person(page, 'C0002')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await action(page, 'Flights').click();
  await expect(bar(page, 'DX 104')).toBeVisible();
  await expect.poll(() => param(page, 'view')).toBeNull();
});

test('jump to a UTC day, reload the crew view and drill into the same date', async ({ page }) => {
  await page.goto('/gantt?view=crew');
  const day = page.getByLabel('Go to date');
  await day.fill('2027-01-01');
  await expect(day).toHaveValue('2027-01-01');
  await expect.poll(() => param(page, 't')).toBe(String(19 * 1440 + 300));
  await page.reload();
  await expect(day).toHaveValue('2027-01-01');
  await action(page, 'Week').click();
  await expect(day).toHaveValue('2027-01-01');
  await action(page, 'Flights').click();
  await day.fill('2026-12-12');
  await expect(bar(page, '-1/DX 105')).toBeVisible();
});

test('a link restores a folded flight group, date, filter and tracking options', async ({
  page,
}) => {
  await page.goto('/gantt');
  await action(page, 'Tracking').click();
  await action(page, 'Delta').click();
  await action(page, 'Late only').click();
  await page.getByLabel('Row order').selectOption('grouped');
  await action(page, 'Collapse A321').click();
  await page.getByLabel('Filter timeline').fill('DX');
  await page.getByLabel('Go to date').fill('2026-12-15');
  await expect.poll(() => param(page, 't')).toBe(String(2 * 1440 + 360));
  await page.reload();
  await expect(action(page, 'Delta')).toHaveAttribute('aria-pressed', 'true');
  await expect(action(page, 'Late only')).toHaveAttribute('aria-pressed', 'true');
  await expect(action(page, 'Expand A321')).toBeVisible();
  await expect(page.getByLabel('Filter timeline')).toHaveValue('DX');
  await expect(bar(page, '2/DX 105')).toBeVisible();
  await expect(bar(page, '2/DX 304')).toHaveCount(0);
});
