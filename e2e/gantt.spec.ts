import { test, expect, type Page, type Locator } from '@playwright/test';

/** Identify a leg by stable key even when its content collapses. */
const bar = (page: Page, id: string) => page.locator('button[data-id="' + id + '"]');
async function drag(page: Page, target: Locator, dx: number, dy = 0) {
  await target.hover();
  const box = (await target.boundingBox())!;
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + dx, box.y + box.height / 2 + dy, { steps: 5 });
}
test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1360, height: 900 });
  await page.goto('/gantt');
  await expect(bar(page, 'DX 105')).toBeVisible();
});

test('preview follows a move, leaves the source unchanged, commits once and undoes', async ({
  page,
}, info) => {
  const leg = bar(page, 'DX 105');
  await expect(page.locator('.plot > svg path').first()).toBeAttached();
  await expect(page.locator('.guide')).toHaveCount(2);
  await drag(page, leg, 54);
  await expect(page.locator('.ghost')).toHaveCount(2);
  await expect(page.locator('[data-preview="DX 105"]')).toContainText('09:00');
  await expect(page.locator('[data-preview="DX 208"]')).toContainText('11:25');
  await expect(bar(page, 'DX 208')).toContainText('10:55');
  await expect(leg).toContainText('08:30');
  await expect(page.locator('.proposal path')).toHaveCount(2);
  await expect(page.locator('.proposal path').first()).toHaveAttribute('d', /C/);
  await info.attach('Move preview', { body: await page.screenshot(), contentType: 'image/png' });
  await page.mouse.up();
  await expect(leg).toContainText('09:00');
  await expect(bar(page, 'DX 208')).toContainText('11:25');
  await expect(page.locator('dialog')).not.toBeVisible();
  await page.getByText('Undo', { exact: false }).first().click();
  await expect(leg).toContainText('08:30');
  await expect(bar(page, 'DX 208')).toContainText('10:55');
  await expect(page.getByRole('button', { name: /Undo/ })).toBeDisabled();
});

test('ripple can be disabled without losing flight validation', async ({ page }) => {
  const toggle = page.getByRole('button', { name: 'Ripple' });
  await expect(toggle.locator('svg')).toHaveCSS('width', '18px');
  await expect(toggle.locator('svg')).toHaveCSS('fill', 'none');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  const leg = bar(page, 'DX 105');
  await drag(page, leg, 108);
  await expect(page.locator('.invalid .ghost')).toHaveCount(1);
  await page.mouse.up();
  await expect(leg).toHaveAccessibleName(/08:30/);
  await leg.press('ArrowRight');
  await expect(leg).toHaveAccessibleName(/08:35/);
  await expect(bar(page, 'DX 208')).toHaveAccessibleName(/10:55/);
});

test('locked successors explain rejected moves to pointer and keyboard users', async ({ page }) => {
  const leg = bar(page, 'DX 406');
  await drag(page, leg, 36);
  await expect(page.locator('.invalid .ghost')).toHaveCount(1);
  await page.mouse.up();
  await expect(page.locator('output')).toContainText('DX 407 · locked');
  await leg.press('ArrowRight');
  await expect(page.locator('output')).toContainText('DX 407 · locked');
  await expect(leg).toHaveAccessibleName(/07:40/);
  await expect(page.getByRole('button', { name: /Undo/ })).toBeDisabled();
  await leg.press('Alt+ArrowRight');
  await expect(leg).toHaveAccessibleName(/07:45/);
});

test('ripple on footage shifts two cuts and leaves audio alone, with a single undo', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Video', exact: true }).click();
  const first = bar(page, 'V01'),
    second = bar(page, 'V02'),
    third = bar(page, 'V03');
  await drag(page, first.locator('[data-edge=end]'), -18);
  await expect(page.locator('.ghost')).toHaveCount(3);
  await expect(page.locator('output')).toContainText('+2 linked');
  await page.mouse.up();
  await expect(first).toHaveAccessibleName(/00:00 – 04:20/);
  await expect(second).toHaveAccessibleName(/04:20 – 10:08/);
  await expect(third).toHaveAccessibleName(/10:08 – 17:15/);
  await expect(bar(page, 'A01')).toHaveAccessibleName(/00:22/);
  await page.getByRole('button', { name: /Undo/ }).click();
  await expect(first).toHaveAccessibleName(/05:05/);
  await expect(second).toHaveAccessibleName(/05:05 – 10:18/);
  await expect(third).toHaveAccessibleName(/10:18 – 18:00/);
  await expect(page.getByRole('button', { name: /Undo/ })).toBeDisabled();
});

test('a broken connection, Escape and a locked leg never apply', async ({ page }) => {
  const leg = bar(page, 'DX 105');
  await drag(page, leg, -117);
  await expect(page.locator('.invalid')).toBeVisible();
  await expect(page.locator('output')).toContainText('Blocked');
  await page.mouse.up();
  await drag(page, leg, 45);
  await page.keyboard.press('Escape');
  await expect(page.locator('.ghost')).toHaveCount(0);
  await page.mouse.up();
  await expect(page.locator('dialog')).not.toBeVisible();
  await bar(page, 'DX 104').press('ArrowRight');
  await expect(page.getByRole('button', { name: /Undo/ })).toBeDisabled();
});

test('trims each edge and snaps keyboard changes without moving the other endpoint', async ({
  page,
}) => {
  const leg = bar(page, 'DX 105');
  await drag(page, leg.locator('[data-edge=start]'), 18);
  await page.mouse.up();
  await expect(leg).toHaveAccessibleName(/08:40 – 10:00/);
  await drag(page, leg.locator('[data-edge=end]'), 27);
  await page.mouse.up();
  await expect(leg).toHaveAccessibleName(/08:40 – 10:15/);
  await leg.press('Shift+ArrowLeft');
  await expect(leg).toHaveAccessibleName(/08:40 – 10:10/);
  await leg.press('Alt+ArrowLeft');
  await expect(leg).toHaveAccessibleName(/08:35 – 10:10/);
  await leg.press('ArrowRight');
  await expect(leg).toHaveAccessibleName(/08:40 – 10:15/);
  await expect(page.locator('output')).toContainText('DX 105');
});

test('a tiny bar opens details and zooms into an editable selection', async ({ page }) => {
  const tiny = bar(page, 'MX 04');
  await expect(tiny).toHaveText('');
  await tiny.click();
  const popup = page.getByRole('dialog', { name: 'Refuel' });
  await expect(popup).toContainText('8 min');
  await popup.getByText('Zoom to selection').click();
  await expect(tiny).toContainText('MX 04');
  await expect(tiny.locator('[data-edge]')).toHaveCount(2);
  await expect(popup).toBeHidden();
});

test('scrolls in both directions past native limits and virtualizes rows and bars', async ({
  page,
}) => {
  const viewport = page.locator('.viewport');
  const first = bar(page, 'DX 105'),
    last = bar(page, 'DX 514');
  await expect(last).toHaveCount(0);
  await viewport.evaluate((el) => (el.scrollTop = el.scrollHeight));
  await expect(last).toBeVisible();
  await expect(first).toHaveCount(0);
  await viewport.evaluate((el) => (el.scrollTop = 0));
  await expect(first).toBeVisible();
  await first.press('ArrowRight');
  await expect(first).toHaveAccessibleName(/08:35/);
  const centre = await viewport.evaluate((el) => el.scrollLeft);
  for (const shift of [12000, 12000, -12000, -12000]) {
    await viewport.evaluate((el, delta) => (el.scrollLeft += delta), shift);
    await expect.poll(() => viewport.evaluate((el) => el.scrollLeft)).toBe(centre);
    if (shift > 0) await expect(first).toHaveCount(0);
  }
  await expect(first).toBeVisible();
  await expect(first).toHaveAccessibleName(/08:35/);
  await expect(viewport.locator('.axis')).toContainText('06:00');
  await viewport.evaluate((el) => (el.scrollLeft += 2592));
  await expect(bar(page, '1/DX 105')).toBeVisible();
  await expect(first).toHaveCount(0);
  await expect(page.getByTitle('Reset view')).toHaveText(/Mon,? 14 Dec/);
});

test('time scale collapses content and restores the centre on round trip', async ({ page }) => {
  const leg = bar(page, 'DX 105');
  const x = (await leg.boundingBox())!.x;
  await page.getByLabel('Zoom out').click();
  await expect(leg).toHaveText('DX 105');
  await page.getByLabel('Zoom in').click();
  await expect(leg).toContainText('AMS → LHR');
  expect((await leg.boundingBox())!.x).toBeCloseTo(x, 0);
});

test('frame edits, stacked audio, superimposed effects, markers and cross-track drops', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Video', exact: true }).click();
  const y = async (id: string) => (await bar(page, id).boundingBox())!.y;
  expect(await y('A02')).toBeGreaterThan(await y('A01'));
  expect(await y('F01')).toBe(await y('F02'));
  await expect(page.locator('.point')).toHaveCount(2);
  await bar(page, 'A01').press('ArrowRight');
  await expect(bar(page, 'A01')).toHaveAccessibleName(/00:23/);
  const title = bar(page, 'T01');
  await drag(page, title, 18, 76);
  await page.mouse.up();
  await title.click();
  await expect(page.getByRole('dialog')).toContainText('V1');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Flights' }).click();
  await page.getByRole('button', { name: 'Video', exact: true }).click();
  await expect(bar(page, 'A01')).toHaveAccessibleName(/00:23/);
});

test('a selected flight snaps to a neighbour on another selected track and undoes the whole ripple', async ({
  page,
}) => {
  const leg = bar(page, 'DX 220'),
    other = bar(page, 'DX 502');
  await leg.click({ modifiers: ['Control'] });
  await other.click({ modifiers: ['Meta'] });
  await expect(page.getByLabel('Clear selection')).toHaveText(/2 selected/);
  await expect(page.getByRole('dialog')).toBeHidden();
  await drag(page, leg, 19);
  await expect(page.locator('.ghost')).toHaveCount(4);
  await expect(page.locator('.ghost.linked')).toHaveCount(2);
  await expect(page.locator('output')).toContainText('2 selected · +2 linked · Aligned 07:47');
  const marker = page.locator('.magnet');
  const fuel = bar(page, 'MX 04');
  expect((await marker.boundingBox())!.x + 1).toBeCloseTo((await fuel.boundingBox())!.x, 0);
  await page.mouse.up();
  await expect(leg).toHaveAccessibleName(/07:02/);
  await expect(other).toHaveAccessibleName(/06:42 – 07:47/);
  await expect(bar(page, 'DX 305')).toHaveAccessibleName(/11:39/);
  await page.getByRole('button', { name: /Undo/ }).click();
  await expect(leg).toHaveAccessibleName(/06:50/);
  await expect(other).toHaveAccessibleName(/06:30/);
  await expect(bar(page, 'DX 305')).toHaveAccessibleName(/11:27/);
  await expect(page.getByRole('button', { name: /Undo/ })).toBeDisabled();
  await page.keyboard.down('Alt');
  await drag(page, leg, 19);
  await expect(marker).toHaveCount(0);
  await page.mouse.up();
  await page.keyboard.up('Alt');
  await expect(leg).toHaveAccessibleName(/07:00/);
});

test('keyboard grouping protects locks, deduplicates selected links and clears with Escape', async ({
  page,
}) => {
  const leg = bar(page, 'DX 220'),
    next = bar(page, 'DX 304'),
    locked = bar(page, 'DX 104');
  for (const item of [leg, next, locked]) await item.press('Control+Space');
  await leg.press('ArrowRight');
  await expect(page.locator('output')).toContainText('DX 104 · locked');
  await expect(leg).toHaveAccessibleName(/06:50/);
  await locked.press('Control+Space');
  await leg.press('ArrowRight');
  await expect(next).toHaveAccessibleName(/09:20/);
  await expect(page.locator('output')).toContainText('2 selected · +1 linked');
  await leg.press('Escape');
  await expect(leg).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByLabel('Clear selection')).toHaveCount(0);
  await leg.click();
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('group drops preserve relative tracks across stacked lanes and reject out-of-range rows', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Video', exact: true }).click();
  const title = bar(page, 'T01'),
    voice = bar(page, 'A01');
  await title.click({ modifiers: ['Control'] });
  await voice.click({ modifiers: ['Control'] });
  await drag(page, voice, 18, -76);
  await expect(page.locator('output')).toContainText('T01 · outside tracks');
  await page.mouse.up();
  await expect(page.getByRole('button', { name: /Undo/ })).toBeDisabled();
  await drag(page, title, 18, 76);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(title).toHaveAttribute('aria-pressed', 'true');
  await drag(page, title, 18, 76);
  await page.mouse.up();
  await title.click();
  await expect(page.getByRole('dialog')).toContainText('V1');
  await page.keyboard.press('Escape');
  await voice.click();
  await expect(page.getByRole('dialog')).toContainText('A2');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Flights' }).click();
  await expect(page.getByLabel('Clear selection')).toHaveCount(0);
});

test('trim snaps to an exact off-grid edge and leaves another selected leg untouched', async ({
  page,
}) => {
  const leg = bar(page, 'DX 502'),
    other = bar(page, 'DX 220');
  await leg.click({ modifiers: ['Control'] });
  await other.click({ modifiers: ['Control'] });
  await drag(page, leg.locator('[data-edge=end]'), 20);
  await expect(page.locator('.ghost')).toHaveCount(1);
  await expect(page.locator('.magnet')).toBeVisible();
  await page.mouse.up();
  await expect(leg).toHaveAccessibleName(/06:30 – 07:47/);
  await expect(other).toHaveAccessibleName(/06:50/);
});

test('a moving cut cannot pull the footage back to its old time', async ({ page }) => {
  await page.getByRole('button', { name: 'Video', exact: true }).click();
  const clip = bar(page, 'V01');
  await drag(page, clip, 5);
  await expect(page.locator('.ghost')).toHaveCount(3);
  await expect(page.locator('.magnet')).toHaveCount(0);
  await page.mouse.up();
  await expect(clip).toHaveAccessibleName(/00:03 – 05:08/);
});

async function touchDrag(page: Page, leg: Locator) {
  const rect = (await leg.boundingBox())!;
  const x = rect.x + rect.width / 2,
    y = rect.y + rect.height / 2;
  const session = await page.context().newCDPSession(page);
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ x: x + 18, y }],
  });

  return async () => {
    // Model a deliberate drop. A flick can cause Chromium to consume the next tap to stop inertia.
    const holdBeforeReleaseMs = 160;
    await page.waitForTimeout(holdBeforeReleaseMs);
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });

    await session.detach();
  };
}

test.describe('phone', () => {
  test.use({ hasTouch: true, isMobile: true });
  test('touch selection and clear work without modifier keys', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    const select = page.getByRole('button', { name: 'Select', exact: true });
    for (const button of await page.locator('.tools > button').all()) {
      expect(await button.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    }
    await select.tap();
    const leg = bar(page, 'DX 220'),
      other = bar(page, 'DX 502');
    await leg.tap();
    await other.tap();
    await expect(page.getByLabel('Clear selection')).toHaveText(/2 selected/);
    await expect(page.getByRole('dialog')).toBeHidden();
    const drop = await touchDrag(page, leg);
    await expect(page.locator('.ghost')).toHaveCount(2);
    await expect(page.locator('output')).toContainText('2 selected · +2 linked · Aligned 07:47');
    await drop();
    await expect(leg).toHaveAccessibleName(/07:02/);
    await expect(other).toHaveAccessibleName(/06:42 – 07:47/);
    await page.getByLabel('Clear selection').tap();
    await expect(select).toHaveAttribute('aria-pressed', 'false');
    await other.tap();
    await expect(page.getByRole('dialog')).toBeVisible();
  });
  test('small light view keeps the inspector reachable and respects reduced motion', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 375, height: 812 });
    await page.getByLabel('Light mode').tap();
    await expect(page.locator('.sidebar')).toHaveCSS('width', '88px');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
    await bar(page, 'MX 04').tap();
    await page.getByRole('button', { name: 'Close' }).tap();
    const leg = bar(page, 'DX 220');
    const drop = await touchDrag(page, leg);
    await expect(page.locator('.proposal svg')).toHaveCSS('animation-name', 'none');
    await expect(page.locator('.ghost')).toHaveCount(1);
    await expect(page.locator('output')).toContainText('+2 linked');
    await drop();
    await expect(leg).toHaveAccessibleName(/07:00 – 08:20/);
    await page.locator('.viewport').evaluate((el) => (el.scrollLeft += 530));
    await expect(bar(page, 'DX 305')).toHaveAccessibleName(/11:37 – 12:57/);
    await page.getByRole('button', { name: /Undo/ }).tap();
    await expect(bar(page, 'DX 305')).toHaveAccessibleName(/11:27 – 12:47/);
    await expect(page.locator('dialog')).not.toBeVisible();
  });
});
