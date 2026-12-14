import {
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
  mkdirSync,
  renameSync,
} from 'node:fs';
import { randomUUID } from 'node:crypto';
import { pages } from './pages.mjs';

/** Ignore failed and silent reruns, and old stills for continuous stories. */
export function latestCapture(key) {
  const root = 'artifacts/videos';
  const dir = root + '/' + key;
  if (!existsSync(dir)) return;
  const runs = readdirSync(dir)
    .filter((name) => name.startsWith('run-') && existsSync(dir + '/' + name + '/result.json'))
    .sort(
      (a, b) =>
        statSync(dir + '/' + b + '/result.json').mtimeMs -
        statSync(dir + '/' + a + '/result.json').mtimeMs,
    );
  for (const run of runs) {
    const folder = key + '/' + run;
    const path = root + '/' + folder;
    if (pages[key].walkthrough && !existsSync(path + '/continuity.json')) continue;
    let result;
    try {
      result = JSON.parse(readFileSync(path + '/result.json', 'utf8'));
    } catch (error) {
      // A parallel screenshot run may still be writing its result.
      if (error instanceof SyntaxError) continue;
      throw error;
    }
    if (
      result.ok &&
      result.audioClips &&
      existsSync(path + '/demo.mp4') &&
      existsSync(path + '/transcript.txt')
    )
      return { folder, result, path };
  }
}

/** Present the latest successful narrated capture per route. Relative paths keep the gallery portable. */
export function buildGallery() {
  const root = 'artifacts/videos';
  mkdirSync(root, { recursive: true });
  const cards = [];
  for (const key of Object.keys(pages)) {
    const capture = latestCapture(key);
    if (!capture) continue;
    const { folder, result } = capture;
    const title = key === 'sigil' ? 'Cybersigil' : key.replaceAll('-', ' ');
    const size = statSync(root + '/' + folder + '/demo.mp4').size;
    cards.push(`<article><h2>${title}</h2><video controls playsinline preload="metadata" src="${folder}/demo.mp4"></video>
      <p>${result.durationSeconds.toFixed(1)} s · ${(size / 1e6).toFixed(2)} MB · H.264 / AAC &nbsp; <a href="${folder}/transcript.txt">Transcript</a> &nbsp; <a href="${folder}/demo.mp4">MP4</a></p></article>`);
  }
  // Readers should always get a complete document, including during concurrent batches.
  const temporary = root + '/index-' + randomUUID() + '.tmp';
  writeFileSync(
    temporary,
    `<!doctype html><html lang="en"><meta charset="utf-8">
  <title>Daxur UI walkthroughs</title><meta name="viewport" content="width=device-width,initial-scale=1">
  <style>body{max-width:1400px;margin:5vw auto;padding:0 4vw;background:#080f1c;color:#eff6ff;font:16px system-ui}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,480px),1fr));gap:2vw}video{width:100%;background:black}a{color:#94dbff}p{font-size:14px;color:#adc2d8}h2{text-transform:capitalize;font-weight:500}</style>
  <h1>Daxur UI walkthroughs</h1><main>${cards.join('')}</main></html>`,
  );
  renameSync(temporary, root + '/index.html');
  console.log('Gallery ready for ' + cards.length + ' of ' + Object.keys(pages).length + ' pages.');
}
