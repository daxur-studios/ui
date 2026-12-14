import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { queuePages } from './queue-pages.mjs';
import { describeSteps, guidedRecipe } from './walkthrough-steps.mjs';
import { pages } from './pages.mjs';

test('only continuous recording is exclusive, with one take across all three tickets', () => {
  const calls = [];
  assert.equal(
    queuePages(['gantt-review', 'sigil', 'gantt-review'], (request) => {
      calls.push(request);
      return 0;
    }),
    0,
  );
  assert.deepEqual(
    calls.map(({ stage, mode }) => [stage, mode]),
    [
      ['narration', 'parallel'],
      ['recording', 'exclusive'],
      ['encoding', 'parallel'],
      ['screenshots', 'parallel'],
      ['narration', 'parallel'],
      ['recording', 'exclusive'],
      ['encoding', 'parallel'],
    ],
  );
  assert.equal(new Set(calls.slice(0, 3).map((c) => c.take)).size, 1);
  assert.notEqual(calls[0].take, calls[4].take);
});

for (const stage of ['narration', 'recording', 'encoding']) {
  test('a failed ' + stage + ' skips dependent work but still reports overall failure', () => {
    const calls = [];
    assert.equal(
      queuePages(['gantt-review', 'flight'], (request) => {
        calls.push(request.stage);
        return request.stage === stage ? 1 : 0;
      }),
      1,
    );
    assert.deepEqual(calls.slice(calls.indexOf(stage)), [stage, 'screenshots']);
  });

  for (const code of [3, 130, 143, -1]) {
    test('stop after ' + stage + ' exits ' + code, () => {
      const calls = [];
      assert.equal(
        queuePages(['gantt-review', 'flight'], (request) => {
          calls.push(request.stage);
          return request.stage === stage ? code : 0;
        }),
        code,
      );
      assert.equal(calls.at(-1), stage);
    });
  }
}

test('validate every slug before the first submission', () => {
  assert.throws(() => queuePages(['home', 'a&dir'], assert.fail), /Unknown page/);
});

/** Exercise the real entry point without launching a browser or submitting a ticket. */
function expectRefusal(keys, ticket, message, stage = '') {
  const result = spawnSync(process.execPath, ['demos/record-pages.mjs', ...keys], {
    encoding: 'utf8',
    windowsHide: true,
    env: { ...process.env, AE_QUEUE_TICKET: ticket, UI_DEMO_STAGE: stage, UI_DEMO_TAKE: '' },
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, message);
}

test('refuse nested jobs even for a single page', () => {
  expectRefusal(['gantt-review'], 'outer', /outside the queue/);
  expectRefusal(['sigil', 'flight'], 'outer', /outside the queue/);
  expectRefusal([], 'outer', /outside the queue/);
});

test('reject an invalid selection, missing take or worker with no ticket', () => {
  expectRefusal(['sigil', 'missing-page'], '', /Unknown page/);
  expectRefusal(['sigil'], '', /Missing queue ticket/, 'screenshots');
  expectRefusal(['sigil'], 'ticket', /Invalid page worker/, 'encoding');
});

test('use only the recording page for actions and reject narration drift before motion', async (t) => {
  const events = [];
  const page = {
    goto: async () => {},
    evaluate: async () => {},
    locator: () => ({ count: async () => 0 }),
  };
  const step = {
    id: 'move',
    target: { name: 'flight' },
    drag: { offset: { x: 5 } },
    narration: 'Move.',
    beforeDrop: () => events.push('preview'),
    ready: () => events.push('confirmed'),
  };
  pages.example = { route: '/example', intro: 'Start.', walkthrough: async () => [step] };
  t.after(() => {
    delete pages.example;
  });
  const steps = describeSteps([{ id: 'opening', narration: 'Start.' }, step]);
  const recipe = guidedRecipe({
    key: 'example',
    route: '/example',
    steps: JSON.parse(JSON.stringify(steps)),
    clips: ['1.wav', '2.wav'],
  });
  step.target = { name: 'recorded flight' };
  await recipe.ready(page);
  const action = recipe.steps[1];
  assert.equal(action.audio, '2.wav');
  assert.equal(action.target(), step.target);
  assert.deepEqual(action.drag, step.drag);
  await action.beforeDrop(page);
  await action.ready(page);
  assert.deepEqual(events, ['preview', 'confirmed']);
  step.narration = 'Changed.';
  await assert.rejects(recipe.ready(page), /changed after narration/);
});

test('reject a build overlay before requesting motion', async (t) => {
  pages.covered = { route: '/covered', intro: 'Test', walkthrough: async () => [] };
  t.after(() => {
    delete pages.covered;
  });
  const recipe = guidedRecipe({ key: 'covered', route: '/covered', steps: [], clips: [] });
  await assert.rejects(
    recipe.ready({
      goto: async () => {},
      evaluate: async () => {},
      locator: () => ({ count: async () => 1 }),
    }),
    /build errors/,
  );
});

test('a different take cannot be used for encoding or cleanup', async () => {
  const { checkCapture } = await import('./record-walkthrough.mjs');
  const { resolve, join } = await import('node:path');
  const dir = resolve('take-first');
  const runDir = join(dir, 'run-abc');
  const capture = {
    ok: true,
    action: 'capture',
    runDir,
    resultPath: join(runDir, 'result.json'),
    scenarioDir: join(runDir, 'scenario'),
    continuity: join(runDir, 'continuity.json'),
  };
  checkCapture(capture, dir);
  assert.throws(() => checkCapture(capture, resolve('take-second')), /does not match/);
  for (const field of ['scenarioDir', 'continuity', 'resultPath']) {
    assert.throws(
      () => checkCapture({ ...capture, [field]: resolve('take-second') }, dir),
      /does not match/,
    );
  }
});

test('gallery keeps the last usable video until the matching motion report exists', async (t) => {
  const { mkdirSync, mkdtempSync, writeFileSync, rmSync, readFileSync, utimesSync } =
    await import('node:fs');
  const { join } = await import('node:path');
  const { tmpdir } = await import('node:os');
  const { latestCapture, buildGallery } = await import('./gallery.mjs');
  const cwd = process.cwd();
  const root = mkdtempSync(join(tmpdir(), 'ui-gallery-'));
  t.after(() => {
    process.chdir(cwd);
    rmSync(root, { recursive: true, force: true });
  });
  process.chdir(root);
  const output = 'artifacts/videos';
  const key = 'gantt-review';
  const published = join(output, key, 'run-old');
  const pending = join(output, key, 'run-new');
  for (const dir of [published, pending]) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(
      join(dir, 'result.json'),
      JSON.stringify({ ok: true, audioClips: 1, durationSeconds: 1 }),
    );
    writeFileSync(join(dir, 'demo.mp4'), '');
    writeFileSync(join(dir, 'transcript.txt'), '');
  }
  utimesSync(join(published, 'result.json'), new Date(0), new Date(0));
  writeFileSync(join(published, 'continuity.json'), '[]');
  assert.equal(latestCapture(key).folder, key + '/run-old');
  writeFileSync(join(pending, 'continuity.json'), '[]');
  assert.equal(latestCapture(key).folder, key + '/run-new');
  const partial = join(output, 'sigil', 'run-partial');
  mkdirSync(partial, { recursive: true });
  writeFileSync(join(partial, 'result.json'), '{');
  buildGallery();
  const gallery = readFileSync(join(output, 'index.html'), 'utf8');
  assert.match(gallery, /gantt-review\/run-new\/demo.mp4/);
  assert.doesNotMatch(gallery, /run-partial|run-old/);
});
