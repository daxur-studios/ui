import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { latestCapture } from './gallery.mjs';

/** Order the discussion around decisions. Each chapter starts with fresh sample data. */
const chapters = [
  [
    'private',
    'A charter for nine guests',
    'Private fleet · March planning',
    'Move the Geneva trip to a smaller jet and reserve the larger one for Paris.',
  ],
  [
    'access',
    'Who can use an empty jet?',
    'Private fleet · Alternate scenario',
    'Check the owner reservation and fractional hours. Withdraw the charter window before booking Paris.',
  ],
  [
    'handoffs',
    'Trip legs & ground handling',
    'Operations · New sample fleet',
    'Compare two handlers in London and an airport mismatch in Paris.',
  ],
  [
    'cover',
    'From standby to a flight',
    'Crew assignments',
    'Start with time alone. Preview Robin on the Amsterdam return and check the week.',
  ],
  [
    'positioning',
    'Can they get there?',
    'Crew positioning',
    'Add fictional travel estimates. Compare a missed connection, a transfer and a direct match.',
  ],
  [
    'sandbox',
    'Try another aircraft',
    'Local sandbox',
    'Move two legs together, check qualifications, then undo the experiment.',
  ],
  [
    'continuity',
    'Can the aircraft get there?',
    'Aircraft continuity',
    'Try moving just the outbound leg. Check both aircraft and an unbooked ferry.',
  ],
  [
    'options',
    'Compare two schedules',
    'Aircraft positioning',
    'Compare a later departure with adding a crewed ferry to Edinburgh. Apply and undo the second plan.',
  ],
  [
    'ranked',
    'Which option saves flying time?',
    'Ranked alternatives',
    'Delay a round trip and compare how many extra minutes each aircraft needs to reach its next departure.',
  ],
  [
    'review',
    'An earlier departure',
    'Crew review',
    'Resolve a pairing restriction and an overlap without displaying personal reasons.',
  ],
  [
    'calendar',
    'Is there room for a check?',
    'Aircraft capacity',
    'Compare total free minutes with the longest usable gap.',
  ],
  [
    'recovery',
    'Two planners, one flight',
    'Simulated update',
    'Keep a draft through a schedule change. Undo only the change you accepted.',
  ],
];
/** Secondary clips for Q&A, including earlier screenshot-based tours. */
const extras = [
  ['grid', 'Compare the crew in the grid'],
  ['assignments', 'Change a crew assignment'],
  ['standby', 'Explore a duty in the separate sample roster'],
  ['lenses', 'Tracking, tasks and crew flags'],
  ['crewing', 'Find a person in a 5,000-row roster'],
  ['filters', 'Build a selection across filters'],
  ['rows', 'Group and reorder aircraft'],
  ['', 'Box selection, ripple edits and blocked slots'],
];
/** Match the recorder exactly so the cuts stay on frame boundaries. */
const FPS = 30,
  WIDTH = 1440,
  HEIGHT = 936,
  RATE = 24000;
/** Cards give a short visual reset without talking over the following question. */
const CARD = 2.3,
  FIRST = 3,
  END = 5,
  FADE = 0.18;
/** Fit one indicator per chapter between the title margins, allowing space for each angled end. */
const RAIL_START = 110,
  RAIL_END = 1330,
  RAIL_GAP = 16,
  RAIL_TIP = 12;
const root = 'artifacts/videos/flight-briefing';
mkdirSync(root, { recursive: true });
const run = mkdtempSync(root + '/run-');
const pack = run + '/presentation';
mkdirSync(pack + '/clips', { recursive: true });
const pad = (n) => String(n).padStart(2, '0');
const clock = (t) => pad(Math.floor(t / 60)) + ':' + pad(Math.floor(t % 60));
const stamp = (t) => new Date(Math.round(t * 1000)).toISOString().slice(11, 23).replace('.', ',');
const escape = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/** Draw a chapter rail with one highlighted leg, using the same palette as the schedule. */
async function card(i, title, section) {
  const last = i === chapters.length;
  const pitch = (RAIL_END - RAIL_START + RAIL_GAP) / chapters.length;
  const span = pitch - RAIL_GAP - RAIL_TIP;
  const rail = chapters
    .map((_, j) => {
      const x = RAIL_START + j * pitch;
      const ink = last || j === i ? '#69e3d2' : j < i ? '#4a878d' : '#344960';
      return `<path fill="${ink}" d="M${x} 628h${span}l${RAIL_TIP} 12v14H${x + RAIL_TIP}l-${RAIL_TIP}-12Z"/>`;
    })
    .join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="936" font-family="Segoe UI, sans-serif">
 <defs><radialGradient id="sky" cx="90%" cy="0%" r="95%"><stop stop-color="#19334a"/><stop offset="1" stop-color="#0d131f"/></radialGradient></defs>
 <rect width="1440" height="936" fill="url(#sky)"/>
 <path fill="#69e3d2" d="M110 132l54-32-22 53-6-19-26-2 37-19-31 17Z"/>
 <text x="184" y="139" font-size="31" font-weight="600" letter-spacing="3" fill="#e0ecfb">FLIGHT PLANNING</text>
 <text x="1330" y="139" text-anchor="end" font-size="26" fill="#a4bad2" letter-spacing="2">DESIGN PROPOSAL</text>
 <text x="110" y="376" font-size="34" fill="#69e3d2" font-weight="600">${last ? 'Discussion' : pad(i + 1) + '   /   ' + pad(chapters.length) + '     ·     ' + escape(section)}</text>
 <text x="106" y="488" font-size="78" font-weight="700" fill="#f1f6ff">${escape(title)}</text>
 <path d="M110 641H1317" stroke="#344960" stroke-width="3"/>${rail}
 <text x="110" y="812" font-size="30" fill="#b4c8de">${last ? 'Which can be resolved with a warning and a review?' : 'Interactive prototype   /   Fictional schedules and rules'}</text>
 </svg>`;
  const file = run + '/card-' + i + '.png';
  await sharp(Buffer.from(svg)).png().toFile(file);
  return file;
}
const inputs = [],
  filters = [],
  pairs = [],
  subtitles = [],
  cues = [],
  contents = [],
  sources = [],
  menu = [],
  more = [];
let frames = 0;
const seconds = () => frames / FPS;
function part(file, count, still) {
  const id = pairs.length;
  const duration = count / FPS;
  inputs.push('-threads', '1', ...(still ? ['-framerate', String(FPS)] : []), '-i', file);
  const fadeIn = id === 0 ? '' : 'fade=t=in:d=' + FADE + ',';
  const fadeOut = 'fade=t=out:st=' + (duration - FADE) + ':d=' + FADE;
  const video = still ? 'tpad=stop_mode=clone:stop=' + (count - 1) : 'fps=' + FPS;
  filters.push(
    `[${id}:v]${video},trim=end_frame=${count},setpts=PTS-STARTPTS,format=yuv420p,setsar=1,${fadeIn}${fadeOut}[v${id}]`,
  );
  const sound = still
    ? 'anullsrc=r=' + RATE + ':cl=mono'
    : '[' + id + ':a]aresample=' + RATE + ',apad';
  filters.push(`${sound},atrim=end_sample=${(count * RATE) / FPS},asetpts=PTS-STARTPTS[a${id}]`);
  pairs.push('[v' + id + '][a' + id + ']');
  frames += count;
}
function mark(start, title) {
  contents.push(
    '[CHAPTER]\nTIMEBASE=1/1000\nSTART=' +
      Math.round(start * 1000) +
      '\nEND=' +
      Math.round(seconds() * 1000) +
      '\ntitle=' +
      title,
  );
}
function clip(key, title, required) {
  const name = key ? 'gantt-' + key : 'gantt';
  const source = latestCapture(name);
  if (!source && !required) return;
  if (!source) throw Error('Record ' + name + ' with demos/record-pages.mjs first.');
  const { folder, path, result } = source;
  sources.push(folder);
  const dest = 'clips/' + name;
  for (const [file, ext] of [
    ['demo.mp4', '.mp4'],
    ['transcript.txt', '.txt'],
  ])
    copyFileSync(path + '/' + file, pack + '/' + dest + ext);
  return {
    path,
    result,
    html: `<a href="${dest}.mp4">${required ? 'Play clip' : escape(title)} · ${clock(result.durationSeconds)}</a> <a class="text" href="${dest}.txt">Transcript</a>`,
  };
}
for (const [i, [key, title, section, description]] of chapters.entries()) {
  const image = await card(i, title, section);
  if (process.argv.includes('--cards')) continue;
  const { path, result, html } = clip(key, title, true);
  if (result.fps !== FPS || result.viewport.width !== WIDTH || result.viewport.height !== HEIGHT)
    throw Error('Unexpected capture size or frame rate for ' + key);
  const start = seconds();
  part(image, Math.round((i === 0 ? FIRST : CARD) * FPS), true);
  const timeline = JSON.parse(readFileSync(path + '/timeline.json', 'utf8'));
  for (const segment of timeline.segments) {
    const t = seconds() + segment.outputStart + (segment.audioOffset ?? 0);
    const end = Math.min(
      t + segment.audioDuration,
      seconds() + segment.outputStart + segment.outputDuration,
    );
    cues.push([t, end, segment.narration]);
    subtitles.push(
      [subtitles.length + 1, stamp(t) + ' --> ' + stamp(end), segment.narration].join('\n'),
    );
  }
  part(path + '/demo.mp4', Math.round(result.durationSeconds * FPS), false);
  mark(start, title);
  menu.push(
    `<li><button data-start="${start}"><time>${clock(start)}</time>${escape(title)}</button><p>${description}</p><div>${html}</div></li>`,
  );
}
const question = 'Which changes should we block?';
const endCard = await card(chapters.length, question, '');
if (process.argv.includes('--cards')) {
  console.log(run);
  process.exit(0);
}
const discussion = seconds();
part(endCard, END * FPS, true);
mark(discussion, question);
for (const [key, title] of extras) {
  const item = clip(key, title, false);
  if (item) more.push('<li>' + item.html + '</li>');
}
writeFileSync(run + '/sources.txt', sources.join('\n'));
writeFileSync(
  run + '/chapters.txt',
  [';FFMETADATA1', 'title=Flight planning | Design proposal', ...contents].join('\n'),
);
writeFileSync(pack + '/flight-planning.srt', subtitles.join('\n\n') + '\n');
const graph =
  filters.join(';') + ';' + pairs.join('') + 'concat=n=' + pairs.length + ':v=1:a=1[v][a]';
const n = pairs.length;
execFileSync(
  'ffmpeg',
  [
    '-v',
    'error',
    '-xerror',
    '-filter_complex_threads',
    '1',
    ...inputs,
    '-i',
    run + '/chapters.txt',
    '-i',
    pack + '/flight-planning.srt',
    '-filter_complex',
    graph,
    '-map',
    '[v]',
    '-map',
    '[a]',
    '-map',
    n + 1 + ':s',
    '-map_metadata',
    String(n),
    '-map_chapters',
    String(n),
    '-c:v',
    'libx264',
    '-threads',
    '2',
    '-crf',
    '17',
    '-preset',
    'veryfast',
    '-c:a',
    'aac',
    '-b:a',
    '96k',
    '-c:s',
    'mov_text',
    '-metadata:s:s:0',
    'language=eng',
    '-disposition:s:0',
    '0',
    '-movflags',
    '+faststart',
    pack + '/flight-planning.mp4',
  ],
  { stdio: 'inherit' },
);
writeFileSync(
  pack + '/index.html',
  `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Flight planning · Design proposal</title>
<style>*{box-sizing:border-box}body{color:#ecf5ff;background:#0d131f;font:16px/1.45 system-ui;margin:3vw auto;max-width:1540px;padding:0 3vw}h1{margin:0;font-size:clamp(26px,3vw,46px)}header{margin-bottom:24px}small,time,a{color:#73e5d6}small{letter-spacing:.12em}p{color:#b8cadf;margin:.35rem 0 .6rem}main{display:grid;gap:26px;grid-template-columns:1.9fr 1fr}section{align-self:start;position:sticky;top:12px}video{background:#101927;width:100%;max-height:73vh;border-radius:12px}ul{list-style:none;padding:0;margin:0}li{border-top:1px solid #304357;padding:14px 0}button{cursor:pointer;color:inherit;background:none;border:none;font:600 19px system-ui;text-align:left;padding:0}button:hover,a:hover{color:white;text-decoration:underline}time{font-size:15px;font-variant-numeric:tabular-nums;margin-right:14px}li div,.text{font-size:14px}.text{color:#a9bed7;margin-left:12px}li.current{background:#17283a;box-shadow:-10px 0 #61dac5;padding-left:12px}aside{display:grid;gap:24px;grid-template-columns:repeat(auto-fit,minmax(min(100%,330px),1fr))} @media(max-width:830px){main{display:block}section{background:#0d131f;top:0;padding:12px 0}video{max-height:36vh}section p{display:none}}</style>
<header><small>DESIGN PROPOSAL &nbsp; / &nbsp; FICTIONAL DATA</small><h1>Flight planning</h1>
<p>Try a change, check the impact and decide what to keep. Each chapter starts with a fresh example.</p></header>
<main><section><video controls playsinline preload="metadata" src="flight-planning.mp4"></video>
<a href="flight-planning.mp4">Full film · ${clock(seconds())}</a> &nbsp; <a href="flight-planning.srt">English captions</a>
<p><strong>For discussion</strong> · Which changes should we block? Which can be resolved with a warning and a review?</p>
</section><ul>${menu.join('')}</ul></main>
<h2>More demonstrations</h2><p>These include earlier versions of the interface. Some use step-by-step screenshots.</p><ul>${more.join('')}</ul>
<h2>Before a pilot</h2><aside>
<div><strong>Crew and handling</strong><p>Estimated transfers reduce free time only with location checks on. No travel is booked. A suggested ferry reserves no aircraft or crew. The 5,000-person sample roster is independent. The two handling warnings compare fictional requests. A neutral arrow may mean a booking has yet to be checked.</p></div>
<div><strong>Privacy and authority</strong><p>The host would provide eligibility decisions. The planner shows a restriction without personal medical information. Example rules do not establish real eligibility.</p></div>
<div><strong>Saving and undo</strong><p>Moves and updates run in memory. Reloading resets the sample. A shared sandbox, publishing and conflict checks against live data require host integration.</p></div></aside>
<script>const film=document.querySelector('video'), buttons=[...document.querySelectorAll('button')];
// Local files may not load sibling subtitle tracks. Offer cues directly to the player.
if (window.VTTCue && !film.textTracks.length) {
 const track = film.addTextTrack('captions','English','en');
 track.mode='hidden';
 for (const [from,to,line] of ${JSON.stringify(cues).replaceAll('<', '\\u003c')}) track.addCue(new VTTCue(from,to,line));
}
for(const b of buttons)b.onclick=()=>{film.currentTime=Number(b.dataset.start);film.play()};
film.ontimeupdate=()=>{const active=film.currentTime<${discussion}&&buttons.findLast(b=>Number(b.dataset.start)<=film.currentTime);for(const b of buttons)b.parentNode.classList.toggle('current',b===active)};</script></html>`,
);
console.log(pack, clock(seconds()), subtitles.length + ' captions', sources);
