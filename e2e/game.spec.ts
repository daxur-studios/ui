import { expect, test, type Page } from '@playwright/test';

/** Use accessible names rather than the implementation of the custom controls. */
const volume = (page: Page) => page.getByRole('slider', { name: 'Master volume' });
const mute = (page: Page) => page.getByRole('switch', { name: 'Mute all' });
const apply = (page: Page) => page.getByRole('button', { name: 'Apply' });
const crest = (page: Page) => page.locator('canvas[uiMetal=crest]');

for (const skin of ['sigil', 'flight']) {
  test.describe(skin, () => {
    test.beforeEach(async ({ page }) => {
      await page.goto('/game/' + skin);
      await expect(page.getByRole('heading', { name: 'Audio' })).toBeVisible();
      await expect(page.getByTestId('theme-picker')).toBeHidden();
    });
    test('keyboard changes touch the form on blur, mute locks values and reset restores defaults', async ({
      page,
    }) => {
      const level = volume(page);
      const field = page.locator('ui-game-level').first();
      await expect(field).toHaveClass(/ng-pristine/);
      await expect(field).toHaveClass(/ng-untouched/);
      await level.press('End');
      await expect(level).toHaveValue('100');
      await level.press('ArrowLeft');
      await expect(level).toHaveAttribute('aria-valuetext', '99%');
      await expect(field).toHaveClass(/ng-dirty/);
      await level.press('Tab');
      await expect(field).toHaveClass(/ng-touched/);
      await mute(page).press('Space');
      await expect(mute(page)).toBeChecked();
      for (const slider of await page.getByRole('slider').all())
        await expect(slider).toBeDisabled();
      await page.getByRole('button', { name: 'Reset' }).click();
      await expect(level).toBeEnabled();
      await expect(level).toHaveValue('82');
      await expect(mute(page)).not.toBeChecked();
      await expect(field).toHaveClass(/ng-pristine/);
    });
    test('drag, apply with muted values, discard a draft and restore after reload', async ({
      page,
    }) => {
      const level = volume(page);
      const box = (await level.boundingBox())!;
      const y = box.y + box.height / 2;
      await page.mouse.move(box.x + box.width * 0.82, y);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2, y, { steps: 6 });
      await page.mouse.up();
      await expect(level).toHaveValue('50');
      await mute(page).click();
      await apply(page).click();
      await expect(page.getByRole('status')).toHaveText('Saved on this device');
      await mute(page).click();
      await level.press('Home');
      await expect(level).toHaveValue('0');
      await page.reload();
      await expect(mute(page)).toBeChecked();
      await expect(level).toHaveValue('50');
      await expect(level).toBeDisabled();
      await mute(page).click();
      await expect(level).toBeEnabled();
    });
    for (const width of [320, 390, 768, 1440]) {
      test('both modes fit at ' + width, async ({ page }, info) => {
        await page.setViewportSize({ width, height: 844 });
        const surface = page.locator('ui-game-surface');
        const ink = () => surface.evaluate((el) => getComputedStyle(el).color);
        const dark = await ink();
        for (const mode of ['dark', 'light']) {
          if (mode === 'light') await page.getByRole('button', { name: 'Light mode' }).click();
          await expect(surface).toHaveAttribute('data-mode', mode);
          if (skin === 'sigil') await expect(crest(page)).toHaveAttribute('data-painted', '7');
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
          for (const control of await page.locator('form button,form input').all()) {
            const box = (await control.boundingBox())!;
            expect(box.x).toBeGreaterThanOrEqual(0);
            expect(box.x + box.width).toBeLessThanOrEqual(width);
            expect(box.height).toBeGreaterThanOrEqual(44);
            expect(await control.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
          }
          await expect(apply(page)).toBeEnabled();
          const label = (await apply(page).locator('span').boundingBox())!;
          const button = (await apply(page).boundingBox())!;
          expect(Math.abs(label.x + label.width / 2 - button.x - button.width / 2)).toBeLessThan(1);
          if (skin === 'flight') {
            const opacity = await page
              .locator('.orbit canvas')
              .evaluate(
                (canvas: HTMLCanvasElement) =>
                  canvas.getContext('2d')!.getImageData(canvas.width / 2, canvas.height / 2, 1, 1)
                    .data[3],
              );
            expect(opacity).toBe(255);
          }
          await info.attach(mode, {
            body: await page.screenshot({ fullPage: true }),
            contentType: 'image/png',
          });
        }
        expect(await ink()).not.toEqual(dark);
      });
    }
  });
}

test('changing style preserves an unsaved mix and light mode', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: /Cybersigil/ }).click();
  await volume(page).press('Home');
  await page.getByRole('button', { name: 'Light mode' }).click();
  await page.getByRole('link', { name: 'Flight' }).click();
  await expect(page).toHaveURL(/game\/flight$/);
  await expect(page.locator('ui-game-surface')).toHaveAttribute('data-mode', 'light');
  await expect(crest(page)).toHaveCount(0);
  await expect(volume(page)).toHaveValue('0');
  await expect(page.getByRole('status')).toHaveText('Unsaved changes');
});

test('generated chrome is nonblank, repeatable and changes independently of layout', async ({
  page,
}) => {
  await page.goto('/game/sigil');
  const star = crest(page);
  await expect(star).toHaveAttribute('data-painted', '7');
  // Clicking the seed button can scroll a short viewport. Compare document coordinates.
  const position = () =>
    volume(page).evaluate((el) => {
      const rect = el.getBoundingClientRect();
      return {
        x: rect.left + scrollX,
        y: rect.top + scrollY,
        width: rect.width,
        height: rect.height,
      };
    });
  const before = await position();
  const signature = () =>
    star.evaluate((el: HTMLCanvasElement) => {
      const pixels = el.getContext('2d')!.getImageData(0, 0, el.width, el.height).data;
      let ink = 0,
        highlights = 0,
        hash = 0;
      for (let i = 3; i < pixels.length; i += 4) {
        if (pixels[i] > 100) {
          ink++;
          if (pixels[i - 1] > 200) highlights++;
          hash = (Math.imul(hash, 31) + i) | 0;
        }
      }
      return { coverage: (ink * 4) / pixels.length, highlights: highlights / ink, hash };
    });
  const original = await signature();
  expect(original.coverage).toBeGreaterThan(0.04);
  expect(original.coverage).toBeLessThan(0.45);
  expect(original.highlights).toBeGreaterThan(0.04);
  await page.getByRole('button', { name: /New sigil/ }).click();
  await expect(star).toHaveAttribute('data-painted', '8');
  expect((await signature()).hash).not.toBe(original.hash);
  expect(await position()).toEqual(before);
  await page.reload();
  await expect(star).toHaveAttribute('data-painted', '7');
  expect(await signature()).toEqual(original);
});
