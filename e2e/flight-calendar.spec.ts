import { expect, test, type Page } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const dialog = (page: Page) => page.getByRole('dialog');
const row = (page: Page) => page.locator('article[data-aircraft="G-AX02"]');
const flight = (page: Page) => page.locator('button[data-id="DX 304"]');
const undo = (page: Page) => page.getByRole('button', { name: /Undo/ });
async function morning(page: Page) {
  await button(page, 'Calendar').click();
  await button(page, '08:00 – 10:00').click();
  await button(page, 'Show in planner').click();
}

test.beforeEach(async ({ page }) => page.setViewportSize({ width: 1440, height: 936 }));

test('calendar and dated snapshot leave the schedule unchanged until reviewed, then require refresh', async ({
  page,
}) => {
  await page.goto('/gantt?q=G-AX02');
  await expect(flight(page)).toContainText('09:15');
  await morning(page);
  await expect(undo(page)).toBeDisabled();
  await expect(button(page, 'Review moves')).toHaveAttribute('aria-pressed', 'true');
  await expect(flight(page)).toContainText('09:15');
  await button(page, 'Capacity').click();
  await expect(dialog(page)).toContainText('2026-12-13 · 08:00 – 10:00 UTC');
  await expect(dialog(page)).toContainText(/Generated .* UTC · v0/);
  await expect(row(page)).toContainText('20 min unbooked');
  await expect(row(page)).toContainText('10 min longest');
  await expect(row(page)).toContainText('Wash · 08:20–09:05');
  await expect(row(page)).toContainText('08:10–08:20 · 10 min');
  await expect(row(page)).toContainText('09:05–09:15 · 10 min');
  await page.screenshot({ path: 'artifacts/gantt/capacity.png' });
  await button(page, 'Show G-AX02 in planner').click();
  await expect(undo(page)).toBeDisabled();
  await button(page, 'Grid').click();
  await expect(page.locator('tbody tr')).toHaveCount(2);
  await button(page, 'Review move for DX 304').click();
  await page.getByLabel('Proposed time UTC').fill('09:35');
  await expect(page.locator('tr[data-occurrence="DX 304"]')).toContainText('09:15');
  await button(page, 'Apply changes').click();
  await expect(page.locator('tr[data-occurrence="DX 304"]')).toContainText('09:35');
  await button(page, 'Capacity').click();
  await expect(dialog(page).getByRole('alert')).toContainText('Schedule changed to v1');
  await expect(row(page)).toContainText('10 min longest');
  await expect(button(page, 'Show G-AX02 in planner')).toBeDisabled();
  await button(page, 'Refresh report').click();
  await expect(dialog(page).getByRole('alert')).toHaveCount(0);
  await expect(row(page)).toContainText('30 min longest');
  await expect(row(page)).toContainText('40 min unbooked');
  await button(page, 'Show G-AX02 in planner').click();
  await expect(flight(page)).toContainText('09:35');
  await expect(page.getByLabel('Filter timeline')).toHaveValue('G-AX02');
  await undo(page).click();
  await expect(flight(page)).toContainText('09:15');
});
test('partial filters retain the other bookings, closures and standby rules', async ({ page }) => {
  await page.goto('/gantt?from=480&until=600&q=DX304');
  await button(page, 'Capacity').click();
  await expect(dialog(page)).toContainText('1 matching booking');
  await expect(row(page)).toContainText('55 min booked');
  await expect(row(page)).toContainText('45 min closed');
  await page.keyboard.press('Escape');
  await page.getByLabel('Filter timeline').fill('SB 03');
  await button(page, 'Capacity').click();
  await expect(page.locator('article[data-aircraft="G-AX03"]')).toContainText('2 h booked');
  await expect(page.locator('article[data-aircraft="G-AX03"]')).not.toContainText('in conflict');
  await page.keyboard.press('Escape');
  await page.getByLabel('Filter timeline').fill('Nobody');
  await button(page, 'Capacity').click();
  await expect(dialog(page)).toContainText('No aircraft');
  await expect(dialog(page).locator('article')).toHaveCount(0);
});
test('two whole dates persist across reload, panning and sorting with independent occurrences', async ({
  page,
}) => {
  await page.goto('/gantt?view=grid&q=G-AX02');
  await button(page, 'Calendar').press('Enter');
  await dialog(page).getByLabel('To date', { exact: true }).fill('2026-12-14');
  await button(page, 'Show in planner').press('Enter');
  await expect(page.locator('tbody tr')).toHaveCount(6);
  await button(page, 'End').click();
  await expect(page).toHaveURL(/until=2880/);
  await page.reload();
  await expect(page.locator('tbody tr')).toHaveCount(6);
  await button(page, 'Timeline').click();
  await button(page, 'Later').click();
  await button(page, 'Grid').click();
  await expect(page.locator('tbody tr')).toHaveCount(6);
  await button(page, 'Capacity').click();
  await expect(row(page)).toContainText('8 h booked');
  await expect(row(page)).toContainText('1 h 30 min closed');
  await expect(dialog(page)).toContainText('38 h 30 min');
  await page.keyboard.press('Escape');
  await button(page, 'Clear range').click();
  await expect(page).not.toHaveURL(/until=/);
  await expect(page.getByLabel('Go to date')).toBeVisible();
  await expect(undo(page)).toBeDisabled();
});
test('invalid range, cancellation and mobile keyboard navigation preserve filters and selection', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/gantt?view=grid&q=G-AX02&theme=light&t=480&from=0&until=1000000000');
  await expect(button(page, 'Clear range')).toHaveCount(0);
  await page.getByRole('checkbox', { name: /Select DX 304/ }).check();
  await button(page, 'Calendar').press('Enter');
  await dialog(page).getByLabel('To date', { exact: true }).fill('2027-03-14');
  await expect(button(page, 'Show in planner')).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(button(page, 'Calendar')).toBeFocused();
  await morning(page);
  await expect(page.locator('input:checked')).toHaveCount(1);
  await button(page, 'Capacity').press('Enter');
  await expect(row(page)).toContainText('20 min unbooked');
  await expect.poll(() => dialog(page).evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0);
  await expect(page.evaluate(() => document.documentElement.scrollWidth)).resolves.toBe(390);
  await page.screenshot({ path: 'artifacts/gantt/capacity-mobile.png' });
  await page.keyboard.press('Escape');
  await expect(button(page, 'Capacity')).toBeFocused();
  await expect(undo(page)).toBeDisabled();
});

test('exact overnight window restores with its filter and clips the following morning', async ({
  page,
}) => {
  await page.goto('/gantt?view=grid&q=G-AX02');
  await button(page, 'Calendar').click();
  await dialog(page).getByRole('checkbox').uncheck();
  await dialog(page).getByLabel('To date', { exact: true }).fill('2026-12-14');
  await dialog(page).getByLabel('From time').fill('23:50');
  await dialog(page).getByLabel('Until time').fill('07:00');
  await button(page, 'Show in planner').click();
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await button(page, 'Saved views').click();
  await page.getByLabel('View name').fill('Overnight');
  await button(page, 'Save view').click();
  await expect(button(page, 'Load Overnight')).toBeVisible();
  await page.keyboard.press('Escape');
  await button(page, 'Clear range').click();
  await page.getByLabel('Filter timeline').clear();
  await button(page, 'Saved views').click();
  await button(page, 'Load Overnight').click();
  await expect(page.locator('tbody tr')).toHaveCount(1);
  await expect(page.locator('tbody tr')).toContainText('Mon 14 Dec');
  await button(page, 'Capacity').click();
  await expect(row(page)).toContainText('10 min booked');
  await expect(row(page)).toContainText('7 h longest');
  await expect(dialog(page)).toContainText('2026-12-13 · 23:50 – 2026-12-14 · 07:00 UTC');
});
