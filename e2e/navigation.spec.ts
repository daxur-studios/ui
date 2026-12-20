import { test, expect, Page } from '@playwright/test';

/** Exercise controls by accessible name to catch icon-only regressions. */
function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true });
}
async function layout(page: Page, ...choices: string[]) {
  await button(page, 'Layout').click();
  const dialog = page.getByRole('dialog', { name: 'Layout' });
  for (const choice of choices)
    await dialog.getByRole('button', { name: choice, exact: true }).click();
  await button(page, 'Done').click();
}
test.beforeEach(async ({ page }) => {
  await page.goto('/navigation');
  await expect(page.getByRole('heading', { name: 'Releases', exact: true })).toBeVisible({
    timeout: 25000,
  });
});

test('deep links, browser history, rail expansion and keyboard sizing', async ({ page }) => {
  const panel = page.locator('ui-sidebar');
  await expect(panel.locator('[aria-current=page]')).toHaveText('Releases');
  const separator = page.getByRole('separator', { name: 'Navigation' });
  await separator.press('ArrowRight');
  await expect(separator).toHaveAttribute('aria-valuenow', '280');
  await page.getByRole('link', { name: 'Tasks' }).click();
  await expect(page.getByRole('heading', { name: 'Tasks' })).toBeFocused();
  await page.goBack();
  await expect(panel.locator('[aria-current=page]')).toHaveText('Releases');
  await button(page, 'Close navigation').click();
  await expect(panel).toHaveAttribute('data-state', 'rail');
  await button(page, 'Projects').click();
  await expect(button(page, 'Projects')).toBeFocused();
  await expect(panel.locator('[aria-current=page]')).toBeVisible();
  await expect(page.getByText('All changes saved')).toBeVisible();
  const regions = await page.evaluate(() =>
    (window as any).inspectShellLayout().regions.map((r: any) => r.name),
  );
  expect(regions).toEqual(
    expect.arrayContaining(['orbit.nav', 'orbit.actions', 'orbit.nav.bottom.default']),
  );
});

test('keeps one input, its caret and source order across both overflow thresholds', async ({
  page,
}) => {
  const field = page.getByRole('searchbox');
  await field.fill('sync');
  await field.press('ArrowLeft');
  await page.setViewportSize({ width: 610, height: 720 });
  await expect(button(page, 'More')).toBeVisible();
  await expect(field).toBeFocused();
  await expect(field).toHaveJSProperty('selectionStart', 3);
  await expect(button(page, 'Export')).toHaveCount(0);
  await button(page, 'More').click();
  await expect(button(page, 'Export')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(button(page, 'More')).toBeFocused();
  await field.focus();
  await page.setViewportSize({ width: 390, height: 740 });
  await expect(button(page, 'More')).toBeFocused();
  await button(page, 'More').click();
  await expect(field).toHaveValue('sync');
  await expect(field).toBeFocused();
  await expect(page.locator('.actions ui-tool')).toHaveCount(4);
  await expect(page.locator('.actions section button')).toHaveText(['Filter', 'Export']);
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(button(page, 'More')).toHaveCount(0);
  await expect(field).toHaveValue('sync');
  await expect(field).toBeFocused();
  await expect(page.getByText('Faster sync')).toBeVisible();
});
for (const width of [320, 390]) {
  test.describe('phone ' + width, () => {
    test.use({ viewport: { width, height: 680 }, hasTouch: true });
    test('drill, escape, restore focus, select a route and close', async ({ page }) => {
      const open = button(page, 'Open navigation');
      await open.tap();
      const drawer = page.getByRole('dialog', { name: 'Navigation' });
      await expect(drawer).toBeVisible();
      await expect(drawer.getByRole('link', { name: 'Releases' })).toHaveAttribute(
        'aria-current',
        'page',
      );
      await button(page, 'Back').tap();
      await expect(button(page, 'Aurora')).toBeFocused();
      await button(page, 'Aurora').tap();
      await expect(button(page, 'Back')).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(open).toBeFocused();
      await open.tap();
      await page.getByRole('link', { name: 'Tasks' }).tap();
      await expect(drawer).toBeHidden();
      await expect(page.getByRole('heading', { name: 'Tasks' })).toBeFocused();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    });
  });
}

test('moves the mounted toolbar between edges and the sidebar, with a fallback', async ({
  page,
}) => {
  const input = page.locator('.actions input');
  await input.fill('custom');
  const original = await input.elementHandle();
  await layout(page, 'Move right', 'Move down');
  await expect(page.locator('ui-sidebar')).toHaveCSS('order', '1');
  await expect
    .poll(async () =>
      page.locator('.actions').evaluate((el) => Math.round(el.getBoundingClientRect().bottom)),
    )
    .toBe(page.viewportSize()!.height);
  await layout(page, 'sidebar');
  await expect(page.locator('ui-sidebar .actions')).toHaveCount(1);
  await button(page, 'Close navigation').click();
  await expect(page.locator('ui-sidebar .actions')).toHaveCount(0);
  await expect(input).toHaveValue('custom');
  expect(await input.evaluate((el, other) => el === other, original)).toBe(true);
  await layout(page, 'floating');
  await button(page, 'More').click();
  await expect(page.getByRole('searchbox')).toHaveValue('custom');
  await page.keyboard.press('Escape');
  await button(page, 'Restore toolbar').click();
  await expect(button(page, 'Create')).toBeVisible();
});

test('overlay, RTL, dark compact density, scroll and wrap', async ({ page }) => {
  await page.evaluate(() => (document.documentElement.dir = 'rtl'));
  await button(page, 'Dark theme').click();
  await layout(page, 'Overlay', 'wrap');
  await button(page, 'Open navigation').click();
  const dialog = page.getByRole('dialog', { name: 'Navigation' });
  await expect(dialog).toBeVisible();
  expect((await dialog.boundingBox())!.x).toBe(0);
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 390, height: 650 });
  await expect(button(page, 'Export')).toBeVisible();
  await layout(page, 'scroll');
  expect(
    await page.locator('.actions [role=toolbar]').evaluate((el) => el.scrollWidth > el.clientWidth),
  ).toBe(true);
  await button(page, 'Create').scrollIntoViewIfNeeded();
  await expect(button(page, 'Create')).toBeInViewport();
  await page.getByRole('searchbox').scrollIntoViewIfNeeded();
  await expect(page.getByRole('searchbox')).toBeInViewport();
});

test('pinned regions survive short landscapes and late image failure', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 360 });
  await button(page, 'Aurora')
    .locator('img')
    .evaluate((img: HTMLImageElement) => (img.src = 'data:image/png,broken'));
  await expect(button(page, 'Aurora').locator('.icon')).toHaveText('A');
  const account = page.locator('.account'),
    brand = page.locator('.brand');
  const before = await account.boundingBox();
  await page.getByRole('link', { name: 'Explore' }).scrollIntoViewIfNeeded();
  expect(await account.boundingBox()).toEqual(before);
  await expect(brand).toBeInViewport();
  await expect(account).toBeInViewport();
});

test('stable membership over successive frames at container boundaries', async ({ page }) => {
  for (const width of [960, 959, 640, 610, 600, 599, 390, 600, 610, 640, 960]) {
    const result = await page.evaluate(async (width) => {
      const shell = document.querySelector<HTMLElement>('ui-navigation-shell')!;
      shell.style.width = width + 'px';
      const frames = [];
      for (let i = 0; i < 6; i++) {
        await new Promise(requestAnimationFrame);
        const row = shell.querySelector<HTMLElement>('.actions [role=toolbar]')!;
        const visible = Array.from(row.children).filter((el) =>
          el.checkVisibility({ visibilityProperty: true }),
        );
        const rect = row.getBoundingClientRect();
        frames.push({
          order: visible.map((el) => el.textContent?.trim()).join('|'),
          fits:
            visible.length > 0 &&
            visible.every(
              (el) =>
                el.getBoundingClientRect().right <= rect.right + 1 &&
                el.getBoundingClientRect().left >= rect.left - 1,
            ),
        });
      }
      return frames;
    }, width);
    expect(
      result.slice(1).every((frame) => frame.fits),
      JSON.stringify({ width, result }),
    ).toBe(true);
    expect(new Set(result.slice(1).map((frame) => frame.order)).size).toBe(1);
  }
});

test('a custom nested panel uses the same overflow policy vertically', async ({ page }) => {
  await button(page, 'Shortcuts').click();
  const tools = page.getByRole('toolbar', { name: 'Quick actions' });
  await expect(tools).toHaveAttribute('aria-orientation', 'vertical');
  await tools.getByRole('button', { name: 'More' }).click();
  await expect(button(page, 'Edit layout')).toBeVisible();
  await page.keyboard.press('Escape');
  await button(page, 'Back').click();
  await expect(button(page, 'Shortcuts')).toBeFocused();
});
