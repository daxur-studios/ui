import { buildGallery } from './gallery.mjs';
import { spawnSync } from 'node:child_process';
import { pages } from './pages.mjs';

const selected = process.argv.slice(2);
const keys = selected.length ? selected : Object.keys(pages);
for (const key of keys) if (!Object.hasOwn(pages, key)) throw new Error('Unknown page ' + key);
for (const [index, key] of keys.entries()) {
  console.log(
    JSON.stringify({
      type: 'progress',
      done: index,
      total: keys.length,
      unit: 'pages',
      message: key,
    }),
  );
  if (pages[key].walkthrough) {
    try {
      const { recordWalkthrough } = await import('./record-walkthrough.mjs');
      await recordWalkthrough(key, pages[key]);
    } catch (error) {
      console.error(error);
      process.exitCode = 1;
    }
    continue;
  }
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
  if (run.status !== 0) process.exitCode = 1;
}

buildGallery();
