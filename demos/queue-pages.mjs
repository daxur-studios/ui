import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { pages } from './pages.mjs';

/** The launcher timed out before starting the work. */
const NEVER_STARTED = 3;
/** Signal exits may indicate a cancelled batch even when the launcher returns a number. */
const SIGNAL_EXIT = 128;
/** A cancelled ticket or interrupted launcher must stop the coordinator. */
export const INTERRUPTED = 130;

/** Only time-sensitive motion needs an uninterrupted machine. Stills use synthetic timing. */
export function stages(key) {
  return pages[key].walkthrough ? ['narration', 'recording', 'encoding'] : ['screenshots'];
}

/** Submit one stage and release its ticket before requesting the next one. */
function submitStage({ key, stage, take, mode }) {
  const args = [
    'queue',
    'run',
    '--' + mode,
    '--gpu',
    '--label',
    'UI-' + stage + '-' + key,
    '--',
    'node',
    'demos/record-pages.mjs',
    key,
  ];
  // The Windows npm shim needs cmd. Only fixed tokens and validated page slugs reach it.
  const windows = process.platform === 'win32';
  const run = spawnSync(
    windows ? 'cmd.exe' : 'ae',
    windows ? ['/d', '/c', 'ae.cmd', ...args] : args,
    {
      windowsHide: true,
      stdio: 'inherit',
      env: { ...process.env, UI_DEMO_STAGE: stage, UI_DEMO_TAKE: take },
    },
  );
  if (run.error) throw run.error;
  return run.status ?? INTERRUPTED;
}

/** Preserve independent diagnostics but never encode a failed or cancelled take. */
export function queuePages(keys, submit = submitStage) {
  for (const key of keys) {
    if (!/^[a-z0-9-]+$/.test(key) || !Object.hasOwn(pages, key))
      throw new Error('Unknown page ' + key);
  }
  let failed = false;
  for (const [index, key] of keys.entries()) {
    const take = randomUUID();
    for (const stage of stages(key)) {
      console.log(
        JSON.stringify({
          type: 'progress',
          done: index,
          total: keys.length,
          unit: 'pages',
          message: key + ' ' + stage,
        }),
      );
      const mode = stage === 'recording' ? 'exclusive' : 'parallel';
      const code = submit({ key, stage, take, mode });
      if (code === NEVER_STARTED || code >= SIGNAL_EXIT || code < 0) return code;
      if (code !== 0) {
        console.error('Page stage failed:', key, stage, code);
        failed = true;
        break;
      }
    }
  }
  return failed ? 1 : 0;
}
