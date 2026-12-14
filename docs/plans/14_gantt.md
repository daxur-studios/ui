---
type: Plan
title: Gantt and track timelines
description: Reusable layout, viewport and editing with a flight schedule example.
timestamp: 2026-12-13
status: active
runbook: /docs/runbook/14_gantt.md
---
# Gantt and track timelines

Give apps control of the data, time unit, appearance, validation and persistence. Use a pure layout layer and a standalone Angular viewport. Demonstrate it in a local flight planner.

- [x] Pack overlaps by default, support overlays and query just the visible area in both dimensions.
- [x] Pan through time, report the loaded window, zoom, show markers, ranges and dependencies.
- [x] Preview and cancel pointer edits. Request snapped moves and trims by pointer or keyboard. Preserve locked bars.
- [x] Supply replaceable content, narrow bar fallbacks, responsive examples and details on demand.
- [x] Verify layout and browser behaviour, document integration and capture a narrated walkthrough.
- [x] Preview linked moves and end trims on flights and footage. Validate the entire proposal, support single edits and undo a chain in one step.
- [x] Move a selection by pointer or keyboard, keep relative rows, snap to nearby bar edges and undo the whole change. Check touch and shared Ripple followers.
- [x] Draw selection boxes and scroll at the edges while selecting, moving or trimming. Verify cancellation, paging and touch panning.
- [x] Make occupied slots and resource or global closures optional. Explain the blocking bar or period before a drop and reject invalid group moves and keyboard edits atomically.
- [x] Filter and order rows, keep selected IDs, navigate through selections and validate against hidden bookings.
- [x] Show UTC days, weeks and months, shade time outside working hours and open days from compact summaries.
- [x] Collapse groups and reorder visible rows by pointer, touch or keyboard without losing hidden selections, assignments or filtered positions.
- [x] Display optional, independently indexed comparison ranges without affecting the schedule. Compare three SVG options on simulated flight updates.
- [x] Review open tasks and crew alerts, filter exceptions and recall named browser views independently of selections and edits.
- [x] Reserve colour for operational meaning. Tie Latch corners to real handles and preserve the positioning label across lenses.
- [x] Demonstrate independent, read-only crew activities, whole-duty rails and week-long standby with windowed loading.
- [x] Jump by resource, search result and UTC date, reset both axes and restore the view from an address.
- [x] Check large stacked layouts against a direct scan and exercise the paged roster.
- [x] Page remote activities with bounded caching and search unloaded dates and rows from the keyboard.
- [x] Measure sustained two-axis scrolling, retained memory and distant activity search on the 5,000-person sample roster in the production build.
- [x] Link flight edits to a dispatch team chart, review availability and replace either crew member with undo.
- [x] Ship [one adoption guide](../../projects/ui/GANTT.md) for Angular screens sharing calendar rulers, bar styles, editing and search.
- [x] Preview a crew clash before a flight move commits and allow users to review alternative assignments.
- [x] Protect an open draft from a simulated second planner, including stale destinations, rejection and uncertain save outcomes.
- [ ] Share selection, filters, exact edits and navigation between the fleet timeline and a sortable grid.
- [ ] Profile the occasional slow frames during rapid week-view pans and check longer sessions with remote activity data.

## Planning review

**Keep the timeline. Prototype one decision from disruption to confirmed change.** A planner should be able to answer “Which customer departure can I protect, what else changes, and what remains unresolved?” before committing. These are proposals for the fictional demo. [Evidence and test limits](../runbook/14_gantt.md#2026-12-14--planning-workflow-review) · [Angular adoption guide](../../projects/ui/GANTT.md)

### Flight proposal review

Open [Review moves](http://daxur-studios-ui.localhost:4200/gantt?review=1). Move DX 105 from 08:30 to 07:50 UTC. During the drag, Sam Dale's other booking on DX 612 lights up. Release to see the original pairing issue and the new overlap. Keep Ada Ross and replace Sam with Ben Lee. Apply together and undo once. To try an aircraft change, set 09:20, choose G-AX04 and compare replacement pairs.

- The opt-in mode keeps the original fleet and video examples available. Slot checks are automatic. Linked items stay put until individually included. Review every proposed item, including changes outside the chart window. Existing issues on changed flights need resolution. Unrelated issues do not block.
- Suggestions compare each pair with all other draft assignments held fixed. Fewer seat changes come first. The demo does not model crew location, travel feasibility or operational authorisation. It applies in browser memory. Reloading clears edits.
- [Implementation evidence](../runbook/14_gantt.md#2026-12-14--flight-proposal-review)

### Schedule changes during review

**Four of the seven scenarios now have local examples.** Group moves, blocked groups, another planner editing first, and refresh during editing. Dense keyboard operation and the distinction between date navigation, planning and reporting remain partial. The shared sortable grid comes next. The table below records the initial review.

1. In [Review moves](http://daxur-studios-ui.localhost:4200/gantt?review=1), enable **Update on drag**. Move DX 304 from 09:15 to 09:35. The demo changes the saved flight to 09:20 during the gesture. Review latest preserves 09:35. Review again before Apply. Undo returns to 09:20.
2. For a competing aircraft, propose DX 105 at 09:20 on G-AX04 with Mia Dean and Kit Park. Expand **Simulate a schedule update** and reserve the proposed slot. Review latest retains your choices and explains the new conflict. Change the aircraft or cancel. The other reservation stays.
3. Choose **On next apply** to inject an update during checking or saving, a denied request or a missing reply. Check save result reads the original receipt. Refresh clears older undo history. A successful retry after revision review creates a fresh operation.

The [host workflow](../../projects/ui/GANTT.md#keep-drafts-safe-during-refresh) uses a single in-memory version for the whole schedule. Refresh keeps the primary target time and recomputes group offsets from the latest records. Competing holds cover the first available part of the proposed slot. The incoming five-minute shift is synthetic. Real service integration, concurrent clients, durable recovery, permission decisions and audited reversals remain host work. [Evidence](../runbook/14_gantt.md#2026-12-14--schedule-recovery)

#### Guided walkthrough

For a narrated interaction copy the `gantt-review` or `gantt-recovery` entry in [pages.mjs](../../demos/pages.mjs). Return a list from `walkthrough(page)`. Give each step a visible locator, short label and one spoken thought. Lead with what the viewer should look at. Use a separate observation when the result needs explaining. The [page runner](../../demos/record-walkthrough.mjs) passes these steps directly to Stop Motion UI. The package handles timing, focus, gestures and continuity checks.

```js
[
  { id: 'source', target: item, label: 'Original time', point: true, narration: 'Here is the current departure.' },
  { id: 'move', target: item, label: 'Earlier', drag: { offset: { x: -shift } },
    narration: 'Drag it left to the earlier time.',
    beforeDrop: () => preview.waitFor(), ready: () => review.waitFor() },
  { id: 'apply', target: apply, label: 'Apply', click: true,
    narration: 'Apply both changes together.', ready: () => updatedItem.waitFor() },
]
```

- Observations use white. `point: true` also brings the cursor over, useful just before a drag. Actions use green. A single offset drives the dashed preview and the real drag. Use `side: 'left'` to keep warnings readable beside a dialog. Keep `ready` and `beforeDrop` for live assertions only. Use synthetic data because a failed preview check still releases the pointer and could commit the drop.
- Use the [local package](#local-recorder-package) here. A host with a compatible installation can omit `UI_DEMO_RECORDER`.
- The [recorder](../../demos/record-walkthrough.mjs) writes `continuity.json` beside the MP4 after checking presses, pointer travel and intermediate capture frames. The gallery skips unchecked guided exports. Inspect the encoded approach, press, movement and result with sound at normal speed. The automated checks cannot judge comprehension, label placement or whether the application animated the right item.

##### Local recorder package

The [local archive](../local-packages.md) is a snapshot of our own Stop Motion UI checkout. Both this build and the older registry build report 0.4.0. Identify this one by its digest and check for `guidedSteps`. The other page recipes keep the installed 0.2.0 for screenshots.

From the UI root in PowerShell, with the shared app running and the existing dependencies available, use the extracted snapshot. Fresh clones need the trusted archive restored under `ignore/packages/` first.

```powershell
$archive = 'ignore/packages/daxur-studios-stop-motion-ui-0.4.0-guided-58094762c39f.tgz'
$digest = '58094762c39f479ce563bfbe6f3fa9c7ebd8b550e3cd3a5aa5df6b2616dc6e8f'
if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ne $digest) { throw 'Unexpected recorder archive' }
$dir = 'ignore/packages/guided-58094762c39f'
if (!(Test-Path -LiteralPath $dir)) {
  New-Item -ItemType Directory -Path $dir | Out-Null
  tar.exe -xzf $archive -C $dir
  if ($LASTEXITCODE) { throw 'Recorder extraction failed' }
}
$env:UI_DEMO_RECORDER = (Resolve-Path "$dir/package").Path
$env:UI_DEMO_BASE_URL = 'http://daxur-studios-ui.localhost:4200'
ae.cmd queue run --exclusive --label "Daxur UI guided motion" -- node demos/record-pages.mjs gantt-review
```

For development, `UI_DEMO_RECORDER` can also point to a trusted built checkout. The runner checks the same package it records with. [Snapshot evidence](../runbook/14_gantt.md#2026-12-14--recorder-archive)

##### Use in another Playwright project

The [packaged guide](../../projects/ui/GANTT.md#keep-drafts-safe-during-refresh) includes recording instructions for a separate machine. With the approved packages available, name the workflow and point the agent at `node_modules/@daxur-studios/ui/GANTT.md`. The longer prompt below is optional.

> Record a narrated walkthrough of **[workflow]** for a first-time viewer. Read the package’s `skills/adopt-stop-motion-capture/SKILL.md`. Verify `guidedSteps` with host-page doctor before recording. If missing, report the package path and stop. Use synthetic data and our existing Playwright assertions. Keep normal tests unchanged. Use one target and one short thought per step. Point out the source before a drag, check the live preview before release, and verify the visible result of every action. Let the recorder pace the cursor. Use the approved speech provider. Check continuity.json and watch the encoded clicks and drag with sound. Return the local MP4 and the command to repeat it.

Use a prepared Chromium page with a fixed viewport, synthetic records and the host’s approved speech provider. Stay in one document during capture. The host owns navigation and teardown. Check for `guidedSteps` in the features returned by the installed CLI’s `doctor --host-page --json`. Use the steps array above and the public package import.

```js
import { recordPage } from '@daxur-studios/stop-motion-ui';

const result = await recordPage(page, { steps, audioProvider }, {
  out: 'artifacts/videos/planning', codec: 'h264',
});
console.log(result.video, result.continuity);
```

[Recording evidence](../runbook/14_gantt.md#2026-12-14--package-defaults)

### Seven scenarios at 88db6da

“Local” means the core behaviour works on supplied data in memory. “Partial” means only some interactions exist. “Missing” means the end-to-end workflow is absent. These counts measure coverage, not effort or production readiness.

| Scenario | At the initial review | What would complete the scenario |
| --- | --- | --- |
| Move several bookings | Local. Selected bars keep durations and relative times. A vertical move preserves offsets in displayed row order. Ghosts, keyboard nudges and one local undo exist. | List every old and new resource, including offscreen changes. Separate time shift from reassignment. Ask before including followers. Save the entire set or none. |
| One blocked member | Local. A lock, invalid link or enabled slot check can stop the group and give the first reason. Filtered bookings can still block via editScope. | Explain all affected items. Assess crew and aircraft together before drop. Show unchecked areas as unknown. Recheck the whole proposal on the host. |
| Another planner edits first | Missing. No versioned write or comparison with newer records. | With two clients, change a dependent item or reserve the destination in one. Reject the outdated proposal in the other. Preserve both the newer plan and the user's intent. |
| Dense day by keyboard | Partial. Stacking, virtual rows and time, global Find, selection, time shift and trims exist. Keyboard row ordering has an intermittent failure. | Provide Move selected with resource choice, exact times and an unassign action where permitted. Restore focus by ID after repacking. Verify announcements and keyboard-only completion across pages. |
| Exact grid alongside timeline | Missing. Details, filters and shared flight assignments exist. No synchronised sortable schedule grid. | Select in either view, sort, filter, edit an exact time, switch back and reveal the same occurrence. Preserve the scroll anchor and show hidden selection counts. |
| Navigate, plan and report | Partial. UTC navigation and linear day/week/month rulers exist. Overview counts bookings by start day. | Separate range selection, editable schedule and dated report. Show range, zone and last refresh. Test a midnight crossing. A start count cannot measure occupied hours or spare capacity. |
| Refresh during a move | Missing. The gesture can stop on replaced data. No retained draft or save lifecycle. | Inject a refresh during drag, checking and save. Preserve the draft, show the difference, require review if affected and prevent duplicate writes on retry. |

### A five-minute product discussion

Use an invented trip. Jet A's arrival estimate slips from 10:00 to 11:00 UTC. The booked departure is 10:30–11:30. Try moving it one hour later. Crew 1 is already booked from 12:00, so the draft creates a 30-minute overlap. Compare using relief crew with reserving a second aircraft at the departure point. Then have another planner take that aircraft. These examples only illustrate scheduling interactions.

1. **What promise matters?** Let the planner pin a departure, arrival window or crew assignment. Show alternatives with changed customer times, positioning legs, crew changes and remaining unknowns. Show the trade-offs without ranking them until users tell us what matters.
2. **Is a gap usable?** A gap on a tail can start at the wrong location. Show where the aircraft and crew finish, where they need to be, and which parts lack confirmation. Ask the host for feasibility. Let the user inspect why a candidate was excluded.
3. **What did this change cause?** Keep saved times, latest estimate with source age, and draft visually distinct. Show newly introduced, resolved and existing issues separately. Link each to the affected leg, even through a filter. A feed update changes the estimate only.
4. **Who needs to know?** After confirmation, show a concise handover with changed times in UTC and labelled local dates, owners of outstanding tasks and anything awaiting acknowledgement. A proposed change must never trigger a notification. Keep sensitive reasons out of shared views.

Test with a planner before explaining the controls. Ask them to identify what is currently booked, what would move, and which option they would choose after the competing reservation. Watch for any mistaken belief that a draft was saved. Record missed conflicts, unintended changes and time to a correct explanation.

### Suggested order

1. **Review before apply.** In the fleet demo, start with link validation and slot checks enabled. Default to moving the explicit selection only. Show how many optional followers could move and ask which to include. Recheck the whole proposed set with old positions vacated, including hidden bookings. Render a before/after list alongside the ghost. Reuse it for dragging, keyboard and exact edits. Test cancel, a newly introduced clash and a valid group that would falsely conflict with its old positions.
2. **Protect the draft.** Let the host retain selected IDs, intended changes and base revisions after release. Distinguish checking, blocked, ready for review, saving, confirmed, rejected, unknown outcome and stale. Revalidate permissions and affected resources in one conditional transaction. Reconcile retries by operation ID. Apply the returned snapshot only on confirmation. Undo of saved work is a new checked change. Prove it with a simulated second planner and a lost response.
3. **Unify views.** Use stable occurrence IDs across fleet, crew roles and the grid. Keep filters, selection and draft in one screen state. Preserve the distinction between selecting, inspecting and editing. Today ordinary activation opens details and Shift toggles membership. Define contiguous range order explicitly and offer a touch equivalent. Fix rapid keyboard row movement and verify focus after a virtualised jump.
4. **Measure useful capacity.** Agree what counts as a hold, what consumes capacity and how to handle missing coverage. Clip intervals to the report window and account for overlaps. Check long remote sessions, fast week pans, time-zone changes and day boundaries before relying on summaries.

Keep gestures, packing, rendering, focus and typed proposals in the library. A reusable review surface can display host-provided issues and pending changes. The application decides eligibility, priorities, resource continuity, permissions, persistence and communications. Keep the media timeline free to use immediate local edits and Ripple.
