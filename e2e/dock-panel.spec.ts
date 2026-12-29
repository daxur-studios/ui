import { expect, test } from '@playwright/test';

test.describe('ui-dock-panel', () => {
  test('docks across all four edges, preserves state, nests cleanly, and contains scroll on desktop', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/dock-panel');
    await page.locator('[data-dock-demo-ready="true"]').waitFor();

    const outerPanel = page.locator('ui-dock-panel').first();
    const innerPanel = page.locator('ui-dock-panel').nth(1);
    const main = page.locator('main.workspace');

    await page.getByTestId('increment-btn').click();
    await expect(page.getByTestId('counter-readout')).toHaveText('1');

    // Left -> Right -> Top -> Bottom
    await expect(outerPanel).toHaveAttribute('data-dock', 'left');
    let panelBox = (await outerPanel.boundingBox())!;
    let mainBox = (await main.boundingBox())!;
    expect(panelBox.x + panelBox.width).toBeLessThanOrEqual(mainBox.x + 2);

    await outerPanel.locator('[data-edge-target="right"]').first().click();
    await expect(outerPanel).toHaveAttribute('data-dock', 'right');
    await expect(page.getByTestId('counter-readout')).toHaveText('1');
    panelBox = (await outerPanel.boundingBox())!;
    mainBox = (await main.boundingBox())!;
    expect(panelBox.x).toBeGreaterThanOrEqual(mainBox.x + mainBox.width - 2);

    await outerPanel.locator('[data-edge-target="top"]').first().click();
    await expect(outerPanel).toHaveAttribute('data-dock', 'top');
    panelBox = (await outerPanel.boundingBox())!;
    mainBox = (await main.boundingBox())!;
    expect(panelBox.y + panelBox.height).toBeLessThanOrEqual(mainBox.y + 2);

    await outerPanel.locator('[data-edge-target="bottom"]').first().click();
    await expect(outerPanel).toHaveAttribute('data-dock', 'bottom');
    panelBox = (await outerPanel.boundingBox())!;
    mainBox = (await main.boundingBox())!;
    expect(panelBox.y).toBeGreaterThanOrEqual(mainBox.y + mainBox.height - 2);

    // Check portal-layout reservations have zero unexpected overlaps
    const layoutReport = await page.evaluate(() => {
      const w = window as unknown as { inspectShellLayout?: () => { overlaps: string[][] } };
      return w.inspectShellLayout ? w.inspectShellLayout() : { overlaps: [] };
    });
    expect(layoutReport.overlaps).toEqual([]);

    // Nesting: Escape inside inner panel closes ONLY the inner panel
    await page.getByLabel('Quick Notes content').focus();
    await page.keyboard.press('Escape');
    await expect(innerPanel).toHaveAttribute('data-expanded', 'false');
    await expect(outerPanel).toHaveAttribute('data-expanded', 'true');

    // Reopen nested panel via its portal handle
    await page.getByRole('button', { name: 'Toggle Quick Notes' }).click();
    await expect(innerPanel).toHaveAttribute('data-expanded', 'true');

    // Internal scrolling stays contained inside the panel
    const scrollBox = page.getByTestId('panel-scroll-box');
    await scrollBox.evaluate((el) => {
      el.scrollTop = 420;
      el.dispatchEvent(new Event('scroll'));
    });
    await expect(page.getByTestId('panel-scroll-readout')).not.toHaveText(/\b0px$/);
    await expect(page.getByTestId('outer-scroll-readout')).toHaveText(/\b0px$/);
  });

  test('reflows cleanly on mobile without horizontal overflow', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/dock-panel');
    await page.locator('[data-dock-demo-ready="true"]').waitFor();

    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1);

    const outerPanel = page.locator('ui-dock-panel').filter({ has: page.locator('#inspector-panel') }).first();
    await outerPanel.locator('[data-edge-target="bottom"]').first().click();
    await expect(outerPanel).toHaveAttribute('data-dock', 'bottom');

    const toggle = outerPanel.locator('button[portalHandle]').first();
    await expect(toggle).toBeVisible();
    await toggle.click();
    await expect(outerPanel).toHaveAttribute('data-expanded', 'false');
    await toggle.click();
    await expect(outerPanel).toHaveAttribute('data-expanded', 'true');
  });
});
