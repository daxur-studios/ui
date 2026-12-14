import { buildGallery } from './gallery.mjs';
import { spawnSync } from 'node:child_process';
import { pages } from './pages.mjs';
import { INTERRUPTED, queuePages, stages } from './queue-pages.mjs';

const selected = process.argv.slice(2);
const keys = selected.length ? selected : Object.keys(pages);
for (const key of keys) if (!Object.hasOwn(pages, key)) throw new Error('Unknown page ' + key);

const { AE_QUEUE_TICKET, UI_DEMO_STAGE: stage, UI_DEMO_TAKE: take } = process.env;
if (stage || take) {
  if (!AE_QUEUE_TICKET)
    throw new Error('Missing queue ticket. Update the queue launcher before recording.');
  const [key] = keys;
  if (keys.length !== 1 || !stages(key).includes(stage) || !/^[a-f0-9-]{36}$/.test(take))
    throw new Error('Invalid page worker request.');
  if (stage === 'screenshots') {
    process.exitCode = screenshots(key);
  } else {
    const { recordWalkthrough } = await import('./record-walkthrough.mjs');
    try {
      await recordWalkthrough(key, stage, take);
    } catch (error) {
      console.error(error.message);
      process.exitCode = error.signal || error.status === INTERRUPTED ? INTERRUPTED : 1;
    }
  }
} else {
  if (AE_QUEUE_TICKET)
    throw new Error(
      'Start node demos/record-pages.mjs directly outside the queue. It queues each stage.',
    );
  // A shared host avoids two concurrent screenshot recipes starting a server on the same port.
  process.env.UI_DEMO_BASE_URL ??= 'http://daxur-studios-ui.localhost:4200';
  process.exitCode = queuePages(keys);
  buildGallery();
}

/** Screenshot timing is reconstructed. The whole run can share a GPU slot. */
function screenshots(key) {
  const run = spawnSync(
    process.execPath,
    [
      'node_modules/@daxur-studios/stop-motion-ui/bin/stop-motion-ui.mjs',
      'run',
      'demos/pages.demo.mjs',
      '--fps',
      // Keep the full narrated schedule within the recorder's 512 MiB frame budget.
      key.startsWith('gantt') ? '12' : '20',
      '--out',
      'artifacts/videos/' + key,
      '--json',
    ],
    { stdio: 'inherit', windowsHide: true, env: { ...process.env, UI_DEMO_PAGE: key } },
  );
  if (run.error) throw run.error;
  return run.status ?? INTERRUPTED;
}
