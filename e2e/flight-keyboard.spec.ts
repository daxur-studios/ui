import { expect, test, type Locator, type Page } from '@playwright/test';

const bar = (page: Page, id: string) => page.locator('button[data-id="' + id + '"]');
const control = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const status = (page: Page) => page.locator('.strip output[aria-live="polite"]');
/** A missing tab stop must fail instead of cycling around the dialog indefinitely. */
const TAB_LIMIT = 15;

/** Use real keys throughout. Even locator.press would silently repair broken focus. */
async function tabTo(page: Page, target: Locator) {
  await expect(target).toBeVisible();
  for (let step = 0; step < TAB_LIMIT; step++) {
    if (await target.evaluate((el) => el === document.activeElement)) break;
    await page.keyboard.press('Tab');
  }
  await expect(target).toBeFocused();
}

async function find(page: Page, text: string, days = 0) {
  await page.keyboard.press('Control+f');
  const field = page.getByLabel('Search all bars');
  await expect(field).toBeFocused();
  await page.keyboard.type(text);
  for (let i = 0; i <= days; i++) await page.keyboard.press('Enter');
  await expect(control(page, 'Focus result')).toBeVisible();
  await expect(field).toBeFocused();
}

test('keyboard reaches an unloaded date, inspects and reassigns a flight across virtual rows', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1200, height: 740 });
  await page.goto('/gantt?review=1');
  await expect(bar(page, 'DX 105')).toBeVisible();
  const flight = bar(page, '4/DX 514');
  await expect(flight).toHaveCount(0);
  await find(page, 'DX 514', 4);
  await page.keyboard.press('Tab');
  await expect(control(page, 'Focus result')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(flight).toBeFocused();
  await expect(flight).toHaveAccessibleName(/10:45.*G-AX10.*17 Dec/);
  await expect(bar(page, '4/DX 503')).toHaveCount(0);
  await page.keyboard.press('Control+Space');
  await expect(flight).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toContainText('G-AX10');
  await page.keyboard.press('Escape');
  await expect(flight).toBeFocused();
  await page.keyboard.press('ArrowRight');
  const time = page.getByLabel('Proposed time UTC');
  await expect(time).toBeFocused();
  await expect(time).toHaveValue('10:50');
  await tabTo(page, page.getByLabel('Aircraft for DX 514'));
  await page.keyboard.press('Home');
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown');
  await expect(page.getByLabel('Aircraft for DX 514')).toHaveValue('G-AX04');
  await expect(flight).toHaveAccessibleName(/10:45.*G-AX10/);
  await tabTo(page, control(page, 'Apply changes'));
  await page.keyboard.press('Enter');
  await expect(status(page)).toContainText(/Confirmed locally.*DX 514.*G-AX04.*17 Dec.*10:50.*UTC/);
  await expect(flight).toBeFocused();
  await expect(flight).toBeInViewport({ ratio: 0.95 });
  await expect(flight).toHaveAccessibleName(/10:50.*G-AX04/);
  await expect(flight).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toContainText('G-AX04');
});

test('browses overlapping lanes, reviews a group from quick mode and cancels without a move', async ({
  page,
}) => {
  await page.goto('/gantt');
  await expect(bar(page, 'DX 105')).toBeVisible();
  await find(page, 'DX 406');
  await page.keyboard.press('Control+Enter');
  const leg = bar(page, 'DX 406');
  const reserve = bar(page, 'SB 03');
  await expect(leg).toBeFocused();
  await page.keyboard.press('Control+Space');
  await page.keyboard.press('ArrowDown');
  await expect(reserve).toBeFocused();
  await expect(reserve).toHaveAccessibleName(/Reserve crew.*SB 03.*G-AX03/);
  await expect(reserve).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Control+Space');
  await page.keyboard.press('ArrowUp');
  await expect(leg).toBeFocused();
  await expect(status(page)).toContainText('2 selected');
  await page.keyboard.press('Enter');
  await tabTo(page, page.getByRole('dialog').getByRole('button', { name: 'Move selected' }));
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Review move' });
  await expect(dialog.locator('article')).toHaveCount(2);
  await expect(dialog).toContainText('Missing A320 qualification');
  await expect(control(page, 'Apply changes')).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(leg).toBeFocused();
  await expect(leg).toHaveAccessibleName(/07:40/);
  await expect(status(page)).toContainText('Draft cancelled');
  await expect(control(page, 'Review moves')).toHaveAttribute('aria-pressed', 'false');
  await expect(control(page, 'Clear selection')).toContainText('2 selected');
});

test('keyboard resize of a filtered-out result retains the occurrence and the original filter', async ({
  page,
}) => {
  await page.goto('/gantt?q=DX220&review=1');
  await expect(bar(page, 'DX 220')).toBeVisible();
  await find(page, 'DX 304', 1);
  await page.keyboard.press('Control+Enter');
  const flight = bar(page, '1/DX 304');
  await expect(flight).toBeFocused();
  await page.keyboard.press('Shift+ArrowLeft');
  await expect(page.getByLabel('Proposed time UTC')).toHaveValue('10:30');
  await tabTo(page, control(page, 'Apply changes'));
  await page.keyboard.press('Enter');
  await expect(flight).toBeFocused();
  await expect(flight).toHaveAccessibleName(/09:15 – 10:30/);
  await tabTo(page, control(page, 'Return to filter'));
  await page.keyboard.press('Enter');
  await expect(flight).toHaveCount(0);
  await expect(control(page, 'Find across timeline')).toBeFocused();
  await expect(page.getByLabel('Filter timeline')).toHaveValue('DX220');
  await expect(bar(page, '1/DX 220')).toBeVisible();
});

test('grid Find hands off to the correct inspected row on a later page', async ({ page }) => {
  await page.goto('/gantt?view=grid&from=0&until=10080');
  await expect(page.getByRole('table')).toBeVisible();
  await find(page, 'DX 304', 5);
  await page.keyboard.press('Control+Enter');
  await expect(page.locator('[data-booking="5/DX 304"]')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toContainText('DX 304');
});

test('an exact grid edit beyond the pinned range keeps the booking reachable on the timeline', async ({
  page,
}) => {
  await page.goto('/gantt?view=grid&from=630&until=675');
  await expect(page.getByRole('table')).toBeVisible();
  await find(page, 'DX 514');
  await page.keyboard.press('Control+Enter');
  await expect(page.locator('[data-booking="DX 514"]')).toBeFocused();
  await page.keyboard.press('Enter');
  await tabTo(page, control(page, 'Propose move'));
  await page.keyboard.press('Enter');
  const time = page.getByLabel('Proposed time UTC');
  await expect(time).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(time).toHaveValue('11:45');
  await tabTo(page, control(page, 'Apply changes'));
  await page.keyboard.press('Enter');
  await expect(status(page)).toContainText('Outside grid range');
  await expect(bar(page, 'DX 514')).toBeFocused();
  await expect(bar(page, 'DX 514')).toHaveAccessibleName(/11:45/);
  await expect(page).toHaveURL(/from=630/);
});

test('from the last crew row a keyboard user can inspect and return without intermediate pages', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/gantt?view=crew&theme=light');
  await expect(bar(page, 'C0001/0/Ready')).toBeVisible();
  await find(page, 'C5000 DX 614');
  await expect(control(page, 'Focus result')).toBeEnabled();
  expect(await page.getByRole('search').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await page.keyboard.press('Control+Enter');
  const hit = bar(page, 'C5000/0/DX 614');
  await expect(hit).toBeFocused();
  await expect(hit).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toContainText('C5000');
  await page.keyboard.press('Escape');
  await expect(hit).toBeFocused();
  await expect(bar(page, 'C0001/0/Ready')).toHaveCount(0);
});

test('a seat search hands keyboard focus to the right person on the assignment board', async ({
  page,
}) => {
  await page.goto('/gantt?view=assignments');
  await expect(control(page, 'Find across timeline')).toBeVisible();
  await find(page, 'Sam Dale');
  await expect(control(page, 'Focus result')).toBeEnabled();
  await page.keyboard.press('Control+Enter');
  const seat = bar(page, 'First officer/DX 612');
  await expect(seat).toBeFocused();
  await expect(seat).toHaveAccessibleName(/Sam Dale/);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toContainText('DX 612');
});

test('arrow browsing scrolls past the first screen without moving a booking or losing selection', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/gantt?theme=light&review=1');
  await expect(bar(page, 'DX 104')).toBeVisible();
  await find(page, 'DX 105');
  await page.keyboard.press('Control+Enter');
  await expect(bar(page, 'DX 105')).toBeFocused();
  await page.keyboard.press('Control+Space');
  for (const id of [
    'DX 304',
    'DX 406',
    'SB 03',
    'DX 503',
    'DX 614',
    'DX 721',
    'DX 800',
    'DX 910',
    'DX 413',
    'DX 513',
  ]) {
    await page.keyboard.press('ArrowDown');
    await expect(bar(page, id)).toBeFocused();
    await expect(bar(page, id)).toBeInViewport({ ratio: 0.95 });
  }
  await expect(control(page, 'Clear selection')).toContainText('1 selected');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Undo/ })).toBeDisabled();
  // Repeated keys may arrive before the next paint.
  for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowUp');
  await expect(bar(page, 'DX 105')).toBeFocused();
  await expect(bar(page, 'DX 105')).toHaveAttribute('aria-pressed', 'true');
});
