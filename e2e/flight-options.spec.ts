import { test, expect, type Page } from '@playwright/test';

const leg = (page: Page, id: string) => page.locator('button[data-id="' + id + '"]');
const modal = (page: Page) => page.locator('dialog[open]');
const button = (page: Page, name: string | RegExp) => modal(page).getByRole('button', { name });
const undo = (page: Page) => page.getByRole('button', { name: /Undo/ });
const plan = (page: Page, name: string) => page.getByRole('region', { name: 'Plan ' + name });
const time = (page: Page) => modal(page).getByLabel('Proposed time UTC');

test('repair a gap before a locked departure without changing that flight, find and undo', async ({
  page,
}) => {
  await page.goto('/gantt?continuity=1&t=180');
  const anchor = leg(page, 'DX 104');
  await anchor.click();
  await button(page, 'Plan ferry').click();
  await expect(modal(page)).toContainText('03:50–06:00');
  await expect(button(page, 'Apply changes')).toBeDisabled();
  await button(page, /Assign Kai Wells \/ Robin Shaw/).click();
  await button(page, 'Apply changes').click();
  await expect(anchor).toBeFocused();
  await expect(anchor).not.toHaveAccessibleName(/Aircraft gap/);
  const ferry = leg(page, 'PF 1-1');
  await expect(ferry).toHaveAccessibleName(/03:50.*G-AX01/);
  await page.keyboard.press('Control+f');
  const search = page.getByLabel('Search all bars');
  await search.fill('PF 1-1');
  await search.press('Enter');
  await expect(ferry.locator('.current')).toBeVisible();
  await search.press('Escape');
  await ferry.click();
  await expect(modal(page)).toContainText('Kai Wells');
  await page.keyboard.press('Escape');
  await undo(page).click();
  await expect(ferry).toHaveCount(0);
  await expect(anchor).toHaveAccessibleName(/Aircraft gap/);
  await expect(undo(page)).toBeDisabled();
});

test('two independent schedules share a baseline, only chosen move and staffed ferry save and undo together', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 936 });
  await page.goto('/gantt?continuity=1&t=270');
  const flight = leg(page, 'DX 220');
  await flight.press('ArrowRight');
  await time(page).fill('06:55');
  await button(page, /Lea King \/ Gus Bell/).click();
  await button(page, /Compare schedules/).click();
  await time(page).fill('07:00');
  await button(page, /Add ferry · LHR → EDI/).click();
  await expect(button(page, 'Apply plan B')).toBeDisabled();
  await button(page, /Assign /).click();
  await expect(plan(page, 'A')).toContainText('06:55');
  await expect(plan(page, 'A')).toContainText('Added ferry · 0 min');
  await expect(plan(page, 'B')).toContainText('07:00');
  await expect(plan(page, 'B')).toContainText('Added ferry · 80 min');
  await expect(plan(page, 'B')).toContainText('Ready to apply');
  await page.screenshot({ path: 'artifacts/gantt/comparison-desktop.png' });
  await button(page, 'Edit A').click();
  await expect(time(page)).toHaveValue('06:55');
  await expect(button(page, 'Remove ferry')).toHaveCount(0);
  await modal(page).getByLabel('Aircraft for DX 220').selectOption('G-AX04');
  await expect(plan(page, 'A')).toContainText('G-AX04');
  await expect(plan(page, 'B')).toContainText('G-AX02');
  await button(page, 'Edit B').click();
  await expect(time(page)).toHaveValue('07:00');
  await expect(leg(page, 'PF 1-1')).toHaveCount(0);
  await button(page, 'Apply plan B').click();
  await expect(flight).toHaveAccessibleName(/07:00.*G-AX02/);
  await expect(flight).not.toHaveAccessibleName(/Aircraft gap/);
  await expect(leg(page, 'PF 1-1')).toHaveAccessibleName(/05:25/);
  await undo(page).click();
  await expect(flight).toHaveAccessibleName(/06:50.*G-AX02.*Aircraft gap/);
  await expect(leg(page, 'PF 1-1')).toHaveCount(0);
  await expect(undo(page)).toBeDisabled();
});

test('both branches survive a competing hold and the old ferry requires explicit replacement', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/gantt?continuity=1&t=360&theme=light&q=DX220');
  await leg(page, 'DX 220').press('ArrowRight');
  await time(page).fill('06:55');
  await button(page, /Lea King \/ Gus Bell/).click();
  await button(page, /Compare schedules/).click();
  await button(page, /Add ferry/).click();
  await button(page, /Assign /).click();
  await expect(button(page, 'Apply plan B')).toBeEnabled();
  await modal(page).getByText('Simulate a schedule update').click();
  await button(page, 'Reserve ferry slot').click();
  await expect(button(page, 'Edit A')).toBeDisabled();
  await button(page, 'Review latest').click();
  await expect(modal(page)).toContainText('Connection or slot changed');
  await expect(button(page, 'Apply plan B')).toBeDisabled();
  await button(page, 'Remove ferry').click();
  await expect(button(page, /Add ferry/)).toBeEnabled();
  await button(page, 'Edit A').click();
  await expect(time(page)).toHaveValue('06:55');
  await expect(button(page, 'Apply plan A')).toBeEnabled();
  await page.screenshot({ path: 'artifacts/gantt/comparison-mobile.png' });
  expect(
    await modal(page).evaluate((el) =>
      [el, ...el.querySelectorAll('.body,.editor,section')].every(
        (x) => x.scrollWidth <= x.clientWidth + 1,
      ),
    ),
  ).toBe(true);
  await button(page, 'Cancel').click();
  await expect(leg(page, 'DX 220')).toHaveAccessibleName(/06:50/);
  await expect(undo(page)).toBeDisabled();
});

test('crew location checks can rule out an otherwise open ferry slot', async ({ page }) => {
  await page.goto('/gantt?continuity=1&locations=1&t=180');
  await leg(page, 'DX 104').click();
  await button(page, 'Plan ferry').click();
  await expect(modal(page)).toContainText('No available crew pair');
  await expect(button(page, 'Apply changes')).toBeDisabled();
  await button(page, 'Cancel').click();
  await expect(undo(page)).toBeDisabled();
});

test('move a round trip, repair both rotations across midnight and undo all five flights', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1680, height: 936 });
  await page.goto('/gantt?continuity=1&t=540');
  const outbound = leg(page, 'DX 304');
  await outbound.press('ArrowRight');
  await time(page).fill('11:30');
  await button(page, /Include DX 305/).click();
  for (const code of ['DX 304', 'DX 305']) {
    await modal(page)
      .getByLabel('Aircraft for ' + code)
      .selectOption('G-AX04');
    await modal(page)
      .getByRole('article', { name: code })
      .getByRole('button', { name: /Mia Dean \/ Kit Park/ })
      .click();
  }
  await expect(button(page, /Add ferry/)).toHaveCount(3);
  const apply = button(page, 'Apply changes');
  for (const route of ['DUB → LHR', 'LHR → EDI', 'LHR → DUB']) {
    await button(page, 'Add ferry · ' + route).click();
    await expect(apply).toBeDisabled();
    await button(page, /Assign /).click();
  }
  await expect(modal(page)).toContainText('5 items · Ready to apply');
  await apply.click();
  await expect(outbound).toHaveAccessibleName(/11:30.*G-AX04/);
  await expect(leg(page, 'DX 305')).toHaveAccessibleName(/13:42.*G-AX04/);
  await expect(leg(page, 'PF 1-1')).toHaveAccessibleName(/09:50.*G-AX04/);
  await page.keyboard.press('Control+f');
  const search = page.getByLabel('Search all bars');
  for (const [id, row] of [
    ['PF 1-2', 'G-AX02'],
    ['PF 1-3', 'G-AX04'],
  ]) {
    await search.fill(id);
    await search.press('Enter');
    await expect(leg(page, '1/' + id)).toHaveAccessibleName(new RegExp(row + '.*Mon 14 Dec'));
  }
  await page.getByLabel('Find from date').fill('2026-12-13');
  await search.fill('DX 304');
  await search.press('Enter');
  await expect(outbound.locator('.current')).toBeVisible();
  await search.press('Escape');
  await undo(page).click();
  await expect(outbound).toHaveAccessibleName(/09:15.*G-AX02/);
  await expect(leg(page, 'DX 305')).toHaveAccessibleName(/11:27.*G-AX02/);
  await expect(leg(page, 'PF 1-1')).toHaveCount(0);
  await expect(undo(page)).toBeDisabled();
});
