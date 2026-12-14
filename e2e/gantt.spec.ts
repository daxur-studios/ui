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

/** Start in an empty lane gap. Offsets are relative to the plot, excluding the sidebar. */
async function draw(page: Page, x: number, y: number, toX: number, toY: number) {
  const plot = (await page.locator('.plot').boundingBox())!;
  await page.mouse.move(plot.x + x, plot.y + y);
  await page.mouse.down();
  await page.mouse.move(plot.x + toX, plot.y + toY, { steps: 4 });
  await expect(page.locator('.marquee')).toBeVisible();
}

test('box selection previews, cancels, adds and replaces in either direction', async ({
  page,
}, info) => {
  const first = bar(page, 'DX 105');
  const second = bar(page, 'DX 304');
  const previous = bar(page, 'DX 502');
  await previous.click({ modifiers: ['Control'] });
  await draw(page, 245, 6, 445, 146);
  await expect(page.locator('output')).toContainText('2 selected');
  await expect(previous).toHaveAttribute('aria-pressed', 'false');
  await expect(first).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(previous).toHaveAttribute('aria-pressed', 'true');
  await expect(first).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.down('Shift');
  await draw(page, 445, 146, 245, 6);
  await page.mouse.up();
  await page.keyboard.up('Shift');
  await expect(page.getByLabel('Clear selection')).toContainText('3 selected');
  await draw(page, 245, 6, 445, 146);
  await info.attach('Box selection', { body: await page.screenshot(), contentType: 'image/png' });
  await page.mouse.up();
  await expect(page.getByLabel('Clear selection')).toContainText('2 selected');
  await expect(second).toHaveAttribute('aria-pressed', 'true');
  await expect(previous).toHaveAttribute('aria-pressed', 'false');
  await drag(page, first, 18);
  await page.mouse.up();
  await expect(second).toHaveAccessibleName(/09:25/);
  await expect(page.getByRole('dialog')).toBeHidden();
});

test('holding the bottom edge extends a selection across virtualized rows', async ({ page }) => {
  const plot = (await page.locator('.plot').boundingBox())!;
  await draw(page, 245, 6, 420, plot.height - 1);
  await expect(bar(page, 'DX 513')).toHaveAttribute('aria-pressed', 'true');
  await expect(bar(page, 'DX 105')).toHaveCount(0);
  await page.mouse.up();
  await page.locator('.viewport').evaluate((el) => (el.scrollTop = 0));
  await expect(bar(page, 'DX 105')).toHaveAttribute('aria-pressed', 'true');
  await expect(bar(page, 'DX 104')).toHaveAttribute('aria-pressed', 'false');
});

test('a stationary pointer scrolls past the source, drops the whole group and stops', async ({
  page,
}) => {
  const plot = (await page.locator('.plot').boundingBox())!;
  const vp = page.locator('.viewport');
  const leg = bar(page, 'DX 105');
  await draw(page, 245, 6, 445, 146);
  await page.mouse.up();
  await leg.hover();
  await page.mouse.down();
  await page.mouse.move(plot.x + plot.width - 1, plot.y + 39, { steps: 4 });
  await expect(leg).toHaveCount(0);
  await expect(page.locator('[data-preview="DX 105"]')).toBeVisible();
  await page.mouse.up();
  await expect(leg).toBeVisible();
  await expect(page.locator('output')).toContainText('2 selected · +2 linked');
  const left = await vp.evaluate((el) => el.scrollLeft);
  await page.waitForTimeout(250);
  expect(await vp.evaluate((el) => el.scrollLeft)).toBe(left);
  // DX 304 starts at the midpoint of DX 105. Grid rounding can put it just beyond the edge.
  await page.getByRole('button', { name: 'Later' }).click();
  await expect(bar(page, 'DX 304')).toHaveAttribute('aria-pressed', 'true');
  await expect(bar(page, 'DX 304')).not.toHaveAccessibleName(/09:15/);
  await page.getByRole('button', { name: /Undo/ }).click();
  await page.getByTitle('Reset view').click();
  await expect(leg).toHaveAccessibleName(/08:30/);
  await expect(bar(page, 'DX 304')).toHaveAccessibleName(/09:15/);
});

test('cross-day moves survive scrollbar recentering, page eviction and undo', async ({ page }) => {
  const vp = page.locator('.viewport');
  const leg = bar(page, 'DX 220');
  await drag(page, leg, 18);
  // Move the window four days while holding the preview. This also recentres the native spacer.
  const days = 4 * 1440 * 1.8;
  await vp.evaluate((el, dx) => (el.scrollLeft += dx), days);
  await expect(bar(page, '4/DX 220')).toBeVisible();
  await expect(leg).toHaveCount(0);
  await expect(page.locator('[data-preview="DX 220"]')).toBeVisible();
  await page.mouse.up();
  await expect(leg).toHaveAccessibleName(/07:00/);
  await expect(bar(page, 'DX 305')).toHaveAccessibleName(/11:37/);
  await page.getByRole('button', { name: /Undo/ }).click();
  await expect(leg).toHaveCount(0);
  await page.getByTitle('Reset view').click();
  await expect(leg).toHaveAccessibleName(/06:50/);
});

test('a trim scrolls horizontally only and Escape stops it after the handle disappears', async ({
  page,
}) => {
  const vp = page.locator('.viewport');
  const plot = (await page.locator('.plot').boundingBox())!;
  const left = await vp.evaluate((el) => el.scrollLeft);
  await bar(page, 'DX 105').locator('[data-edge=end]').hover();
  await page.mouse.down();
  await page.mouse.move(plot.x + plot.width - 1, plot.y + plot.height + 4, { steps: 3 });
  await expect.poll(() => vp.evaluate((el) => el.scrollLeft)).toBeGreaterThan(left + 480);
  expect(await vp.evaluate((el) => el.scrollTop)).toBe(0);
  await expect(page.locator('[data-preview="DX 105"]')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(page.locator('.ghost')).toHaveCount(0);
  const stopped = await vp.evaluate((el) => el.scrollLeft);
  await page.waitForTimeout(250);
  expect(await vp.evaluate((el) => el.scrollLeft)).toBe(stopped);
  await expect(page.getByRole('button', { name: /Undo/ })).toBeDisabled();
});

test.describe('phone box selection', () => {
  test.use({ hasTouch: true, isMobile: true });
  test('empty space pans normally and draws only in Select mode', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    const select = page.getByRole('button', { name: 'Select', exact: true });
    await select.tap();
    await expect(page.locator('.plot')).toHaveCSS('touch-action', 'none');
    await expect(page.locator('.sidebar')).toHaveCSS('width', '88px');
    const plot = (await page.locator('.plot').boundingBox())!;
    const vp = page.locator('.viewport');
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', x = 0, y = 0) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: x ? [{ x: plot.x + x, y: plot.y + y }] : [],
      });
    await touch('touchStart', 45, 110);
    await touch('touchMove', 160, 145);
    await expect(page.locator('.marquee')).toBeVisible();
    await touch('touchCancel');
    await expect(page.locator('.marquee')).toHaveCount(0);
    await expect(page.getByLabel('Clear selection')).toHaveCount(0);
    await touch('touchStart', 45, 110);
    await touch('touchMove', 160, 145);
    await touch('touchEnd');
    await expect(bar(page, 'DX 220')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByLabel('Clear selection')).toContainText('1 selected');
    const before = await vp.evaluate((el) => el.scrollLeft);
    await touch('touchStart', 45, 110);
    await touch('touchMove', plot.width - 1, 145);
    await expect.poll(() => vp.evaluate((el) => el.scrollLeft)).toBeGreaterThan(before + 200);
    await touch('touchCancel');
    await expect(page.locator('.marquee')).toHaveCount(0);
    await expect(page.getByLabel('Clear selection')).toContainText('1 selected');
    await select.click();
    await expect(page.locator('.plot')).toHaveCSS('touch-action', 'auto');
    // Restore the known empty patch between service and standby after edge scrolling.
    await page.getByTitle('Reset view').click();
    await expect(bar(page, 'MX 01')).toBeVisible();
    const left = await vp.evaluate((el) => el.scrollLeft);
    await touch('touchStart', 215, 265);
    await touch('touchMove', 130, 265);
    await touch('touchMove', 50, 265);
    await touch('touchEnd');
    await expect.poll(() => vp.evaluate((el) => el.scrollLeft)).toBeGreaterThan(left);
    await expect(page.locator('.marquee')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Undo/ })).toBeDisabled();
    await cdp.detach();
  });
});

test('a held move can cross the last visible row and commit on the last aircraft', async ({
  page,
}) => {
  const plot = (await page.locator('.plot').boundingBox())!;
  const leg = bar(page, 'DX 220');
  const box = (await leg.boundingBox())!;
  await leg.hover();
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, plot.y + plot.height - 1, { steps: 4 });
  await expect(leg).toHaveCount(0);
  const viewport = page.locator('.viewport');
  await expect
    .poll(() => viewport.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight))
    .toBeLessThanOrEqual(1);
  await expect(page.locator('[data-preview="DX 220"]')).toBeVisible();
  await page.mouse.up();
  await leg.click();
  await expect(page.getByRole('dialog')).toContainText('G-AX10');
  await expect(page.getByRole('dialog')).toContainText('06:50');
});

test('a leftward hold stops on return to the interior and cancellation restores membership', async ({
  page,
}) => {
  const viewport = page.locator('.viewport');
  const left = await viewport.evaluate((el) => el.scrollLeft);
  const plot = (await page.locator('.plot').boundingBox())!;
  await bar(page, 'DX 105').press('Control+Space');
  await draw(page, 445, 146, 1, 38);
  await expect.poll(() => viewport.evaluate((el) => el.scrollLeft)).toBeLessThan(left - 100);
  await page.mouse.move(plot.x + 90, plot.y + 38);
  const stationary = await viewport.evaluate((el) => el.scrollLeft);
  await page.waitForTimeout(250);
  expect(await viewport.evaluate((el) => el.scrollLeft)).toBe(stationary);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(page.getByLabel('Clear selection')).toContainText('1 selected');
});

test('slot checks identify a tiny fuel stop, reject the move and clear on a valid drop', async ({
  page,
}, info) => {
  const slots = page.getByRole('button', { name: 'Check slots' });
  const leg = bar(page, 'DX 502');
  await expect(slots).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('.closure')).toHaveCount(0);
  await slots.click();
  await expect(page.locator('.closure')).toHaveCount(2);
  await drag(page, leg, 54);
  await expect(bar(page, 'MX 04')).toHaveClass(/blocker/);
  await expect(page.locator('output')).toContainText('DX 502 overlaps MX 04');
  const mark = await page.locator('.clash').boundingBox();
  const fuel = await bar(page, 'MX 04').boundingBox();
  expect(mark!.x).toBeCloseTo(fuel!.x, 1);
  expect(mark!.width).toBeCloseTo(fuel!.width, 1);
  await info.attach('Blocked refuel', { body: await page.screenshot(), contentType: 'image/png' });
  await page.mouse.up();
  await expect(leg).toHaveAccessibleName(/06:30/);
  await expect(page.getByRole('button', { name: /Undo/ })).toBeDisabled();
  await expect(page.locator('.blocker')).toHaveCount(0);
  await drag(page, leg, 19);
  await expect(page.locator('.invalid')).toHaveCount(0);
  await page.mouse.up();
  await expect(leg).toHaveAccessibleName(/07:47/);
  await leg.press('ArrowRight');
  await expect(page.locator('output')).toContainText('DX 502 overlaps MX 04');
  await expect(leg).toHaveAccessibleName(/07:47/);
  await slots.click();
  await leg.press('ArrowRight');
  await expect(leg).toHaveAccessibleName(/07:52/);
});

test('an inspection slot blocks an entire ripple even offscreen, until the trim ends at its boundary', async ({
  page,
}, info) => {
  await page.getByRole('button', { name: 'Check slots' }).click();
  const leg = bar(page, 'DX 105');
  await drag(page, leg, 54);
  await expect(page.locator('[data-closure="inspection"].blocker')).toBeVisible();
  await expect(page.locator('.invalid .ghost')).toHaveCount(2);
  await expect(page.locator('output')).toContainText('DX 208 · Inspection 13:30');
  await expect(page.locator('.clash')).toHaveCSS('width', '9px');
  await info.attach('Inspection', { body: await page.screenshot(), contentType: 'image/png' });
  await page.mouse.up();
  await expect(leg).toHaveAccessibleName(/08:30/);
  await expect(bar(page, 'DX 208')).toHaveAccessibleName(/13:05/);
  await page.setViewportSize({ width: 748, height: 850 });
  await expect(page.locator('[data-closure="inspection"]')).toHaveCount(0);
  await expect(bar(page, 'DX 208')).toHaveCount(0);
  await drag(page, leg.locator('[data-edge=end]'), 54);
  await expect(page.locator('.clash')).toHaveCount(0);
  await expect(page.locator('output')).toContainText('DX 208 · Inspection');
  await page.mouse.up();
  await expect(page.getByRole('button', { name: /Undo/ })).toBeDisabled();
  await drag(page, leg.locator('[data-edge=end]'), 45);
  await page.mouse.up();
  await expect(leg).toHaveAccessibleName(/10:25/);
  await page.setViewportSize({ width: 1360, height: 900 });
  await expect(bar(page, 'DX 208')).toHaveAccessibleName(/13:30/);
});

test('phone slot check rejects a whole selection and stays out of video tracks', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Check slots' }).click();
  await page.getByRole('button', { name: 'Select', exact: true }).click();
  await bar(page, 'DX 502').click();
  await bar(page, 'DX 220').click();
  const leg = bar(page, 'DX 502');
  await drag(page, leg, 19);
  await expect(page.locator('[data-closure="wash"].blocker')).toBeVisible();
  await expect(page.locator('output')).toContainText('DX 220 · Wash');
  await expect(page.locator('output')).toBeInViewport();
  await info.attach('Phone conflict', { body: await page.screenshot(), contentType: 'image/png' });
  await page.mouse.up();
  await expect(leg).toHaveAccessibleName(/06:30/);
  await expect(page.getByRole('button', { name: /Undo/ })).toBeDisabled();
  await page.getByRole('button', { name: 'Video', exact: true }).click();
  await expect(page.locator('.closure, .slots')).toHaveCount(0);
  await bar(page, 'A01').press('ArrowRight');
  await expect(page.getByRole('button', { name: /Undo/ })).toBeEnabled();
});

test('slot checks allow standby stacking and repeat closures on the next day in daylight', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Light mode' }).click();
  await page.getByRole('button', { name: 'Check slots' }).click();
  const standby = bar(page, 'SB 03');
  await standby.press('ArrowRight');
  await expect(standby).toHaveAccessibleName(/09:00/);
  await expect(page.getByRole('button', { name: /Undo/ })).toBeEnabled();
  await page.locator('.viewport').evaluate((el) => el.scrollBy(2592, 0));
  await expect(page.locator('[data-closure="1/wash"]')).toBeVisible();
  await expect(page.locator('[data-closure="wash"]')).toHaveCount(0);
  await drag(page, bar(page, '1/DX 220'), 54);
  await expect(page.locator('[data-closure="1/wash"].blocker')).toBeVisible();
  await expect(page.locator('.clash')).toHaveCSS('width', '36px');
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(page.locator('.clash, .blocker')).toHaveCount(0);
});

test('filter across searches, collect matches, sort and visit both without losing selections', async ({
  page,
}) => {
  const search = page.getByLabel('Filter timeline');
  const add = page.getByLabel('Add matches');
  const clear = page.getByLabel('Clear selection');
  await search.fill('dx220');
  await expect(add).toHaveText('+ Add 1');
  await add.click();
  await search.fill('');
  await page.getByLabel('Row order').selectOption('selected');
  await expect(page.locator('.resource b').first()).toHaveText('G-AX02');
  await search.fill('DX 502');
  await add.click();
  await expect(clear).toContainText('2 selected · 1 hidden');
  await bar(page, 'DX 502').press('ArrowRight');
  await expect(page.locator('output')).toContainText('DX 220 · hidden by filter');
  await expect(page.getByRole('button', { name: /Undo/ })).toBeDisabled();
  await page.getByLabel('Next selected').click();
  await expect(page.getByRole('button', { name: 'Selected only' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('output')).toContainText('1 / 2 · DX 220');
  await expect(page.locator('.bar')).toHaveCount(2);
  await page.getByLabel('Row order').selectOption('reverse');
  await expect(page.locator('.resource b').first()).toHaveText('G-AX04');
  await page.getByLabel('Previous selected').click();
  await expect(page.locator('output')).toContainText('2 / 2 · DX 502');
  await bar(page, 'DX 502').press('ArrowRight');
  await expect(bar(page, 'DX 220')).toHaveAccessibleName(/06:55/);
  await clear.click();
  await expect(search).toHaveValue('DX 502');
  await expect(page.locator('.bar')).toHaveCount(1);
  await search.fill('DX304');
  await expect(bar(page, 'DX 304')).toHaveAccessibleName(/09:20/);
  await page.getByRole('button', { name: /Undo/ }).click();
  await expect(bar(page, 'DX 304')).toHaveAccessibleName(/09:15/);
});

test('filter preserves collision and linked lock checks with no displayed blocker', async ({
  page,
}) => {
  const search = page.getByLabel('Filter timeline');
  await page.getByRole('button', { name: 'Check slots' }).click();
  await search.fill('DX502');
  await expect(bar(page, 'MX 04')).toHaveCount(0);
  await drag(page, bar(page, 'DX 502'), 54);
  await expect(page.locator('output')).toContainText('MX 04 · Refuel');
  await page.mouse.up();
  await search.fill('DX406');
  await bar(page, 'DX 406').press('ArrowRight');
  await expect(page.locator('output')).toContainText('DX 407 · locked');
  await search.fill('no such booking');
  await expect(page.getByLabel('Add matches')).toBeDisabled();
  await page.getByText('Clear search').click();
  await expect(bar(page, 'DX 502')).toHaveAccessibleName(/06:30/);
});

test('calendar scales show the correct year and open filtered days without changing membership', async ({
  page,
}) => {
  const scale = page.getByLabel('Time scale');
  await page.getByLabel('Filter timeline').fill('dx220');
  await page.getByLabel('Add matches').click();
  await scale.selectOption('day');
  await expect(page.locator('.axis.tiered')).toContainText('December 2026');
  await expect(page.locator('.shade').first()).toBeVisible();
  await scale.selectOption('week');
  await expect(page.locator('.axis.tiered')).toContainText('14 Dec – 20 Dec');
  await expect(bar(page, 'G-AX02/0')).toHaveText('1 booking');
  await expect(bar(page, 'G-AX02/0').locator('.picked')).toBeVisible();
  await expect(page.locator('.magnet')).toHaveCount(0);
  await scale.selectOption('month');
  await page.getByLabel('Later').click();
  await expect(page.locator('.axis.tiered')).toContainText('January 2027');
  await page.getByLabel('Earlier').click();
  await bar(page, 'G-AX02/1').click();
  await expect(scale).toHaveValue('hours');
  await expect(bar(page, '1/DX 220')).toBeInViewport();
  await page.getByLabel('Next selected').click();
  await expect(bar(page, 'DX 220')).toHaveAttribute('aria-pressed', 'true');
  await expect(bar(page, 'DX 220')).toBeInViewport();
});

test('phone filters navigate virtual rows and reset between flights and frame tracks', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const search = page.getByLabel('Filter timeline');
  await search.fill('dx513');
  await page.getByLabel('Add matches').click();
  await search.fill('');
  await page.getByLabel('Next selected').click();
  await expect(bar(page, 'DX 513')).toBeInViewport();
  await expect(bar(page, 'DX 513')).toHaveAttribute('aria-pressed', 'true');
  await page.getByLabel('Row order').selectOption('detail');
  await search.fill('Vienna');
  await expect(page.locator('.resource b').first()).toHaveText('G-AX10');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  await page.getByRole('button', { name: 'Video', exact: true }).click();
  await expect(page.getByLabel('Time scale')).toHaveCount(0);
  await expect(page.getByLabel('Row order')).toHaveValue('default');
  await expect(search).toHaveValue('');
  await search.fill('voice');
  await expect(page.locator('.resource b').first()).toHaveText('A1');
  await expect(page.getByLabel('Clear selection')).toHaveCount(0);
});

test.describe('row organization', () => {
  const grip = (page: Page, id: string) => page.getByLabel('Reorder ' + id, { exact: true });
  const names = (page: Page) => page.locator('.resource b');
  test('drag across a stacked track, cancel, commit, reset and keep bar edits separate', async ({
    page,
  }) => {
    await expect(page.locator('.grip')).toHaveCount(0);
    await bar(page, 'DX 220').click({ modifiers: ['Control'] });
    await page.getByLabel('Row order').selectOption('manual');
    const source = grip(page, 'G-AX02');
    await drag(page, source, 0, 110);
    const line = page.locator('.drop i');
    await expect(line).toBeVisible();
    expect((await line.boundingBox())!.y).toBeCloseTo(
      (await grip(page, 'G-AX04').boundingBox())!.y,
      -1,
    );
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await expect(names(page).nth(1)).toHaveText('G-AX02');
    await expect(bar(page, 'DX 220')).toHaveAttribute('aria-pressed', 'true');
    await drag(page, source, 0, 110);
    await page.mouse.up();
    await expect(names(page).nth(2)).toHaveText('G-AX02');
    await expect(bar(page, 'DX 220')).toHaveAccessibleName(/06:50/);
    await expect(page.getByRole('button', { name: /Undo/ })).toBeDisabled();
    await page.getByText('Reset rows').click();
    await expect(names(page).nth(1)).toHaveText('G-AX02');
  });

  test('keyboard moves filtered rows and leaves the hidden slots untouched', async ({ page }) => {
    await page.getByLabel('Row order').selectOption('manual');
    const search = page.getByLabel('Filter timeline');
    await search.fill('A320');
    const source = grip(page, 'G-AX01');
    await source.click();
    await expect(source).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(source).toBeFocused();
    await expect(names(page)).toHaveText(['G-AX03', 'G-AX01', 'G-AX06', 'G-AX09']);
    await search.fill('');
    await expect(names(page).nth(1)).toHaveText('G-AX02');
    await expect(names(page).nth(2)).toHaveText('G-AX01');
    await page.getByLabel('Row order').selectOption('default');
    await expect(names(page).first()).toHaveText('G-AX01');
    await page.getByLabel('Row order').selectOption('manual');
    await expect(names(page).first()).toHaveText('G-AX03');
    await source.focus();
    for (let i = 0; i < 7; i++) {
      await page.keyboard.press('ArrowDown');
      await expect(source).toBeFocused();
    }
    await expect(page.locator('output')).toContainText('position 10');
    await expect(source).toBeInViewport();
  });

  test('collapsed selections stay protected and navigation restores them temporarily', async ({
    page,
  }) => {
    for (const id of ['DX 220', 'DX 105']) await bar(page, id).click({ modifiers: ['Control'] });
    await page.getByLabel('Row order').selectOption('grouped');
    await page.getByLabel('Collapse A321').click();
    await expect(page.getByLabel('Expand A321')).toContainText('✓1');
    await expect(page.getByLabel('Clear selection')).toContainText('1 hidden');
    await bar(page, 'DX 105').press('ArrowRight');
    await expect(page.locator('output')).toContainText('DX 220 · hidden');
    await page.getByLabel('Next selected').click();
    await expect(bar(page, 'DX 220').locator('.current')).toBeVisible();
    await page.getByText('Selected only', { exact: true }).click();
    await expect(bar(page, 'DX 220')).toHaveCount(0);
    await page.getByLabel('Collapse A320').click();
    await page.getByLabel('Collapse A319').click();
    await expect(names(page)).toHaveCount(0);
    await expect(page.getByLabel('Add matches')).toBeDisabled();
    await page.getByText('Expand all').click();
    await expect(bar(page, 'DX 220')).toHaveAttribute('aria-pressed', 'true');
  });

  test('grouped clips move within their role and reject other groups', async ({ page }) => {
    await page.getByRole('button', { name: 'Video', exact: true }).click();
    await page.getByLabel('Row order').selectOption('grouped');
    await grip(page, 'V1').press('ArrowDown');
    await expect(names(page).nth(1)).toHaveText('V1');
    await drag(page, grip(page, 'V1'), 0, 76);
    await expect(page.locator('.drop .invalid')).toBeVisible();
    await page.mouse.up();
    await expect(names(page).nth(1)).toHaveText('V1');
    await grip(page, 'V1').press('ArrowUp');
    await expect(names(page).first()).toHaveText('V1');
    await page.getByLabel('Collapse Picture').click();
    await expect(names(page).first()).toHaveText('A1');
    await expect(bar(page, 'V01')).toHaveCount(0);
  });

  test('drag scrolls past the virtual source without moving the time window', async ({ page }) => {
    await page.getByLabel('Row order').selectOption('manual');
    const side = (await page.locator('.sidebar').boundingBox())!;
    const vp = page.locator('.viewport');
    const left = await vp.evaluate((el) => el.scrollLeft);
    await grip(page, 'G-AX01').hover();
    await page.mouse.down();
    await page.mouse.move(side.x + 18, side.y + side.height - 2, { steps: 4 });
    await expect
      .poll(() => vp.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop))
      .toBeLessThan(1);
    await expect(grip(page, 'G-AX01')).toHaveCount(0);
    await page.mouse.up();
    await expect(names(page).last()).toHaveText('G-AX01');
    expect(await vp.evaluate((el) => el.scrollLeft)).toBe(left);
  });

  test.describe('touch', () => {
    test.use({ hasTouch: true, isMobile: true });
    test('a touch grip drag can be cancelled or dropped on a phone', async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 812 });
      await page.getByLabel('Row order').selectOption('grouped');
      const source = grip(page, 'G-AX01');
      const rect = (await source.boundingBox())!;
      const cdp = await page.context().newCDPSession(page);
      for (const type of ['touchCancel', 'touchEnd'] as const) {
        const point = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ ...point, y: point.y + 80 }],
        });
        await expect(page.locator('.drop i')).toBeVisible();
        // Pause at the target so the emulated flick doesn't consume the next tap.
        const holdBeforeReleaseMs = 160;
        if (type === 'touchEnd') await page.waitForTimeout(holdBeforeReleaseMs);
        await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [] });
        await expect(names(page).first()).toHaveText(type === 'touchEnd' ? 'G-AX03' : 'G-AX01');
      }
      await cdp.detach();
      await page.getByLabel('Collapse A320').tap();
      await expect(names(page).first()).toHaveText('G-AX02');
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
    });
  });
});

test.describe('Flight lenses and named views', () => {
  const action = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
  const range = (page: Page, id: string) => page.locator('[data-comparison="' + id + '"]');
  test('draws three different treatments and keeps a revised estimate independent of edits', async ({
    page,
  }) => {
    const leg = bar(page, 'DX 105'),
      eta = range(page, 'DX 105');
    const booking = await leg.boundingBox();
    await action(page, 'Tracking').click();
    await expect(leg).toHaveAccessibleName(/08:30 – 10:00.*\+60m.*08:42 – 11:00/);
    await expect(leg.locator('.bracket')).toBeVisible();
    await expect(eta.locator('circle')).toBeVisible();
    await expect(range(page, 'DX 208')).toHaveCount(0);
    await expect(bar(page, 'DX 208')).toContainText('No report');
    const bracket = (await eta.boundingBox())!;
    expect(bracket.x - booking!.x).toBeCloseTo(12 * 1.8, 1);
    expect(bracket.width).toBeCloseTo(138 * 1.8, 1);
    await action(page, 'Mini bar').click();
    await expect(eta.locator('rect')).toHaveCount(2);
    await action(page, 'Delta').click();
    await expect(leg.locator('.arrow')).toBeVisible();
    await expect(eta).toHaveCSS('width', '108px');
    await action(page, 'Mock DX 105 ETA').click();
    await expect(eta).toHaveCSS('width', '36px');
    await expect(leg).toHaveAccessibleName(/\+20m.*10:20/);
    expect((await leg.boundingBox())!.x).toBe(booking!.x);
    await leg.press('ArrowRight');
    await expect(leg).toHaveAccessibleName(/08:35 – 10:05.*\+15m.*10:20/);
    await expect(eta).toHaveCSS('width', '27px');
    await page.getByRole('button', { name: /Undo/ }).click();
    await expect(eta).toHaveCSS('width', '36px');
    await action(page, 'Late only').click();
    await expect(bar(page, 'DX 104')).toHaveCount(0);
    await expect(bar(page, 'DX 208')).toHaveCount(0);
    await expect(leg).toBeVisible();
  });
  test('keeps the delay visible after the booking leaves the plot and hides it on summaries', async ({
    page,
  }) => {
    await action(page, 'Tracking').click();
    const viewport = page.locator('.viewport');
    await viewport.evaluate((el) => el.scrollBy(486, 0));
    await expect(bar(page, 'DX 105')).toHaveCount(0);
    await expect(range(page, 'DX 105')).toHaveCSS('width', '54px');
    await page.getByLabel('Time scale').selectOption('week');
    await expect(page.locator('[data-comparison]')).toHaveCount(0);
    await action(page, 'Video').click();
    await expect(action(page, 'Tracking')).toHaveCount(0);
    await expect(bar(page, 'V01')).toBeVisible();
  });
  test('shows actionable details and preserves a hidden selection while reviewing exceptions', async ({
    page,
  }) => {
    const flight = bar(page, 'DX 105');
    await bar(page, 'DX 104').click({ modifiers: ['Control'] });
    await action(page, 'Tasks').click();
    await expect(flight).toContainText('2 open');
    await expect(flight.locator('.meter i.done')).toHaveCount(2);
    await expect(bar(page, 'DX 104')).toContainText('All done');
    await action(page, 'Open only').click();
    await expect(page.getByLabel('Clear selection')).toContainText('1 hidden');
    await flight.click();
    const details = page.getByRole('dialog');
    await expect(details).toContainText('Load sheet, Dispatch release');
    await action(page, 'Close').click();
    await action(page, 'Crew').click();
    await expect(bar(page, 'DX 104')).toContainText('Cleared');
    await action(page, 'Flags only').click();
    await expect(bar(page, 'DX 104')).toHaveCount(0);
    await expect(flight).toHaveAccessibleName(/Pairing/);
    await flight.click();
    await expect(details).toContainText('Pairing restriction');
    await action(page, 'Close').click();
    await bar(page, 'DX 220').click();
    await expect(details).toContainText('Missing A321 qualification');
    await action(page, 'Close').click();
    await action(page, 'Selected only').click();
    await expect(bar(page, 'DX 104')).toHaveAttribute('aria-pressed', 'true');
  });
  test('restores layout and lens after reload without saving data or replacing selected IDs', async ({
    page,
  }) => {
    const click = (name: string) => action(page, name).click();
    await click('Tracking');
    await click('Delta');
    await click('Mock DX 105 ETA');
    await click('Late only');
    await page.getByLabel('Row order').selectOption('grouped');
    await page.getByLabel('Reorder G-AX01').press('ArrowDown');
    await click('Collapse A321');
    await page.getByLabel('Filter timeline').fill('DX');
    await click('Zoom out');
    await click('Saved views');
    await page.getByLabel('View name').fill('Delays');
    await click('Save view');
    await click('Rename Delays');
    await page.getByLabel('View name').fill('Morning');
    await click('Rename');
    await expect(action(page, 'Load Morning')).toBeVisible();
    // A reload now restores the URL too. Start with a clean address to isolate stored views.
    await page.goto('/gantt');
    await bar(page, 'DX 104').click({ modifiers: ['Control'] });
    await click('Saved views');
    await click('Load Morning');
    await expect(page.getByLabel('Filter timeline')).toHaveValue('DX');
    await expect(page.getByLabel('Row order')).toHaveValue('grouped');
    await expect(page.locator('.resource b').first()).toHaveText('G-AX06');
    await expect(action(page, 'Expand A321')).toBeVisible();
    await expect(action(page, 'Delta')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByLabel('Clear selection')).toContainText('1 hidden');
    await expect(range(page, 'DX 105')).toHaveCSS('width', '54px');
    await click('Video');
    await click('Saved views');
    await expect(action(page, 'Load Morning')).toHaveCount(0);
    await click('Close views');
    await click('Flights');
    await click('Saved views');
    await click('Delete Morning');
    await click('Confirm delete');
    await expect(action(page, 'Load Morning')).toHaveCount(0);
  });
  test('handles tiny markers, phone layout and damaged browser storage', async ({ page }) => {
    await page.evaluate(() =>
      localStorage.setItem('airside.views.v1.flights', '[{ "name":"Broken" }]'),
    );
    await page.setViewportSize({ width: 320, height: 812 });
    await action(page, 'Saved views').click();
    await expect(action(page, 'Load Broken')).toHaveCount(0);
    await action(page, 'Close views').click();
    await action(page, 'Tracking').click();
    await action(page, 'Mock DX 105 ETA').click();
    await expect(bar(page, 'DX 105')).toHaveAccessibleName(/10:20/);
    await page.getByLabel('Time scale').selectOption('day');
    await action(page, 'Tasks').click();
    await expect(bar(page, 'DX 105').locator('.icon')).toBeVisible();
    await bar(page, 'DX 105').click();
    await expect(page.getByRole('dialog')).toContainText('2 / 4 complete');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  });
});
