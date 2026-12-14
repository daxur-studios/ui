import { pages } from './pages.mjs';
import assert from 'node:assert/strict';

/** Match the other page recordings so the controls stay visible. */
export const VIEWPORT = { width: 1440, height: 936 };

/** Build locators on the current browser page and check the initial fixture. */
export async function openSteps(page, key) {
  const { route, intro, walkthrough } = pages[key];
  await page.goto(route);
  await page.evaluate(() => document.fonts.ready);
  const steps = await walkthrough(page);
  if (await page.locator('vite-error-overlay').count())
    throw new Error('Demo build errors cover the page. Check the shared host before recording.');
  return [{ id: 'opening', narration: intro }, ...steps];
}

/** Only data crosses the queue. Locators and actions must stay on their own page. */
export function describeSteps(steps) {
  return steps.map(({ target, ready, beforeDrop, ...data }) => ({
    ...data,
    target: Boolean(target),
    ready: Boolean(ready),
    beforeDrop: Boolean(beforeDrop),
  }));
}

/** The standalone recorder needs narration before it creates the Chromium page. */
export function guidedRecipe({ key, route, baseURL, steps, clips }) {
  let live;
  return {
    viewport: VIEWPORT,
    baseURL,
    async ready(page) {
      assert.equal(pages[key].route, route, 'Route changed after narration');
      live = await openSteps(page, key);
      assert.deepEqual(describeSteps(live), steps, 'Walkthrough changed after narration');
    },
    steps: steps.map(({ target, ready, beforeDrop, ...data }, index) => ({
      ...data,
      audio: clips[index],
      target: target ? () => live[index].target : undefined,
      ready: ready ? (page) => live[index].ready(page) : undefined,
      beforeDrop: beforeDrop ? (page) => live[index].beforeDrop(page) : undefined,
    })),
  };
}
