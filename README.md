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

[Present the flight planner](docs/plans/14_gantt.md#flight-planning-presentation) with a chaptered MP4 and an offline menu of individual clips. Try the [handling warnings](http://daxur-studios-ui.localhost:4200/gantt?q=G-AX02&handling=1) on the Paris rotation.

Open [Gantt](http://daxur-studios-ui.localhost:4200/gantt) or follow its link on the home page. Move the Amsterdam return, try moving it before its inbound leg lands, then inspect the short refuel on the fourth row. Switch to Video to try frame edits and overlapping audio. Sample edits are held until reload. See the [API and example](projects/ui/README.md#timeline) and [record](docs/runbook/14_gantt.md).

Open [Crewing · standby week](http://daxur-studios-ui.localhost:4200/gantt?view=assignments&period=week&standby=1&t=0). Select Robin Shaw's Sunday, open the standby slot and try DX 105. Or open a flight in Crewing and choose **Find cover on board**. [Adoption steps](projects/ui/GANTT.md#combine-availability-and-assignments).

Try [Calendar and capacity](http://daxur-studios-ui.localhost:4200/gantt?q=G-AX02&from=480&until=600). Open **Capacity** to see why 20 unbooked minutes cannot fit a 15-minute inspection. [Integration and checks](projects/ui/GANTT.md#report-capacity-for-a-planning-range).

Try [Review moves](http://daxur-studios-ui.localhost:4200/gantt?review=1) and enable **Update on drag** to simulate a competing planner. [Recovery scenarios](docs/plans/14_gantt.md#schedule-changes-during-review) include a reserved slot, a rejected request and a lost save reply.

Use **Ctrl+F** to find DX 514, press **Enter** to see the match and **Ctrl+Enter** to focus it. Up and Down browse, Ctrl+Space selects and Enter opens details. [Keyboard guide](projects/ui/GANTT.md#plan-with-the-keyboard).

Run `npm run test:e2e -- e2e/gantt.spec.ts e2e/flight-review.spec.ts e2e/flight-keyboard.spec.ts` for timeline interactions and `npm run demo:pages -- gantt` for a narrated walkthrough.

### Game previews

Open [Cybersigil](http://daxur-studios-ui.localhost:4200/game/sigil) or [Flight](http://daxur-studios-ui.localhost:4200/game/flight) on the shared host. Outside that setup, run `npm run ng -- serve demo` and use the same paths on the reported origin. The style tabs keep your draft. Apply stores the demonstration mix in this browser. Reset restores defaults in the draft. Neither page changes device audio. See the [library examples](projects/ui/README.md) and [implementation record](docs/runbook/13_game-controls.md).

Hover over or drag the Flight slider to open a wave at its bend. Use Tab and the arrow keys to adjust it from the keyboard. For a fixed shape, add `?level=fold`, `?level=glide` or `?level=wave` to the Flight URL.

### Verification and narrated demos

- `npm run test:dom` checks Angular forms in memory. `npm run test:e2e` runs Chromium interactions. The game checks attach dark and light images for 320, 390, 768 and 1440 px. Use `npm run test:e2e -- e2e/game.spec.ts --reporter=html` to browse them locally.
- `npm run spikes:thumbnails` regenerates the earlier experiments' catalog previews separately.
- `npm run demo:video:doctor` checks the renderer. The page recipes use the installed Stop Motion UI package, Chromium, ffmpeg, ffprobe and the local Daxur Kokoro adapter in `demos/kokoro-tts.mjs`. The adapter expects the Daxur CLI in its existing Windows checkout.
- `npm run demo:pages -- sigil flight` records just the two game styles. Omit the page names for every public demo. The gallery at `artifacts/videos/index.html` links each latest successful MP4 and its transcript. Each run has its own folder. A failed run leaves the previous clip available and exits with an error.
- Start the page runner directly with the local `ae` CLI on PATH. Even a single page manages its own tickets. Guided runs share the machine for narration, reserve it for continuous capture, then share it again for offline encoding. Screenshot tours share throughout. Cancellation or a queue timeout stops the batch. Completed clips remain available.
- Check the shared host with `ae app status daxur-studios-ui --wait`. The runner defaults to `http://daxur-studios-ui.localhost:4200`. Set `UI_DEMO_BASE_URL` for another running host.
- For narrated interactions, start with [guided steps](docs/plans/14_gantt.md#guided-walkthrough). Stop Motion UI handles focus, motion and pacing. Use the [tested local package](docs/plans/14_gantt.md#local-recorder-package) for `gantt-review`, `gantt-recovery`, `gantt-grid`, `gantt-calendar` or a full gallery run. The pinned 0.2.0 and original 0.4.0 lack `guidedSteps`. The runner checks the recorder before launching Chromium.
- Guided walkthroughs use continuous Chromium capture. Other page recipes reconstruct screenshots and cursor movement. Judge rendering performance separately.
