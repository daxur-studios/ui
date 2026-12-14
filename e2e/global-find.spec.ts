import { test, expect, type Page } from '@playwright/test';
import { activities, makeRoster } from '../projects/demo/src/app/gantt/roster';
import { seekCrew } from '../projects/demo/src/app/gantt/roster-source';

const bar = (page: Page, id: string) => page.locator('[data-id="' + id + '"]');
async function open(page: Page, mode = '') {
  await page.goto('/gantt' + mode);
  await expect(page.getByLabel('Find across timeline', { exact: true }).first()).toBeVisible();
  await page.keyboard.press('Control+f');
  const search = page.getByLabel('Search all bars');
  await expect(search).toBeFocused();
  return search;
}
test('find loads a distant row and future activity, crosses dates both ways and keeps focus', async ({
  page,
}) => {
  const search = await open(page, '?view=crew');
  await page.getByLabel('Find from date').fill('2027-01-01');
  await search.fill('C5000 DX 614');
  await search.press('Enter');
  await expect(bar(page, 'C5000/21/DX 614').locator('.located')).toBeVisible();
  await expect(search).toBeFocused();
  await search.press('Enter');
  await expect(bar(page, 'C5000/22/DX 614')).toBeVisible();
  await search.press('Shift+Enter');
  await expect(bar(page, 'C5000/21/DX 614')).toBeVisible();
  await search.fill('C5000 DX 105');
  await search.press('Enter');
  await expect(page.getByRole('search')).toContainText('No matches');
  await search.press('Escape');
  await expect(search).toBeHidden();
});
test('global flight search reveals a filtered booking across dates without losing the filter', async ({
  page,
}) => {
  const search = await open(page, '?q=DX220&period=week');
  await search.fill('DX 105');
  await search.press('Enter');
  await expect(bar(page, 'DX 105').locator('.current')).toBeVisible();
  await search.press('Enter');
  await expect(bar(page, '1/DX 105').locator('.current')).toBeVisible();
  await search.press('Escape');
  await expect(page.getByLabel('Filter timeline')).toHaveValue('DX220');
  await expect(bar(page, '1/DX 105')).toHaveCount(0);
  await expect(bar(page, '1/DX 220')).toBeVisible();
});
test('phone find by frame wraps and respects modal keyboard ownership', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  const search = await open(page, '?view=video');
  await search.fill('cut');
  await search.press('Enter');
  await expect(bar(page, 'M01')).toBeVisible();
  await search.press('Shift+Enter');
  await expect(bar(page, 'M02').locator('.current')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await search.press('Escape');
  await bar(page, 'M02').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Control+f');
  await expect(search).toBeHidden();
});
test('HTTP roster handles partial failure and retries, then seeks without downloading intermediate rows', async ({
  page,
}) => {
  const people = makeRoster();
  let failed = false;
  const blocks: number[] = [];
  await page.route('**/api/gantt/crew/page', async (route) => {
    const tile = route.request().postDataJSON();
    blocks.push(tile.first);
    if (!failed && tile.first === 0 && tile.from === 0) {
      failed = true;
      await route.fulfill({ status: 503 });
      return;
    }
    await route.fulfill({ json: activities(people, tile, tile.overview) });
  });
  await page.route('**/api/gantt/crew/find', async (route) => {
    await route.fulfill({ json: seekCrew(people, route.request().postDataJSON()) });
  });
  await page.goto('/gantt?view=crew&source=http');
  await expect(page.getByRole('alert')).toContainText('Roster incomplete');
  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(bar(page, 'C0001/0/Ready')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.getByRole('button', { name: 'Find across timeline' }).click();
  const q = page.getByLabel('Search all bars');
  await q.fill('C5000 DX 614');
  await q.press('Enter');
  await expect(bar(page, 'C5000/0/DX 614')).toBeVisible();
  expect(blocks.every((x) => x < 100 || x > 4900)).toBe(true);
  expect(blocks.length).toBeLessThan(25);
});
