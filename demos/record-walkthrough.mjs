import { chromium } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { kokoroSpeech } from './kokoro-tts.mjs';

/** Match the other page recordings so the controls stay visible. */
const VIEWPORT = { width: 1440, height: 936 };
/** Use the public recorder from a host install or an explicitly supplied local checkout. */
export async function recordWalkthrough(key, { route, intro, walkthrough }) {
  const checkout = process.env.UI_DEMO_RECORDER;
  const { recordPage } = await import(
    checkout
      ? pathToFileURL(resolve(checkout, 'lib/index.mjs')).href
      : '@daxur-studios/stop-motion-ui'
  );
  // Some builds expose recordPage but only support manual segments.
  const cli = resolve(
    checkout || 'node_modules/@daxur-studios/stop-motion-ui',
    'bin/stop-motion-ui.mjs',
  );
  const doctor =
    recordPage &&
    JSON.parse(
      execFileSync(process.execPath, [cli, 'doctor', '--host-page', '--codec', 'h264', '--json'], {
        encoding: 'utf8',
        windowsHide: true,
      }),
    );
  if (!doctor?.features?.includes('guidedSteps'))
    throw new Error(
      'Set UI_DEMO_RECORDER to a Stop Motion UI checkout with guidedSteps. Check doctor --host-page --json.',
    );
  const baseURL = process.env.UI_DEMO_BASE_URL;
  if (!baseURL) throw new Error('Set UI_DEMO_BASE_URL to the running demo origin.');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: VIEWPORT, baseURL });
    await page.goto(route);
    await page.evaluate(() => document.fonts.ready);
    const steps = [{ id: 'opening', narration: intro }, ...(await walkthrough(page))];
    const result = await recordPage(
      page,
      { steps, audioProvider: kokoroSpeech() },
      { out: 'artifacts/videos/' + key, codec: 'h264' },
    );
    console.log(result.video, result.continuity);
  } finally {
    await browser.close();
  }
}
