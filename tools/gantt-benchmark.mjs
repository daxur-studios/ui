import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, writeFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { cpus } from 'node:os';

/** Serve the built files entirely through Playwright so hot reload cannot invalidate samples. */
const BUILD = 'artifacts/gantt/production/browser';
/** Benchmark output stays separate from interaction tests. */
const REPORTS = 'artifacts/gantt/reports';
/** Match the desktop geometry in the roster interaction suite. */
const VIEWPORT = { width: 1360, height: 930 };
/** Revisit the same tiles to distinguish cache warming from continued growth. */
const PASSES = 3;
/** Cross the native recenter threshold from either side, even after a previous pan. */
const PAN_PX = 18000;
/** Travel through five blocks of 32 crew members at the demo's lane height. */
const ROW_TRAVEL = 160 * 80;
/** Exercise both the daily detail view and the denser weekly overview. */
const TRIPS = [
  { name: 'day rows', x: 0, y: ROW_TRAVEL },
  { name: 'day time', x: PAN_PX, y: 0 },
  { name: 'week time', x: PAN_PX, y: 0 },
];
/** Bound failed searches so missing labels cannot hang the run. */
const FIND_TIMEOUT_MS = 10000;
/** Same DOM limits as the roster browser regressions. */
const DOM_LIMITS = { rows: 12, bars: 75 };
/** Each timed pass includes the outbound and return journeys. */
const LEG_MS = 3000;
/** Use a separate line for conspicuous stalls regardless of display refresh. */
const SLOW_MS = 50;
/** Measure a distant flight then return to the initial rotation. */
const SEARCHES = [
  ['C5000 DX 614', '2027-01-01', 'C5000/21/DX 614'],
  ['C0001 DX 104', '2026-12-13', 'C0001/0/DX 104'],
];
/** Sample different rows and dates repeatedly, always ending on the same row. */
const SEARCH_ROUNDS = 5;
/** Capture progress for long unattended runs. */
const TOTAL = PASSES * TRIPS.length + SEARCH_ROUNDS;
let done = 0;
function progress(message) {
  console.log(JSON.stringify({ type: 'progress', done: ++done, total: TOTAL, message }));
}

/** Nearest rank avoids interpolating synthetic stalls into small samples. */
function stats(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const at = (p) => +sorted[Math.ceil(p * sorted.length) - 1].toFixed(1);
  return { count: sorted.length, medianMs: at(0.5), p95Ms: at(0.95), maxMs: at(1) };
}

async function memory(session) {
  await session.send('HeapProfiler.collectGarbage');
  const { usedSize } = await session.send('Runtime.getHeapUsage');
  const { nodes, jsEventListeners } = await session.send('Memory.getDOMCounters');
  return { jsMiB: +(usedSize / (1024 * 1024)).toFixed(2), nodes, jsEventListeners };
}

/** Request a fixed distance over wall time, even when frames are missed. */
async function scroll(page, trip) {
  const result = await page.locator('ui-gantt .viewport').evaluate(
    async (el, { x, y, leg }) => {
      const tick = () => new Promise(requestAnimationFrame);
      const first = () => el.querySelector('[data-person]')?.dataset.person;
      const frames = [];
      let far, changedDate;
      const origin = el.querySelector('[data-id^="C0001/0/"]')?.dataset.id;
      const atOrigin = () => !!origin && !!el.querySelector('[data-id="' + origin + '"]');
      let rows = 0,
        bars = 0,
        empty = 0,
        resets = 0;
      for (const direction of [1, -1]) {
        let moved = 0;
        let previous = await tick();
        let lastX = el.scrollLeft;
        const start = previous;
        while (moved < 1) {
          const now = await tick();
          frames.push(now - previous);
          previous = now;
          const fraction = Math.min(1, (now - start) / leg);
          const delta = (n) => direction * (Math.round(n * fraction) - Math.round(n * moved));
          const before = el.scrollLeft;
          const count = el.querySelectorAll('.bar').length;
          rows = Math.max(rows, el.querySelectorAll('[data-person]').length);
          bars = Math.max(bars, count);
          if (!count) empty++;
          if (x && direction * (before - lastX) < 0) resets++;
          lastX = before + delta(x);
          el.scrollBy(delta(x), delta(y));
          moved = fraction;
        }
        frames.push((await tick()) - previous);
        await tick();
        if (direction === 1) {
          far = first();
          changedDate = !atOrigin();
        }
      }
      return {
        frames,
        rows,
        bars,
        empty,
        resets,
        far,
        home: first(),
        top: el.scrollTop,
        changedDate,
        restored: atOrigin(),
      };
    },
    { ...trip, leg: LEG_MS },
  );
  const { frames, ...checks } = result;
  assert.equal(checks.home, 'C0001');
  assert.equal(checks.top, 0);
  assert.ok(checks.restored, 'Did not return to the opening activity');
  if (trip.y) assert.equal(checks.far, 'C0161');
  if (trip.x) assert.ok(checks.changedDate && checks.resets >= 1, 'Expected a native recenter');
  assert.ok(checks.rows > 0 && checks.rows < DOM_LIMITS.rows, JSON.stringify(checks));
  assert.ok(checks.bars > 0 && checks.bars < DOM_LIMITS.bars, JSON.stringify(checks));
  const elapsed = frames.reduce((sum, n) => sum + n, 0);
  return {
    ...stats(frames),
    rafHz: +((frames.length * 1000) / elapsed).toFixed(1),
    slowFrames: frames.filter((ms) => ms > SLOW_MS).length,
    ...checks,
    frames,
  };
}

/** Measure from the real Enter key event to a frame after the correct highlight enters the viewport. */
async function search(page, [term, date, id]) {
  await page.getByLabel('Find from date').fill(date);
  const field = page.getByLabel('Search all bars');
  await field.fill(term);
  await field.evaluate(
    (el, { target, timeoutMs }) => {
      window.searchSample = new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('Missing flight ' + target)), timeoutMs);
        el.addEventListener(
          'keydown',
          () => {
            const start = performance.now();
            function check() {
              const hit = document.querySelector('[data-id="' + target + '"] .located');
              if (hit) {
                const box = hit.getBoundingClientRect();
                const view = hit.closest('.viewport').getBoundingClientRect();
                if (
                  box.width &&
                  box.height &&
                  box.bottom > view.top &&
                  box.top < view.bottom &&
                  box.right > view.left &&
                  box.left < view.right
                ) {
                  clearTimeout(timeout);
                  requestAnimationFrame(() => resolve(performance.now() - start));
                  return;
                }
              }
              requestAnimationFrame(check);
            }
            requestAnimationFrame(check);
          },
          { once: true },
        );
      });
    },
    { target: id, timeoutMs: FIND_TIMEOUT_MS },
  );
  await field.press('Enter');
  return page.evaluate(() => window.searchSample);
}

const assets = new Set(
  (await readdir(BUILD, { recursive: true })).map((key) => key.replaceAll('\\', '/')),
);
const browser = await chromium.launch();
const errors = [];
try {
  const report = {
    date: new Date().toISOString(),
    browser: browser.version(),
    cpu: cpus()[0].model,
    viewport: VIEWPORT,
    legMs: LEG_MS,
    slowMs: SLOW_MS,
    scenarios: [],
  };
  const page = await browser.newPage({ viewport: VIEWPORT });
  page.on('pageerror', (error) => errors.push(error.message));
  const session = await page.context().newCDPSession(page);
  await page.route('**/*', (route) => {
    const { pathname, origin } = new URL(route.request().url());
    const key = pathname === '/gantt' ? 'index.html' : pathname.slice(1);
    return origin === 'http://roster.test' && assets.has(key)
      ? route.fulfill({ path: join(BUILD, key) })
      : route.abort();
  });
  async function open(week = false) {
    await page.goto('http://roster.test/gantt?view=crew' + (week ? '&z=0' : ''));
    await page.locator('[data-id="C0001/0/' + (week ? 'duty' : 'Ready') + '"]').waitFor();
    await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
  }
  for (const trip of TRIPS) {
    await open(trip.name === 'week time');
    const runs = [];
    const heap = [await memory(session)];
    for (let pass = 0; pass < PASSES; pass++) {
      const run = await scroll(page, trip);
      heap.push(await memory(session));
      runs.push(run);
      const { frames, ...summary } = run;
      console.log(trip.name, JSON.stringify(summary), heap.at(-1).jsMiB, 'MiB');
      progress(trip.name);
    }
    report.scenarios.push({ trip, heap, runs });
  }
  await open();
  await page.keyboard.press('Control+f');
  const samples = [];
  for (let round = 0; round < SEARCH_ROUNDS; round++) {
    for (const query of SEARCHES) samples.push(await search(page, query));
    progress('Find distant flights');
  }
  report.search = { ...stats(samples), queries: SEARCHES, samples };
  assert.deepEqual(errors, []);
  await mkdir(REPORTS, { recursive: true });
  const path = join(REPORTS, report.date.replaceAll(':', '-') + '.json');
  await writeFile(path, JSON.stringify(report, null, 2));
  console.log('Find', stats(samples), path);
} finally {
  await browser.close();
}
