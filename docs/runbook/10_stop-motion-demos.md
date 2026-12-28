---
type: Runbook
title: Stop Motion UI Demo Pilot
description: Decisions and verification for the installed-package narrated demo workflow.
timestamp: 2026-11-05T00:00:00Z
plans:
  - /docs/plans/10_stop-motion-demos.md
---

# Stop Motion UI Demo Pilot

## 2026-11-05 — First local pilot

The user authorized proceeding with the agent video workflow planned in Stop Motion UI Plan 003. A tarball was installed into a separate temporary consumer outside both source checkouts. Its TypeScript recipe connected to the existing chamfered-button spike, checked the action count becomes 1 and toggle value becomes true, and produced a 12.5-second H.264/AAC video with three supplied narration clips. Windows System.Speech generated those local fixture clips for this pilot; this does not establish a production TTS choice or `daxur` integration.

Two immediate-read assertions initially failed because Angular had not rendered its updated value yet. Waiting for the actual displayed value resolved the recipe issue; no library code changed. The video contact sheet shows the correct page and the active toggle. Stream inspection confirms audio/video presence and duration; listening quality and remote playback have not been accepted by the user.

The durable recipe is `demos/buttons.demo.ts`. It manages a dedicated app server at port 4239, expects local `intro.wav`, `trigger.wav` and `toggle.wav` under `ignore/demo-audio` (override with `STOP_MOTION_AUDIO_DIR`), and writes isolated runs under `ignore/demo-videos`. `npm run demo:video -- --narration off --json` is available while preparing speech. Read the installed package's skill before editing recipes. Local tarballs and speech clips are intentionally ignored; a fresh clone must restore the package snapshot and supply clips or select silent narration.

## 2026-11-05 — Durable consumer verification

Installed `file:ignore/packages/daxur-studios-stop-motion-ui-0.2.0-c222d8a2.tgz`; its SHA256 is `c222d8a26c126084a47b79f888d748dc663b14e1856145572cf182b6834a1204`. The source archive is also retained in the Stop Motion UI checkout under `ignore/packages/agent-cli-0.2.0-consumer/`. The earlier snapshot remains intact as history. Package manifest and lockfile identify the chosen snapshot.

`npm.cmd run demo:video -- --json` succeeded from this repository and created `ignore/demo-videos/run-i4wKHf/demo.mp4`: 12.467 seconds, 1280x800, 30 fps H.264/AAC with three supplied speech clips. The command started its own Angular app on 4239 and stopped it before rendering. `demo:video:doctor` passed. A TypeScript/CommonJS host compatibility failure in the first snapshot was fixed in the tool's exports/loader and regression-tested; the host package's module configuration was preserved. In this PowerShell environment, `npm.cmd` correctly forwards the flags after `--`; the `npm.ps1` shim consumed them in an earlier attempt.

The UI library's production code was not changed. Verification exercised the actual button spike and installed tool; unit and component test suites were not rerun because this change only adds a development demo workflow. Remote-device playback and human speech acceptance remain open.

Follow-up: `npm.cmd run demo:video -- --fps 6 --json` produced another isolated run at `ignore/demo-videos/run-JaH8XO/`, preserving the original 30 fps video and authored inputs. The recipe's standalone TypeScript check found that this workspace did not declare Node types; added the Node 22 development declarations for its imports/process usage.

The standalone NodeNext TypeScript check passed after adding those declarations. Whitespace checks passed, and no listeners remained on the four recording/development ports after cleanup. Inspected the final 30 fps run's contact sheet. The local pilot is complete; remote playback remains the acceptance step requiring the user's actual device/client.

## 2026-11-05 — Phone playback confirmed

The user said the demo looks good and confirmed playback on their phone in the Codex chat. The shared artifact is `D:/code/@daxur-studios/ui/ignore/demo-videos/run-i4wKHf/demo.mp4`. Codex presents it using an assistant Markdown media embed with that absolute path: `![Button demo](D:/code/@daxur-studios/ui/ignore/demo-videos/run-i4wKHf/demo.mp4)`. No separate upload call, public URL, replay app or local HTTP server was used for the delivery. Human listening quality was not separately confirmed.

Added the exact handoff method to this repo's AGENTS.md to supplement its older immutable installed skill, and checked the remote playback acceptance item in Plan 10. The package snapshot and runtime are unchanged. A personal Codex skill/user-level instruction now covers other repos on this laptop; the source package guidance and Triangular's packaged skills also document the client-specific methods for future installations. Claude uses its available `SendUserFile` tool; Antigravity remains untested. No new capture/tests or commit were needed for this documentation-only follow-up.

## 2026-11-05 — Daxur Gemini speech replaces the fixture default

The user supplied the supported `daxur generate gemini-speech <text> --out <wav> --voice Fola --agent` interface. Installed a fresh Stop Motion UI snapshot at `file:ignore/packages/daxur-studios-stop-motion-ui-0.2.0-218a6be5.tgz`, SHA256 `218a6be5aa4a6dc43813a7c7d35dbd69f96f855262970177a0829108f9f81adf`. The former c222d8a2 archive and old demo artifacts remain intact. No production component code changed.

The recipe now sets `audioProvider: daxurSpeech({voice: 'Fola'})`. Its normal command generates speech from the authored narration, using Daxur's configured encrypted credentials and content cache; no manual fixture generation is needed. The helper pins the installed CLI's default model, `gemini-3.8-flash-tts`, and validates output/cancellation. `STOP_MOTION_AUDIO_DIR` remains an optional override for supplied `intro.wav`, `trigger.wav` and `toggle.wav`; `--narration off` makes no speech calls. Fresh clones still need the ignored package snapshot restored, Chromium/ffmpeg/ffprobe and configured Daxur for generated speech. Do not check in keys or clips.

`npm.cmd run demo:video -- --json` succeeded: `ignore/demo-videos/run-WLRWyH/demo.mp4`, 11.8 seconds, 1280x800, 30 fps H.264/AAC, 225542 bytes, three Gemini clips. Action-count/toggle assertions passed and the contact sheet shows the expected states. A second installed `capture` command produced `run-k9KYuo` with all three normalized cache WAVs unchanged (same names/modification times and no additions). The tool's separate direct Daxur repeat request also reported `cached: true`. The dedicated app server on 4239 stopped after capture. Standalone NodeNext recipe type checking and whitespace checks passed; Stop Motion UI's three runtime tests, package build and skill/records checks passed upstream.

Deliver this new video in Codex with `![Gemini-narrated button demo](D:/code/@daxur-studios/ui/ignore/demo-videos/run-WLRWyH/demo.mp4)`. Actual human listening quality and a full remote coding rehearsal remain open; the prior phone playback confirmation belongs to the earlier supplied-audio clip. All changes are left uncommitted.

<a id="page-queue"></a>

## 2026-12-14 — Release the queue between pages

Two multi-page recordings held exclusive access for 161 and 210 seconds. Nine other observed invocations selected one page each. Individual recordings stay exclusive throughout so the recorder can check continuous motion.

Start `node demos/record-pages.mjs sigil flight` directly with the local `ae` CLI on PATH. The [coordinator](../../demos/queue-pages.mjs) waits for each page to exit before submitting another. A queued single page still works. An outer ticket wrapping multiple pages fails before capture. The last page refreshes the gallery under exclusive access. Ordinary failures allow independent pages to run and make the overall command fail. Cancellation or timeout stops further submissions. If the last page never starts, earlier clips remain in their run folders and the gallery keeps its previous entries. Check the sources before combining clips since the shared app may change between pages.

All nine checks passed with `node --test demos/queue-pages.test.mjs`. In a temporary queue with the real launcher and substitute walkthroughs, a shared test queued during page one ran before page two. The gallery was written only at the end. Cancelling the first waiting ticket of a second batch returned 130 without submitting its sibling. No narrated videos or fresh performance measurements were made.

<a id="recording-stages"></a>

## 2026-12-14 — Reserve the machine for continuous capture

Supersedes the single-page exception above. Start `node demos/record-pages.mjs gantt-review` directly, even for one page. See the [recorder setup](../plans/14_gantt.md#local-recorder-package). An outer queue ticket now fails immediately because a child cannot release its parent's reservation. The runner defaults to the shared demo origin. It never needs a second app server.

| Stage | Access | What happens |
| --- | --- | --- |
| Narration | Shared GPU | Check the recorder and the initial page in a disposable browser. Close it, then prepare local Kokoro speech or reuse normalized clips keyed by text, provider, version and voice. |
| Recording | Exclusive GPU | The standalone capture command checks the route and steps against the speech plan on a fresh page. It uses supplied WAVs, performs the live actions and assertions, checks continuity and saves source frames. |
| Encoding | Shared GPU | Render that exact scenario offline. Verify narration count and copy the matching motion report beside the MP4. Remove only that successful take's temporary frames. |
| Screenshot tours | Shared GPU throughout | Run the existing reconstruction recipe with the original frame rate. It has no live frame pacing to protect. |

The [coordinator](../../demos/queue-pages.mjs) submits one stage at a time. A guided page's preparation and capture live in `artifacts/videos/<key>/take-<uuid>/`. Its published video remains in a separate `run-*` folder under the same page. The gallery requires the continuity file for guided footage and publishes HTML by atomic rename after the batch. Failed recordings never trigger encoding. A cancelled or failed encode can leave diagnostic frames in its take folder. Keep the take and rendered output together when reviewing local provenance. The queue and Stop Motion UI package were unchanged.

### Verification

- All 23 tests passed with `node --test demos/queue-pages.test.mjs`. A separate isolated queue rehearsal put another test between capture and encoding and stopped a batch on cancellation (130).
- An empty local cache produced a 2.411 second PCM WAV. A repeat reused the exact file without changing its timestamp. The real screenshot recipe for `sigil` ran as one shared job for 77.2 seconds and produced a 19.25 second H.264/AAC video with five clips. Its contact sheet showed both themes.
- During concurrent app edits, a TypeScript error overlay blocked the first guided click. No encode followed, the independent screenshot tour still ran and the batch reported failure. A later host restart failed preparation without claiming exclusive access. The runner now checks for a visible build overlay before motion. The shared host recovered without any changes to the application from this work.
- The successful guided capture prepared cached speech in 3.305 seconds and held exclusive access for 42.641 seconds. Its continuity report contains four clicks, one point and one drag with 27 sampled frames. Two waiting jobs began in the next second. A separate page prepared eight narration clips in 89.586 seconds alongside a 68.555 second test. The original encode waited behind another exclusive ticket. These are observed queue times under load.
- The first `UI-encoding-gantt-review` ticket waited 240.907 seconds and ran for 12.925 seconds alongside another project's test. The new stable label now has a duration sample for short-job admission. This change reduces time spent holding exclusive access. A busy queue can still delay delivery.
- `artifacts/videos/gantt-review/run-jDA5RG/` contains a 34.767 second H.264/AAC export at 30 fps. Verified all 11 narration lines, matching motion report, non-silent audio (peak −2 dB), gallery link and source frame cleanup. Inspected the contact sheet for the drag, review, change and undo. No listening or gameplay impact assessment.

## 2026-12-28 · Default recording clock

The demo dependency now uses the verified Stop Motion UI 0.8.0 archive from 664ad8320af6. A short Chrome capture without an explicit mode recorded four 100 ms steps. The offline clean install, Angular library build, 364 unit tests and 23 demo queue tests passed. The standalone TypeScript 7 check passed with an untracked config extending the library config with source maps enabled and the library directory as root. The original config requests inline sources without enabling maps. Full walkthroughs and cross-browser checks were outside this update.
