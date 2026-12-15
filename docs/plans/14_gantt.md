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
- [x] Share selection, filters, exact edits and navigation between the fleet timeline and a sortable grid.
- [x] Distinguish calendar navigation, the editable planner and a dated, filter-aware capacity report.
- [x] Find, inspect, move, trim and reassign with the keyboard. Keep the same occurrence focused across virtual rows, grid pages and repacking.
- [ ] Profile the occasional slow frames during rapid week-view pans and check longer sessions with remote activity data.

## Planning review

**Keep the timeline. Prototype one decision from disruption to confirmed change.** A planner should be able to answer “Which customer departure can I protect, what else changes, and what remains unresolved?” before committing. These are proposals for the fictional demo. [Evidence and test limits](../runbook/14_gantt.md#2026-12-14--planning-workflow-review) · [Angular adoption guide](../../projects/ui/GANTT.md)

### Flight proposal review

Open [Review moves](http://daxur-studios-ui.localhost:4200/gantt?review=1). Move DX 105 from 08:30 to 07:50 UTC. During the drag, Sam Dale's other booking on DX 612 lights up. Release to see the original pairing issue and the new overlap. Keep Ada Ross and replace Sam with Ben Lee. Apply together and undo once. To try an aircraft change, set 09:20, choose G-AX04 and compare replacement pairs.

- The opt-in mode keeps the original fleet and video examples available. Slot checks are automatic. Linked items stay put until individually included. Review every proposed item, including changes outside the chart window. Existing issues on changed flights need resolution. Unrelated issues do not block.
- Suggestions compare each pair with all other draft assignments held fixed. Fewer seat changes come first. Optional location checks model fictional transfers. The host still owns operational authorisation. It applies in browser memory. Reloading clears edits.
- [Implementation evidence](../runbook/14_gantt.md#2026-12-14--flight-proposal-review)

### Fleet grid

Compare [exact bookings](http://daxur-studios-ui.localhost:4200/gantt?view=grid&q=G-AX02) in the visible time range. Click Start to reverse departure order, use checkboxes for selection, select Move to review an exact time or Locate to return to a specific bar. Switching back with Timeline preserves the current time window. [Adoption instructions](../../projects/ui/GANTT.md#compare-exact-bookings-in-a-grid) · [Checks](../runbook/14_gantt.md#2026-12-14--fleet-grid)

### Unified crew board

- [x] Make **Crewing** the editable team entry point. Keep **Sample roster** for the 5,000-person paging exercise.
- [x] Compare scheduled flights, off-duty days and free time on the same rows at week and hour scales. Keep standby membership after accepting work.
- [x] Find a flight from a gap or a replacement from an existing booking. Explain exclusions. Preview the new seat, allow editing the partner and apply both together. Cancel leaves the schedule untouched. Undo restores the whole pair.
- [ ] Ask the host about shift exceptions, transfer time, rest, missing data, location and permissions before allowing operational changes. The fictional demo has no unfilled seats.

See [adoption guide](../../projects/ui/GANTT.md#combine-availability-and-assignments) and [browser scenarios](../../e2e/crew-cover.spec.ts).

### Crew positioning

- [x] Toggle **Check locations** in Crewing or the Crew lens. Share the mode through `locations=1`. Require fleet move review while enabled.
- [x] Distinguish a direct fit, a transfer estimate, too little time before or after a leg, and missing evidence. Check each proposed pair against the unfiltered schedule. Show the reason and the available interval.
- [x] Recompute suggested transfers and free time after a swap. Let a flight replace an estimate. Keep the earlier time-only example available for comparison.
- [ ] Before a pilot agree how the host supplies sign-on locations, through-duty continuity, report and turnaround allowances, actual travel options and confirmations. The current UTC fixture resets at each shift and never books travel.

[Adoption guide](../../projects/ui/GANTT.md#preview-crew-positioning) · [Tests](../../e2e/crew-positioning.spec.ts) · [Runbook](../runbook/14_gantt.md#2026-12-14--crew-positioning)

### Ranked flight alternatives

**Decision to test** — Can a planner identify the extra flying and staffing consequences of two aircraft choices at the same departure time?

- [x] Move [DX 304](http://daxur-studios-ui.localhost:4200/gantt?continuity=1&q=G-AX02&t=480) to 11:30, include DX 305 and choose **Find alternatives**. Compare the 80-minute and 250-minute options. Only the second changes four seats. Crew travel is unchecked in this example.
- [x] Keep the search voluntary and bounded. Check the complete group, required positioning legs, existing commitments and enabled location rules. Preserve explicit crew choices, show the ranking criteria and require review before applying.
- [x] Return to other suggestions while both drafts remain untouched. Invalidate the list after a change of revision or a manual edit. Exercise no match, keyboard and small screen paths.
- [ ] Validate the order of priorities with planners. This fictional example uses the first matching pair and a small time window. Other feasible choices may exist.

[Adoption guide](../../projects/ui/GANTT.md#suggest-alternative-schedules) · [Runbook](../runbook/14_gantt.md#2026-12-14--ranked-flight-alternatives)

### Compare schedules and plan ferries

**Decision to test** — Can a planner see why changing the time alone leaves a gap, compare it with a staffed positioning flight, then undo the entire plan?

- [x] Use [DX 220](http://daxur-studios-ui.localhost:4200/gantt?continuity=1&locations=1&t=270&q=G-AX02). Move it to 07:00, pick Lea and Gus, then **Compare schedules**. Add the London to Edinburgh ferry in B and assign Kai and Robin. Compare the remaining gap with 80 extra flying minutes. Apply B, then Undo.
- [x] Allow inserts from a published gap even before a locked flight. Recheck exact times, both neighbours, seats and holds. A stale slot needs explicit replacement. No automatic reassignment or real booking.
- [x] Keep two editable drafts on the same revision. Show UTC times, aircraft, crew, seat swaps, extra flying minutes, conflicts and affected gaps. Confirm one plan only, or discard both.
- [ ] A production host must supply authoritative route feasibility, real approvals and persistence. The example compares two drafts for one operation.

### Aircraft continuity

Use [Check continuity](http://daxur-studios-ui.localhost:4200/gantt?continuity=1&t=180) for aircraft location, **Check locations** for crew travel and **Check handling** for service records. Each answers a different question.

- [x] Identify the preceding scheduled flight even across midnight or a hidden day. Show gaps in the Schedule lens, grid and inspector. Keep comparison marks and visual links separate from real bookings and dependencies.
- [x] Check the full projected group and both aircraft before Apply. Show a suggested interval or explain why none is available. Require resolution of new gaps, lost ferry feasibility or reduced space in a gap that already cannot fit a ferry.
- [x] A suggestion consumes no capacity until explicitly added, staffed and confirmed in [flight review](#compare-schedules-and-plan-ferries).

[Guide](../../projects/ui/GANTT.md#check-aircraft-continuity) · [Browser scenarios](../../e2e/flight-continuity.spec.ts) · [Runbook](../runbook/14_gantt.md#2026-12-14--aircraft-continuity)

### Flight planning presentation

**Open the film first.** The first two chapters take opposite paths from the same private fleet schedule. Chapter three switches to a separate operations example. Use the individual clips for questions. The proposed design separates browsing, trying changes locally, and confirming a checked proposal. Ask the team which changes should be blocked, which deserve a warning and who should decide.

| Chapter | What to show live | Decision |
| --- | --- | --- |
| 1. [Private fleet](#advance-planning) | Move Geneva to the smaller shared aircraft, then book the Paris charter. | Can we reserve the aircraft before assigning pilots? |
| 2. [Access and hours](#commercial-planning) | Restart from the original schedule. Check the owner hold and member hours. Withdraw the release before booking Paris. | What makes an empty aircraft available for charter? |
| 3. [Trip legs and handling](http://daxur-studios-ui.localhost:4200/gantt?q=G-AX02&handling=1) | Purple POS is an empty ferry, blue carries passengers. Inspect the departures marked FBO and ICAO. | Same airport and two handlers in London. Different airports on the handling requests in Paris. Should either require confirmation? |
| 4. [Standby to flight](http://daxur-studios-ui.localhost:4200/gantt?view=assignments&period=week&standby=1&t=0) | Open Robin Shaw's Sunday standby, preview DX 105 and apply. Return to Week. | Did only Sunday change? Can the planner distinguish free time from eligibility? |
| 5. [Crew positioning](http://daxur-studios-ui.localhost:4200/gantt?view=assignments&q=Ada&locations=1&t=360) | Open DX 105 and **Find cover on board**. Compare Noor, Robin and Ben. | Should a transfer require a confirmed booking before assignment? |
| 6. [Trial move](http://daxur-studios-ui.localhost:4200/gantt) | Select DX 304 and DX 305. Move together to G-AX04 at 09:45 and 11:57. Switch to Crew. Undo once. | Can the same people operate the new aircraft in the sample? Both legs flag missing ratings. |
| 7. [Aircraft continuity](http://daxur-studios-ui.localhost:4200/gantt?continuity=1) | Move only DX 304 to G-AX04 at 09:45. Check the missing Dublin to London and London to Paris flights. Cancel. | Should a planner be able to add an unbooked ferry to the same draft? |
| 8. [Compare two schedules](#compare-schedules-and-plan-ferries) | Keep the later departure in A. Add a crewed ferry to Edinburgh in B. Apply B and undo. | What does the extra flight fix? |
| 9. [Ranked alternatives](#ranked-flight-alternatives) | Delay the Paris round trip. Compare 250 extra flying minutes with 80. | What else should a planner check before picking an option? |
| 10. [Crew review](http://daxur-studios-ui.localhost:4200/gantt?review=1) | Move DX 105 to 07:50. Compare the existing pairing restriction with the new overlap. Choose Ada and Ben. | What must be resolved before applying the time and crew together? |
| 11. [Calendar and capacity](#calendar-and-capacity) | Compare total free time with the longest usable gap. | Can a 15-minute check fit? |
| 12. [Recovery](#schedule-changes-during-review) | Simulate an update during the drag. Compare, apply, then undo. | Whose change is reversed? |

**For questions** — `gantt-standby` opens Maya’s duty and Alex’s on-call week on the separate sample roster. `gantt-grid` compares crew by flight. `gantt-assignments` replaces one seat. `gantt-lenses` compares forecasts, tasks and crew. `gantt-crewing` finds a person in the roster. `gantt-filters`, `gantt-rows` and `gantt` show selection across filters, grouping, linked moves, blocked slots and the media timeline. Earlier tours use screenshot steps. For keyboard-only use, demonstrate [Find and focus](#keyboard-planning) live.

**Scope** — Each chapter resets the local data. The large read-only roster and the editable sample teams are independent. A pairing flag communicates the action needed without exposing a medical reason. All restrictions, assignments and ground requests are invented. Check handling compares two pairs of mock service records on linked legs of the same aircraft. The two scheduled Paris legs still say CDG. The discrepancy is in the service request. Neutral links may have no ground data. The host decides whether to block a move. The sandbox demonstrates local edits with undo. Shared branches, publishing, durable history, operational rules and a live backend remain separate work.

**Regenerate locally** — With the [guided recorder](#local-recorder-package) configured and the shared host ready, start the page runner directly. Only the continuous recording of each chapter runs exclusively. The runner queues speech preparation and offline encoding separately as shared GPU jobs. Record any missing optional clips by passing their keys to the same runner. Only assemble after all requested recordings succeed and you verify the latest clips belong together. The [assembler](../../demos/flight-briefing.mjs) uses the latest successful guided clips, the existing Sharp installation, and FFmpeg for title cards, fades, chapters and optional English subtitles. Each `artifacts/videos/flight-briefing/run-*/presentation` folder works offline. Share only the reviewed presentation folder or its MP4. Keep local diagnostics and paths out of the handoff.

```sh
node demos/record-pages.mjs gantt-private gantt-access gantt-handoffs gantt-cover gantt-positioning gantt-sandbox gantt-continuity gantt-options gantt-ranked gantt-review gantt-calendar gantt-recovery
ae queue run --parallel --gpu --label UI-flight-briefing -- node demos/flight-briefing.mjs
```

For a smaller single file, use Daxur CLI on the assembled film. Keep the H.264 original for players without HEVC support. From the generated run folder, run the following through the machine queue. The second command copies the compressed picture and retains the original narration, English captions and chapter markers without another encode.

```powershell
$env:FFMPEG_BIN = (Get-Command ffmpeg.exe).Source
ae queue run --parallel --gpu --label "UI-flight-briefing compression" -- daxur.cmd compress presentation/flight-planning.mp4
ffmpeg -i presentation/flight-planning.min.mp4 -i presentation/flight-planning.mp4 -map 0:v:0 -map 1:a:0 -map 1:s:0 -map_chapters 1 -map_metadata 1 -c copy -tag:v hvc1 -movflags +faststart flight-planning.mp4
```

[Recording evidence](../runbook/14_gantt.md#2026-12-14--flight-planning-presentation) · [12-chapter export and compression](../runbook/14_gantt.md#2026-12-15--flight-briefing-compression)

### Calendar and capacity

Try [G-AX02 at 08:00–10:00 UTC](http://daxur-studios-ui.localhost:4200/gantt?q=G-AX02&from=480&until=600). Open **Capacity**. The aircraft has 20 unbooked minutes, split by a wash into two ten-minute gaps. A continuous 15-minute inspection cannot fit. The snapshot ranks aircraft by their longest gap. Check the date, zone, criteria, generation time and revision before following **Planner** to a lane.

1. **Calendar** pins a whole date, several dates or an exact interval up to 31 days. The grid compares the whole range. The timeline can pan away and return with **Show range**. Choosing dates never saves an edit.
2. **Grid** → **Move** for DX 304. Propose 09:35 instead of 09:15. Confirm explicitly. Reopen **Capacity**, check the stale warning, then refresh. The longer gap is now 30 minutes. Undo restores the old booking.
3. Filters choose the aircraft. Hidden flights, service and closures on those lanes still consume time. Crew standby does not. Only the fictional local data is covered. Crew eligibility, aircraft position and operational feasibility require separate host checks.

[Guide](../../projects/ui/GANTT.md#report-capacity-for-a-planning-range) · [Evidence](../runbook/14_gantt.md#2026-12-14--calendar-and-capacity)

### Keyboard planning

**All seven evaluation scenarios have local examples.** These cover group moves, blocked groups, a competing update, refresh during editing, keyboard operation, a shared grid, and calendar navigation with a dated report. Concurrency uses a simulated service. This measures the seven example journeys. Real collaboration, workload-specific performance, accessibility validation and host policies such as an unassigned pool are separate acceptance work. The [initial table](#seven-scenarios-at-88db6da) remains a historical baseline.

1. Open [Review moves](http://daxur-studios-ui.localhost:4200/gantt?review=1). Press **Ctrl+F**, type **DX 514** and press **Enter** five times. Each result advances one occurrence, ending on 17 December. **Tab**, **Enter** on Focus result (or **Ctrl+Enter** in Find) hands off to that flight.
2. Press **Ctrl+Space** to select, **Enter** to inspect, **Escape** to return. Press **Right** for a five-minute proposal. Tab to Aircraft, choose G-AX04 and confirm with Apply changes. Check the focused flight, new time of 10:50 UTC and the confirmation. The demo keeps local edits until reload.
3. Find **DX 406**. **Down** visits the overlapping standby booking. **Up** returns to the flight. To inspect a full crew roster, find **C5000 DX 614** in [Crewing](http://daxur-studios-ui.localhost:4200/gantt?view=crew), focus the match and press Enter. This roster is read-only.

[Adoption guide](../../projects/ui/GANTT.md#plan-with-the-keyboard) · [Evidence](../runbook/14_gantt.md#2026-12-14--keyboard-planning)

### Schedule changes during review

1. In [Review moves](http://daxur-studios-ui.localhost:4200/gantt?review=1), enable **Update on drag**. Move DX 304 from 09:15 to 09:35. The demo changes the saved flight to 09:20 during the gesture. Review latest preserves 09:35. Review again before Apply. Undo returns to 09:20.
2. For a competing aircraft, propose DX 105 at 09:20 on G-AX04 with Mia Dean and Kit Park. Expand **Simulate a schedule update** and reserve the proposed slot. Review latest retains your choices and explains the new conflict. Change the aircraft or cancel. The other reservation stays.
3. Choose **On next apply** to inject an update during checking or saving, a denied request or a missing reply. Check save result reads the original receipt. Refresh clears older undo history. A successful retry after revision review creates a fresh operation.

The [host workflow](../../projects/ui/GANTT.md#keep-drafts-safe-during-refresh) uses a single in-memory version for the whole schedule. Refresh keeps the primary target time and recomputes group offsets from the latest records. Competing holds cover the first available part of the proposed slot. The incoming five-minute shift is synthetic. Real service integration, concurrent clients, durable recovery, permission decisions and audited reversals remain host work. [Evidence](../runbook/14_gantt.md#2026-12-14--schedule-recovery)

#### Guided walkthrough

For a narrated interaction copy the `gantt-review`, `gantt-grid` or `gantt-recovery` entry in [pages.mjs](../../demos/pages.mjs). Return a list from `walkthrough(page)`. Give each step a visible locator, short label and one spoken thought. Lead with what the viewer should look at. Use a separate observation when the result needs explaining. The [page runner](../../demos/record-walkthrough.mjs) passes these steps directly to Stop Motion UI. The package handles timing, focus, gestures and continuity checks.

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
node demos/record-pages.mjs gantt-review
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

## Advance planning

The [small private fleet](http://daxur-studios-ui.localhost:4200/gantt/private) exercise covers 1–28 March 2027 at one fictional Farnborough base. Plan trips and crew coverage independently in either order. Three aircraft illustrate sole ownership, a fractional pool and one-off charter access. These permissions, timings, registration labels and capacities are invented. Keep them in the demo host.

- [x] Create a future outbound trip with an optional later return. Keep the aircraft and both crew seats open on creation. Show exact leg times without simulated live tracking.
- [x] Set a person's availability for a date range. Show dated duty types and times within that range, including exceptions such as training. Keep available, standby, away and unknown distinguishable.
- [x] Open a week, inspect a day and assign a person to one leg. A duty can exist with no flight or cover several non-overlapping legs.
- [x] Remove a seat independently from the duty. List affected assignments before changing coverage, blocking invalid edits as a whole.
- [ ] Evaluate shorter aircraft holds, positioning and explicit approval of a replacement plan with planners. The current daily holds keep a jet for every date of a trip.

The example requires a separately scheduled flying duty. Ask planners whether assigning a seat should offer to draft a missing duty. See [verification and scope](../runbook/14_gantt.md#2026-12-15--small-private-fleet).

### Commercial planning

The [private fleet](http://daxur-studios-ui.localhost:4200/gantt/private) keeps physical occupancy, permission to sell a charter and member hours separate. [Adoption guide](../../projects/ui/GANTT.md#access-windows-and-flying-hours) · [Checks](../runbook/14_gantt.md#2026-12-15--commercial-planning).

- [x] Reserve the sole-owner aircraft before an itinerary exists. Show a hold on the chart and protect trips when the dates change.
- [x] Release the third aircraft to charter for selected days. Require coverage through return. Reveal free portions around bookings and preserve member access.
- [x] Preview exact scheduled flying minutes against two separate member allowances. Retain unfunded requests and avoid duplicate debits across swaps.
- [x] Check all terms together, including hidden bookings. Support cancel and local undo. Use Material-style actions in the host and document how to keep a consuming app's own buttons.
- [ ] Confirm how a reservation should convert into a trip, whether part-day release times are needed, and which flight times actually count under each agreement.
