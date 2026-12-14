import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve, dirname, basename } from 'node:path';
import { kokoroSpeech } from './kokoro-tts.mjs';
import { pages } from './pages.mjs';
import { describeSteps, openSteps, VIEWPORT } from './walkthrough-steps.mjs';

/** Reuse the recorder's normalized WAV cache. Only shared preparation may synthesize speech. */
async function prepareClips(steps, root, dir) {
  const provider = kokoroSpeech();
  const { id, version, options } = provider;
  const cache = join(root, '.audio-cache');
  mkdirSync(cache, { recursive: true });
  const clips = [];
  for (const { narration: text } of steps) {
    if (!text) throw new Error('Expected narration for every guided step');
    const hash = createHash('sha256')
      .update(JSON.stringify({ text, id, version, options }))
      .digest('hex');
    const clip = join(cache, hash + '.wav');
    if (!existsSync(clip)) {
      const outputPath = join(dir, hash + '.wav');
      const generated = await provider.synthesize({ text, options, outputPath });
      const temporary = join(dir, hash + '.pcm.wav');
      execFileSync(
        'ffmpeg',
        ['-loglevel', 'error', '-i', generated, '-vn', '-c:a', 'pcm_s16le', temporary],
        { windowsHide: true },
      );
      renameSync(temporary, clip);
      rmSync(outputPath, { force: true });
    }
    clips.push(clip);
    console.log(
      JSON.stringify({
        type: 'progress',
        done: clips.length,
        total: steps.length,
        unit: 'clips',
        message: 'Narration',
      }),
    );
  }
  return clips;
}

/** Let the recorder own its browser and keep its diagnostics visible on failed stages. */
function run(recorder, args, prepared) {
  const cli = join(recorder, 'bin/stop-motion-ui.mjs');
  try {
    return JSON.parse(
      execFileSync(process.execPath, [cli, ...args, '--codec', 'h264', '--json'], {
        stdio: ['ignore', 'pipe', 'inherit'],
        encoding: 'utf8',
        windowsHide: true,
        env: { ...process.env, UI_DEMO_PREPARED: prepared },
      }),
    );
  } catch (error) {
    if (error.stdout) console.error(error.stdout);
    throw error;
  }
}

/** Only the current take's capture may be rendered or have its temporary frames retired. */
export function checkCapture(capture, dir) {
  if (
    !capture.ok ||
    capture.action !== 'capture' ||
    !/^run-[a-zA-Z0-9]+$/.test(basename(capture.runDir)) ||
    dirname(capture.runDir) !== dir ||
    capture.resultPath !== join(capture.runDir, 'result.json') ||
    capture.scenarioDir !== join(capture.runDir, 'scenario') ||
    capture.continuity !== join(capture.runDir, 'continuity.json')
  )
    throw new Error('Capture does not match this take.');
}

/** Each worker receives the exact take ID. Never search for the latest recording. */
export async function recordWalkthrough(key, stage, take) {
  const root = resolve('artifacts/videos', key);
  const dir = join(root, 'take-' + take);
  const prepared = join(dir, 'prepared.json');
  const captured = join(dir, 'captured.json');
  const recorder = resolve(
    process.env.UI_DEMO_RECORDER || 'node_modules/@daxur-studios/stop-motion-ui',
  );
  const baseURL = process.env.UI_DEMO_BASE_URL;
  console.log(stage, dir);
  if (stage === 'narration') {
    mkdirSync(root, { recursive: true });
    mkdirSync(dir);
    const doctor = run(recorder, ['doctor'], prepared);
    if (!doctor.features?.includes('guidedSteps'))
      throw new Error('Set UI_DEMO_RECORDER to a Stop Motion UI package with guidedSteps.');
    const browser = await chromium.launch();
    let steps;
    try {
      const page = await browser.newPage({ viewport: VIEWPORT, baseURL });
      steps = describeSteps(await openSteps(page, key));
    } finally {
      await browser.close();
    }
    const clips = await prepareClips(steps, root, dir);
    writeFileSync(
      prepared,
      JSON.stringify({ key, take, recorder, baseURL, route: pages[key].route, steps, clips }),
    );
    return;
  }

  const plan = JSON.parse(readFileSync(prepared, 'utf8'));
  if (
    plan.key !== key ||
    plan.take !== take ||
    plan.recorder !== recorder ||
    plan.baseURL !== baseURL
  )
    throw new Error('Prepared walkthrough belongs to another take or recorder.');
  if (stage === 'recording') {
    const capture = run(
      recorder,
      ['capture', 'demos/walkthrough.video.mjs', '--out', dir],
      prepared,
    );
    checkCapture(capture, dir);
    if (!existsSync(capture.continuity)) throw new Error('Missing guided motion checks.');
    writeFileSync(captured, JSON.stringify(capture), { flag: 'wx' });
    return;
  }

  const capture = JSON.parse(readFileSync(captured, 'utf8'));
  checkCapture(capture, dir);
  const result = run(recorder, ['render', capture.scenarioDir, '--out', root], prepared);
  if (
    !result.ok ||
    result.scenarioDir !== capture.scenarioDir ||
    result.audioClips !== plan.steps.length
  )
    throw new Error('Unexpected source or incomplete narration in rendered video.');

  // Publish the continuity report last. Incomplete exports never replace a working gallery entry.
  const continuity = join(result.runDir, 'continuity.json');
  copyFileSync(capture.continuity, continuity + '.tmp');
  rmSync(join(capture.scenarioDir, 'frames'), { recursive: true });
  for (const entry of [capture, { ...result, continuity }]) {
    writeFileSync(
      entry.resultPath + '.tmp',
      JSON.stringify({ ...entry, sourceRetained: false }, null, 2),
    );
    renameSync(entry.resultPath + '.tmp', entry.resultPath);
  }
  renameSync(continuity + '.tmp', continuity);
  console.log(result.video, continuity);
}
