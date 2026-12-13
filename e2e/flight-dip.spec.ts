import { expect, test, type Page } from '@playwright/test';

/** Target one row so a neighbouring animation cannot satisfy a check. */
function master(page: Page) {
  const slider = page.getByRole('slider', { name: 'Master volume' });
  const dip = page.locator('ui-game-level').filter({ has: slider }).locator('ui-flight-dip');
  return { slider, dip, marker: dip.locator('ellipse:last-child') };
}

test('the wave follows the native thumb through hover, drag, keyboard and both limits', async ({
  page,
}, info) => {
  await page.goto('/game/flight');
  const { slider, dip, marker } = master(page);
  const box = (await slider.boundingBox())!;
  const middle = box.y + box.height / 2;
  const grip = await slider.evaluate((el) =>
    parseFloat(getComputedStyle(el).getPropertyValue('--ui-grip')),
  );
  const position = async (fraction: number) => {
    await expect(slider).toHaveValue(String(Math.round(fraction * 100)));
    const bend = (await marker.boundingBox())!;
    const centre = box.x + grip / 2 + (box.width - grip) * fraction;
    expect(Math.abs(bend.x + bend.width / 2 - centre)).toBeLessThan(1);
    expect(bend.x).toBeGreaterThanOrEqual(box.x);
    expect(bend.x + bend.width).toBeLessThanOrEqual(box.x + box.width);
  };
  await expect(dip).toHaveAttribute('data-style', 'adaptive');
  await expect(marker).toHaveCSS('opacity', '0');
  await slider.hover();
  await expect(marker).toHaveCSS('opacity', '1');
  expect((await marker.boundingBox())!.height).toBeGreaterThan(30);
  await position(0.82);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 4, middle, { steps: 6 });
  await page.mouse.move(box.x + box.width / 2, middle, { steps: 6 });
  await position(0.5);
  await info.attach('Wave at half volume', {
    body: await page.screenshot(),
    contentType: 'image/png',
  });
  await page.mouse.up();
  await page.mouse.move(0, 0);
  await expect(marker).toHaveCSS('opacity', '0');
  await slider.press('Home');
  await expect(marker).toHaveCSS('opacity', '1');
  await position(0);
  await slider.press('End');
  await position(1);
  await slider.press('Tab');
  await expect(marker).toHaveCSS('opacity', '0');
  await page.getByRole('switch', { name: 'Mute all' }).click();
  await slider.hover();
  await expect(slider).toBeDisabled();
  await expect(marker).toHaveCSS('opacity', '0');
});

for (const style of ['adaptive', 'wave']) {
  test(style + ' grows and relaxes the same anchored fin as the bend passes', async ({ page }) => {
    await page.goto('/game/flight?level=' + style);
    const { slider, dip, marker } = master(page);
    const box = (await slider.boundingBox())!;
    const grip = await slider.evaluate((el) =>
      parseFloat(getComputedStyle(el).getPropertyValue('--ui-grip')),
    );
    const dragTo = async (percent: number) => {
      const x = box.x + grip / 2 + ((box.width - grip) * percent) / 100;
      await page.mouse.move(x, box.y + box.height / 2);
      await expect(slider).toHaveValue(String(percent));
      await dip.evaluate(async (el) => {
        await Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished));
      });
    };
    await slider.hover();
    await expect(marker).toHaveCSS('opacity', '1');
    await page.mouse.down();
    await dragTo(50);
    // Keep the actual DOM node. Looking up the active fin each time would miss a sliding group.
    const fin = await marker.elementHandle();
    const sample = () =>
      fin!.evaluate((element) => {
        const node = element as SVGEllipseElement;
        const rect = node.getBoundingClientRect();
        return {
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
          width: node.getBBox().width,
          height: node.getBBox().height,
          tilt: getComputedStyle(node).transform,
        };
      });
    const cool = dip.locator('ellipse[cx="306"]');
    const warm = dip.locator('ellipse[cx="300"]');
    await expect(cool).toHaveAttribute('fill', /-cool\)/);
    await expect(warm).toHaveAttribute('fill', /-accent\)/);
    const crest = await sample();
    await dragTo(39);
    await expect(cool).toHaveAttribute('fill', /-cool\)/);
    await expect(warm).toHaveAttribute('fill', /-metal\)/);
    const before = await sample();
    await dragTo(55);
    const after = await sample();
    await page.mouse.up();
    expect(before.x).toBeCloseTo(crest.x, 1);
    expect(after.x).toBeCloseTo(crest.x, 1);
    expect(before.y).toBeGreaterThan(crest.y);
    expect(after.y).toBeLessThan(crest.y);
    expect(before.height).toBeLessThan(after.height);
    expect(after.height).toBeLessThan(crest.height);
    expect(before.width).toBeLessThan(after.width);
    expect(after.width).toBeLessThan(crest.width);
    expect(before.tilt).not.toBe(after.tilt);
  });
}

test('reduced motion changes state immediately and forced colours expose the native range', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/game/flight');
  const { slider, dip, marker } = master(page);
  await slider.press('ArrowLeft');
  await expect(marker).toHaveCSS('transition-duration', '0s');
  await expect(marker).toHaveCSS('opacity', '1');
  await page.emulateMedia({ forcedColors: 'active' });
  await expect(dip).toBeHidden();
  await expect(slider).toHaveCSS('opacity', '1');
  await slider.press('ArrowRight');
  await expect(slider).toHaveValue('82');
});

test.describe('touch', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 360, height: 800 } });
  test('a horizontal swipe opens the wave only while a finger is down', async ({ page }) => {
    await page.goto('/game/flight');
    const { slider, marker } = master(page);
    const box = (await slider.boundingBox())!;
    const session = await page.context().newCDPSession(page);
    const point = (fraction: number) => ({
      x: box.x + fraction * box.width,
      y: box.y + box.height / 2,
    });
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [point(0.82)],
    });
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [point(0.64)],
    });
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [point(0.5)],
    });
    await expect(marker).toHaveCSS('opacity', '1');
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(slider).toHaveValue('50');
    await expect(marker).toHaveCSS('opacity', '0');
    await slider.tap({ position: { x: 1, y: box.height / 2 } });
    await expect(slider).toHaveValue('0');
    await expect(marker).toHaveCSS('opacity', '0');
  });
});

for (const style of ['wave', 'glide', 'fold']) {
  test(
    'fixed ' + style + ' keeps its shape through interaction and skin changes',
    async ({ page }, info) => {
      await page.goto('/game/flight?level=' + style);
      const { slider, dip, marker } = master(page);
      await expect(dip).toHaveAttribute('data-style', style);
      if (style === 'wave') await expect(marker).toHaveCSS('opacity', '1');
      else await expect(dip.locator('ellipse')).toHaveCount(0);
      await expect(dip.locator('path')).toHaveCount(style === 'fold' ? 3 : 1);
      await slider.press('ArrowLeft');
      await expect(slider).toHaveValue('81');
      await info.attach(style, {
        body: await page.locator('ui-game-level').first().screenshot(),
        contentType: 'image/png',
      });
      await page.getByRole('link', { name: 'Cybersigil' }).click();
      await expect(dip).toHaveCount(0);
      await page.getByRole('link', { name: 'Flight' }).click();
      await expect(dip).toHaveAttribute('data-style', style);
      await expect(slider).toHaveValue('81');
    },
  );
}
