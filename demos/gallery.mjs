import { existsSync, readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { pages } from './pages.mjs';

/** Present the latest successful narrated capture per route. Relative paths keep the gallery portable. */
export function buildGallery() {
  const root = 'artifacts/videos';
  mkdirSync(root, { recursive: true });
  const cards = [];
  for (const key of Object.keys(pages)) {
    const dir = root + '/' + key;
    if (!existsSync(dir)) continue;
    const runs = readdirSync(dir)
      .filter((name) => name.startsWith('run-') && existsSync(dir + '/' + name + '/result.json'))
      .sort(
        (a, b) =>
          statSync(dir + '/' + b + '/result.json').mtimeMs -
          statSync(dir + '/' + a + '/result.json').mtimeMs,
      );
    for (const run of runs) {
      const folder = key + '/' + run;
      const result = JSON.parse(readFileSync(root + '/' + folder + '/result.json', 'utf8'));
      if (pages[key].walkthrough && !existsSync(root + '/' + folder + '/continuity.json')) continue;
      if (!result.ok || !result.audioClips || !existsSync(root + '/' + folder + '/demo.mp4'))
        continue;
      const title = key === 'sigil' ? 'Cybersigil' : key.replaceAll('-', ' ');
      const size = statSync(root + '/' + folder + '/demo.mp4').size;
      cards.push(`<article><h2>${title}</h2><video controls playsinline preload="metadata" src="${folder}/demo.mp4"></video>
      <p>${result.durationSeconds.toFixed(1)} s · ${(size / 1e6).toFixed(2)} MB · H.264 / AAC &nbsp; <a href="${folder}/transcript.txt">Transcript</a> &nbsp; <a href="${folder}/demo.mp4">MP4</a></p></article>`);
      break;
    }
  }
  writeFileSync(
    root + '/index.html',
    `<!doctype html><html lang="en"><meta charset="utf-8">
  <title>Daxur UI walkthroughs</title><meta name="viewport" content="width=device-width,initial-scale=1">
  <style>body{max-width:1400px;margin:5vw auto;padding:0 4vw;background:#080f1c;color:#eff6ff;font:16px system-ui}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,480px),1fr));gap:2vw}video{width:100%;background:black}a{color:#94dbff}p{font-size:14px;color:#adc2d8}h2{text-transform:capitalize;font-weight:500}</style>
  <h1>Daxur UI walkthroughs</h1><main>${cards.join('')}</main></html>`,
  );
  console.log('Gallery ready for ' + cards.length + ' of ' + Object.keys(pages).length + ' pages.');
}
