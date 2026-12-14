# @daxur-studios/ui

UI library for Daxur Studios applications and design systems.

## Getting Started

### Building

```bash
npm run build
```

### Running Tests

```bash
npm test
```

### Interactive timelines

**[Adopt the Gantt, timeline and calendar in another app](projects/ui/GANTT.md)**. The same guide ships at `node_modules/@daxur-studios/ui/GANTT.md`.

Open [Gantt](http://daxur-studios-ui.localhost:4200/gantt) or follow its link on the home page. Move the Amsterdam return, try moving it before its inbound leg lands, then inspect the short refuel on the fourth row. Switch to Video to try frame edits and overlapping audio. Sample edits are held until reload. See the [API and example](projects/ui/README.md#timeline) and [record](docs/runbook/14_gantt.md).

Try [Review moves](http://daxur-studios-ui.localhost:4200/gantt?review=1) and enable **Update on drag** to simulate a competing planner. [Recovery scenarios](docs/plans/14_gantt.md#schedule-changes-during-review) include a reserved slot, a rejected request and a lost save reply.

Run `npm run test:e2e -- e2e/gantt.spec.ts e2e/flight-review.spec.ts` for timeline interactions and `npm run demo:pages -- gantt` for a narrated walkthrough.

### Game previews

Open [Cybersigil](http://daxur-studios-ui.localhost:4200/game/sigil) or [Flight](http://daxur-studios-ui.localhost:4200/game/flight) on the shared host. Outside that setup, run `npm run ng -- serve demo` and use the same paths on the reported origin. The style tabs keep your draft. Apply stores the demonstration mix in this browser. Reset restores defaults in the draft. Neither page changes device audio. See the [library examples](projects/ui/README.md) and [implementation record](docs/runbook/13_game-controls.md).

Hover over or drag the Flight slider to open a wave at its bend. Use Tab and the arrow keys to adjust it from the keyboard. For a fixed shape, add `?level=fold`, `?level=glide` or `?level=wave` to the Flight URL.

### Verification and narrated demos

- `npm run test:dom` checks Angular forms in memory. `npm run test:e2e` runs Chromium interactions. The game checks attach dark and light images for 320, 390, 768 and 1440 px. Use `npm run test:e2e -- e2e/game.spec.ts --reporter=html` to browse them locally.
- `npm run spikes:thumbnails` regenerates the earlier experiments' catalog previews separately.
- `npm run demo:video:doctor` checks the renderer. The page recipes use the installed Stop Motion UI package, Chromium, ffmpeg, ffprobe and the local Daxur Kokoro adapter in `demos/kokoro-tts.mjs`. The adapter expects the Daxur CLI in its existing Windows checkout.
- `npm run demo:pages -- sigil flight` records just the two game styles. Omit the page names for every public demo. The gallery at `artifacts/videos/index.html` links each latest successful MP4 and its transcript. Each run has its own folder. A failed run leaves the previous clip available and exits with an error.
- Set `UI_DEMO_BASE_URL` to the running demo origin to record on a shared host. On this machine use `http://daxur-studios-ui.localhost:4200`.
- For narrated interactions, start with [guided steps](docs/plans/14_gantt.md#guided-walkthrough). Stop Motion UI handles focus, motion and pacing. Use the [tested local package](docs/plans/14_gantt.md#local-recorder-package) for `gantt-review`, `gantt-recovery` or a full gallery run. The pinned 0.2.0 and original 0.4.0 lack `guidedSteps`. The runner checks the recorder before launching Chromium.
- Guided walkthroughs use continuous Chromium capture. Other page recipes reconstruct screenshots and cursor movement. Judge rendering performance separately.
