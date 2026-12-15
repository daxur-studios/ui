# Adopt the Daxur Gantt, timeline and calendar

**TL;DR** Use `UiGantt` from `@daxur-studios/ui` for a horizontal time axis with resource rows. Start with the three files below. Share the styling and time conversions across screens. Keep each screen's data, permissions, search and save behaviour in the app.

**For an agent working from this package**

1. Inspect the requested screen and its data source. Identify the resource represented by each row, the occurrence represented by each bar and the actions the user can perform. Keep unspecified edits disabled.
2. Follow the app's existing theme, time zone, permissions, routing and test conventions. Reuse its shared timeline styling and adapters. For shared editing, start with [draft recovery](#keep-drafts-safe-during-refresh). Include the [keyboard workflow](#plan-with-the-keyboard).
3. Run the relevant checks below and report anything still using sample data. For narrated demos, follow the recording guidance in the draft recovery section. This guide stands alone without the demo repository or a chat transcript.

## 1. Pick the closest screen

| Screen | Rows and bars | Start with |
| --- | --- | --- |
| Small fleet forward planning | Unassigned requests, aircraft holds and crew days on one ruler | [Separate access, duty and assignment](#separate-access-duty-and-assignment). |
| Fleet or equipment planner | One resource per row, one bar per booking | Starter below. Validate dependencies, block double bookings and [check aircraft continuity](#check-aircraft-continuity). |
| People and assignments | One person per row, one bar per assignment | Use a unique assignment ID for each occurrence and retain the shared booking ID. Derive both screens from the same records and [preview crew positioning](#preview-crew-positioning). |
| Large read-only roster | People with overlapping duties, standby and travel | Omit edit flags. Stack overlaps. Use the paging and Find recipe below. |
| Day, week or month calendar | Resources with appointments or daily counts | Use a UTC ruler, zoom and a date jump. For summaries, drill into the day on activation. |
| Capacity and workload | Per-resource bookings and closures | [Pin a range and report continuous gaps](#report-capacity-for-a-planning-range). |
| Video or audio timeline | Tracks with clips | Use integer frames, numeric ticks and a timecode formatter. Allow overlaps. Enable edge snapping. |

### Separate access, duty and assignment

The source demo at `/gantt/private` uses `private-plan.ts` and `private-page.*` in the demo Gantt folder. Use one UTC day as the chart unit for daily summaries. Preserve exact start and end times on each leg. Keep trip IDs stable when a request moves to a tail, and use a separate person and date key for each crew summary. Open the trip or day on activation.

1. Store trip access and aircraft permissions separately. Check both before offering a jet, then check the party fits and the aircraft is free for the intended interval. The demo holds whole dates including nights away. Define that policy in the host.
2. Keep availability, duty and individual seat assignments distinct. An empty diary may mean unknown coverage. Resolve a person's coverage for each date, then check the duty type, time bounds and other assignments. Never infer that a standby period is a flight assignment.
3. Edit copies. List every affected booking before accepting a change, including bookings outside the viewport. Reject invalid ranges as a whole. The example uses local undo. In a shared application use [draft recovery](#keep-drafts-safe-during-refresh) and apply authoritative checks before confirming any change.

#### Access windows and flying hours

Open **Access & hours** on the private planner. The fictional policies live in the host. Confirm the dates, accounting rules and authority to override a hold with the product team before adopting any of them.

- **Owner reservation** protects whole days before an itinerary exists. Shorten or remove it before booking the owner trip. There is no automatic conversion. A hold cannot displace an existing trip.
- **Charter release** permits an otherwise eligible booking. Check every date through the return, including any day between legs. Draw a dashed window only where the aircraft is free. Keep the full release in the editor so a swap reveals the newly available days. A confirmed trip blocks removal of any release day it needs.
- **Fractional allowance** is per member across aircraft. In this example enter a whole-hour limit for the four weeks. Subtract scheduled leg minutes on aircraft-assigned trips. Skip unassigned requests and ground time. Exclude the edited trip by ID before previewing the new debit. Recompute from the accepted plan on a swap, unassignment or undo. Production billing, actual flight times and carry-over need their own authority.

Review all changes together, including offscreen trips. Present the trip IDs and reasons before saving. Reject the whole edit on any conflict. The example uses local state and resets on reload.

#### Using Angular Material in a host

Keep the existing Material theme and buttons in the host toolbar and dialogs. For an app already using Material, import its button module in the screen, keep the handlers and disabled bindings, and use the button variants already supported by that app. For example, a host using attribute directives can write:

```html
<button type="button" mat-button [disabled]="!history().length" (click)="undo()">Undo</button>
<button type="button" mat-stroked-button (click)="terms()">Access &amp; hours</button>
<button type="button" mat-flat-button (click)="create()">+ New trip</button>
```

These handlers are specific to the example. The demo itself styles native buttons with Material-like shapes and maps primary, on-primary and outline tokens where available. Skip its button CSS when using actual Material components. Keep interactive actions outside the chart's bar template, which already sits inside a button. Use the chart's activation event to open the host inspector.

Calendar here means a **linear schedule**. A month grid of date cells, recurrence editor and date picker are separate UI work. The package draws the viewport, SVG links, selection, drag previews and optional comparison ranges. Toolbars, saved views, dialogs, crew rules and searches in the demo belong to the application.

**Check the installed copy first.** Read the resolved package's `package.json` and declarations. This example targets Angular 20.3 with CDK 20. Confirm the imports below exist in the installed build, including any optional helpers you use. Local archives can have the same version and different contents. If missing, identify the dependency gap before changing the app. Use the repo's approved package source and lockfile. Avoid imports from `projects/demo`, `dist` or package internals.

## 2. Render one working screen

Add `@use '@daxur-studios/ui/styles/theme';` once at the top of the app's global Sass if using the packaged palettes. The starter uses blue with light and dark modes. If the app already sets these attributes on an ancestor, remove the local theme attributes and toggle. Import `ScheduleComponent` in the target standalone parent and place `<app-schedule />` in its template, or route to the component.

**schedule.ts**

```ts
import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import {
  UiGantt, projectTimeline, utcTimelineAxis,
  type TimelineBar, type TimelineProposal, type TimelineRow,
} from '@daxur-studios/ui';

/** Keep the API, edits and ruler in epoch milliseconds. */
const minute = 60_000;
const hour = 60 * minute;
/** Fixed 08:00 UTC so the example opens on its first booking. */
const origin = Date.UTC(2027, 0, 4, 8);
const stamp = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
});

interface Booking extends TimelineBar {
  code: string;
}

@Component({
  selector: 'app-schedule',
  standalone: true,
  imports: [UiGantt],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './schedule.html',
  styleUrl: './schedule.scss',
})
export class ScheduleComponent {
  readonly rows: TimelineRow[] = [
    { id: 'a', label: 'Aircraft A' },
    { id: 'b', label: 'Aircraft B' },
  ];
  readonly bookings = signal<readonly Booking[]>([
    { id: 'leg-1', row: 'a', code: 'DX1', label: 'DX1 London to Paris',
      start: origin, end: origin + hour, movable: true, resizable: true },
    { id: 'leg-2', row: 'a', code: 'DX2', label: 'DX2 Paris to London',
      start: origin + 2 * hour, end: origin + 3 * hour, movable: true, resizable: true },
    { id: 'check', row: 'b', code: 'MX', label: 'Maintenance',
      start: origin, end: origin + 2 * hour },
  ]);
  readonly links = [{ from: 'leg-1', to: 'leg-2' }];
  readonly left = signal(origin);
  readonly selection = signal<readonly string[] | null>([]);
  readonly light = signal(false);
  readonly filter = signal('');
  readonly message = signal('');
  readonly ruler = utcTimelineAxis('day', { workingHours: [6, 18] });
  readonly format = (ms: number) => stamp.format(ms) + ' UTC';
  readonly step = 5 * minute;
  readonly pixelsPerHour = signal(160);
  readonly scale = computed(() => this.pixelsPerHour() / hour);
  readonly view = computed(() => {
    const text = this.filter().trim().toLowerCase();
    return projectTimeline(this.rows, this.bookings(), {
      includeBar: bar => bar.label.toLowerCase().includes(text),
    });
  });

  /** In-memory example. Replace with one authorised transaction for all changes. */
  apply(proposal: TimelineProposal<Booking>) {
    const edits = [proposal, ...proposal.related];
    const changed = new Map(edits.map(e => [e.after.id, e.after]));
    this.bookings.update(all => all.map(bar => changed.get(bar.id) ?? bar));
    this.message.set('Updated ' + changed.size + ' locally');
  }
}
```

**schedule.html**

```html
<section data-ui-scheme="blue" [attr.data-ui-mode]="light() ? 'light' : 'dark'"
         data-ui-density="compact" aria-label="Fleet schedule">
  <label>Filter loaded bookings
    <input #query type="search" [value]="filter()" (input)="filter.set(query.value)" />
  </label>
  <button type="button" (click)="light.set(!light())">Switch theme</button>
  <button type="button" (click)="pixelsPerHour.set(pixelsPerHour() === 160 ? 60 : 160)">
    Toggle zoom
  </button>
  <ui-gantt [rows]="view().rows" [bars]="view().bars" [editScope]="bookings()"
    [(start)]="left" [(selection)]="selection" sidebarTitle="Fleet" [sidebarWidth]="112"
    [axis]="ruler" [formatTime]="format" [scale]="scale()" [snap]="step"
    [links]="links" linkMode="validate" collision="block" [barTemplate]="ticket"
    (activate)="message.set($event.label)"
    (blocked)="message.set('Blocked by ' + ($event.conflict?.reason ?? 'rule'))"
    (edit)="apply($event)" />
  <p role="status">{{ message() }} · {{ selection()?.length ?? 0 }} selected</p>
</section>
<ng-template #ticket let-bar let-w="width" let-ghost="preview"
             let-left="trimStart" let-right="trimEnd">
  <span class="ticket" [class.preview]="ghost" [class.left]="left" [class.right]="right">
    @if (w >= 150) { {{ bar.label }} } @else if (w >= 50) { {{ bar.code }} }
  </span>
</ng-template>
```

**schedule.scss**

```scss
:host { display: block; min-width: 0; }
section {
  color: var(--ui-text);
  background: var(--ui-surface);
  --ui-gantt-height: clamp(16rem, 55dvh, 48rem);
  --ui-gantt-grid: var(--ui-border);
  --ui-gantt-fill: var(--ui-surface-raised);
  --ui-gantt-border: 1px solid var(--ui-accent);
  --ui-gantt-ink: var(--ui-text);
  --ui-gantt-link: var(--ui-accent);
  --ui-gantt-selected: var(--ui-text);
}
.ticket {
  display: grid;
  height: 100%;
  place-items: center;
  overflow: hidden;
}
.ticket.left { border-inline-start: 3px solid var(--ui-accent); }
.ticket.right { border-inline-end: 3px solid var(--ui-accent); }
.ticket.preview { color: inherit; }
```

**First check** — open at 08:00 UTC. DX1 and DX2 share a row. Maintenance is locked. Click DX1 to see its label. Focus DX1 and press Right to move it five minutes. Filter to DX1, then try moving it onto the hidden maintenance booking on the second row. The move should be blocked. Reload resets all sample changes.

## 3. Adapt once, reuse across screens

- **Identity** — map each resource to `{id, label}`. Every bar needs a unique stable string ID, a matching `row` ID, a useful `label` and finite `start <= end`. Use persistent occurrence IDs across pages, filters and edits. Preserve the domain ID separately when one flight appears on several crew rows. Keep canonical records in the existing store. Recompute affected projections after a successful save.
- **Time** — parse timestamps with explicit offsets at the boundary. Use the same unit for bars, comparisons, closures, guides, start, snap and tick. Scale is pixels per unit. Adjacent intervals can touch. Equal endpoints draw a point. For a date jump set `left` to the desired instant. Change the scale as well as the ruler when zooming.
- **Connections** — set `attention: true` on a `TimelineLink` when the host finds an exception. Set `--ui-gantt-link-alert` and `--ui-gantt-link-alert-width` to style that arrow. Surface the reason in the receiving bar, `describeBar` and the inspector, including when the other end is filtered away. An ordinary arrow can mean unchecked. The visual flag has no effect on validation, permission or ripple behaviour. The demo compares fictional ground bookings with **Check handling**. Use occurrence IDs for real requests.
- **Calendar** — use `utcTimelineAxis('week')` for Monday weeks or `utcTimelineAxis('month')` for calendar months. Try 120 px/day or 28 px/day respectively, divided by 86,400,000 for millisecond coordinates. For relative minutes pass `{ epochMs, unitMs: 60_000 }`. Working hours only shade. Use `[unavailable]` for hard closures. For local civil days supply a matching `TimelineAxis` and formatter, and test both daylight-saving transitions. Aggregate dense views in the app and disable edits on summary bars.
- **Video** — remove `[axis]`, use `[snap]="1"`, `[tick]="fps"`, pixels per frame, `[edgeSnap]="6"` in pixels and `collision="allow"`. Set `overlap: 'overlay'` on rows that should share one lane. Stacking is the default. Keep frame rate and timecode conversion in the app.

### Keep the same visual language

Move the section's token declarations into one shared schedule class. Reuse a shared ticket component or template for matching screens. Keep filter, zoom, selected IDs and viewport state per screen. Use `hud`, `blue` or `orange` with `dark` or `light`, or map the app's colours to the same tokens. Set `--ui-gantt-invalid` to the app's error token. `--ui-gantt-border` takes a complete border value. Give flex/grid parents `min-width: 0` and leave room for the plot after the sidebar.

- The bar already is a button. Keep nested HTML or SVG decorative and non-interactive. `width` is visible pixels after clipping. Keep full label → code → shape as space shrinks. Use `[describeBar]` for extra accessible detail. Open the inspector via `(activate)`. For custom row labels use `[rowTemplate]` with the row as implicit value.
- Match latch accents to `trimStart` and `trimEnd`. Hide them on previews, locked or clipped edges and bars below 42 px. Leave the library's pointer handles, focus ring and ghost intact. Give positioning flights a POS label. For task or crew views combine an icon or count with status text. Keep each colour's meaning consistent within a view.
- For late arrivals return `{start, end}` or `undefined` from `[comparison]`. Use `[comparisonTemplate]` for a thin SVG range or delta. Keep the planned times on the bar. Comparisons and `[guides]` are informational. The application decides whether a delay should trigger a warning.

### Choose editing behaviour explicitly

| Need | Wire this |
| --- | --- |
| Inspect only | Omit `movable` and `resizable`, handle `(activate)`. Omit `selection` for activation only. |
| Select several | Bind `[(selection)]` to an array signal. Modifier-click or drag a box in empty space. Offer a `[selecting]` toggle for touch. Clear with `[]`. |
| Link bars | Pass `{from, to}` bar IDs in `[links]`. `visual` draws arrows, `validate` also checks ordering, `ripple` also moves followers by the change in end time. |
| Explain a move | Read `(previewChange)` until it emits null. Use `(blocked)` for rejected edits. Keep `[canEdit]` synchronous and free of side effects. |
| Review before applying | Keep the draft in the host. Bind `[reviewProposal]` to the checked proposal to retain ghosts and SVG paths. Use `chart.proposeMove(id)` to open an exact editor without a gesture. |
| Filter and reorder | Keep the original array in `[editScope]`. Pass projected rows and bars for display. Use `groupTimeline` for folds, `[reorderable]="true"` and `(rowMove)` with `reorderTimelineRows` for order. |
| Persist or undo | Handle `(edit)` once. Validate and save the primary and every `related` edit atomically. Keep all `before` values together for undo. On rejection restore or refetch the authoritative records and explain why. |

Keep all relevant links, closures and hidden bookings available. Filtering a selected member can block a group edit. Show hidden selection counts and offer Clear. Apply authorisation and conflict checks on the server, including destinations outside loaded pages. A blank area may still be loading.

### Compare exact bookings in a grid

Use one host store per planner. In the source example open `/gantt?view=grid&q=G-AX02`. The fleet grid, its columns and the review dialog belong to the demo. For a separate app use its existing accessible table and the public chart API.

1. Keep one filtered set of **occurrences** for both views. Give each booking a permanent ID independent of its current start time, row, flight number and sort position. Repeat the same flight number on two dates to test this. Give the chart the filtered bars and the complete editable scope. Keep occupancy checks independent of filters.
2. Store `(windowChange)` in the host. Include every expanded row intersecting the time window, even below the visible lanes. Use `bar.start < window.end && bar.end > window.start` for intervals and `window.start <= bar.start && bar.start < window.end` for milestones. Exclude prefetched days. Label the range and time zone. Include each endpoint's date for overnight work.
3. Bind `[selection]` and `(selectionChange)` to the same IDs as the checkboxes. Sort a copy by numeric instants with an ID tie-breaker. Keep lane order intact. Give each sortable heading a button and set `aria-sort` on the current column header. Bound rendered rows with paging or virtualisation. When sorting on a server, request the whole ordering before paging.
4. Show the total selected and how many are excluded. Offer **Selected only** across dates. Block hidden group edits until every member can be reviewed. In this example Shift adds the inclusive range between checkboxes in grid sort order. Touch users toggle individual checkboxes or add the filtered window.
5. Keep the chart mounted at its original size while comparing rows. Set `inert` and `visibility: hidden` on it during grid use. This preserves the scroll anchor, viewport measurements and proposal API. A normal switch keeps the window. An explicit **Locate** switches to individual bars, calls `chart.reveal(id)` and `chart.focusBar(id)` after rendering. Keep global Find focused while revealing a match.
6. Start exact moves with `chart.proposeMove(id)` and use the same validation and confirmation as a drag. Keep original values in the table until confirmed. Restore focus by ID after sorting or repacking. Never save a second copy of the schedule from the table.

**Acceptance check.** Select DX 304 on the timeline. Switch to Grid, sort by End, inspect the crew, select DX 305 and narrow the filter to DX 304. Check the hidden count and blocked group move. Use Selected only to see both, cancel the review, then locate DX 304. Confirm both IDs remain selected. Check a separate single move to 09:35 UTC and one Undo from the other view.

### Combine availability and assignments

In the demo, **Crewing** opens the linked team. **Sample roster** opens the independent large-data example. All the following rules live in the host.

1. Project one seat per assigned person from each saved occurrence. Index the full schedule before filtering. Use `timelineCapacity(shift, duties, closures).gaps` for free bars inside a known shift. Include overnight bookings. Treat missing coverage as unknown. A day summary can show the flight count and total free time. Only a continuous gap can contain a flight.
2. Let people start from either side. A gap offers flights fully inside it. **Find cover on board** keeps the flight fixed and lists candidates with text reasons. In the demo, a standby filter includes reserve staff even when they have bookings. A person can be free and lack the qualification for a given seat.
3. Keep the original occurrence, proposed pair and selected role together during review. Use a guide for the flight window. Split the candidate's gap around a dashed **Draft** bar. Keep the original booking until the host approves. Check both roles together, including hidden bookings and any partner restriction. Avoid exposing private reasons.
4. Recheck the revision, permissions, eligibility and assignments at save time. After confirmation, reproject both people, the fleet and weekly summaries, then focus the saved seat. The example uses local memory, fictional repeating UTC shifts and one-step reversal of the entire pair. The host supplies real readiness, location, duty limits, travel, rest, validation and recovery.

**Check** — Open `/gantt?view=assignments&period=week&standby=1&t=0`. Choose Robin Shaw on Sunday, select standby and try DX 105. Cancel, then repeat and apply. Sunday shows one flight and 22h 30m free. Monday stays at 24h. Undo restores the entire slot. Reloading resets this sample.

### Preview crew positioning

**Try it** — Open `/gantt?view=assignments&locations=1&q=Ada&t=360`. Choose DX 105 → **Find cover on board**. Noor finishes at LHR at 08:10 and cannot reach AMS by 08:30. Ana would miss her next flight. Preview Robin's estimated 07:00–08:30 transfer, then try Ben. His previous leg ends at AMS and his next starts at LHR. DX 105 replaces a transfer. Apply, then undo.

- Keep location policy in the host. Supply stable station IDs, sign-on evidence and a complete window of duties, including filtered rows. Exclude the edited occurrence by ID. Find the preceding arrival and following departure in the projected schedule. Recheck the person losing the leg too. Missing location or time data requires review.
- Use distinct, labelled bars for estimates. The example removes each feasible inbound estimate once from free time with `timelineCapacity`. An estimate can be replaced. Recompute it after every proposal, confirmation or undo. Keep estimates separate from confirmed bookings. With Robin on DX 105 the day has 21h free with **Check locations** on and 22h 30m with it off.
- In the source example, see `positioning.ts`, `dispatch.ts`, `crew-availability.ts` and `proposal.ts` in the demo Gantt folder. **Check locations** also enables fleet move review. The daily sign-on reports and symmetric travel estimates are fictional. The host must supply real feasibility checks, including time buffers, travel confirmation and cross-shift continuity.

### Check aircraft continuity

**Try it** — Open `/gantt?continuity=1&t=180`. Inspect **DX 104**. Its aircraft finished in Barcelona the previous day and is due to depart Heathrow. The dashed comparison suggests a 03:50–06:00 UTC ferry. The red arrow and GAP label identify the missing connection. Switch to Grid and sort by Status for the same gaps.

1. Store station IDs independently of captions and handling requests. Build each aircraft's sequence from all scheduled flights, including filtered bookings and adjacent days. Key by occurrence. Never connect across missing pages. In production request predecessor and successor coverage from the host before allowing an edit.
2. For a move or resize, replace all edited occurrences in one projection. Compare adjacent flights on **both** the old and new aircraft, even when the affected flights have no explicit dependency. Keep display-only warning arrows out of the downstream movement graph. Use `TimelineLink.attention` in visual mode and provide the reason in text.
3. The demo uses fictional flight durations and allows 15 minutes at each end. Use `timelineCapacity` with aircraft bookings, service, holds and closures to find a continuous gap. Exclude crew-only standby. A missing estimate stays unknown. Render an unbooked suggestion with `[comparison]` in Schedule. Keep it out of reservations, selection and saved edits.
4. On **Check continuity**, move DX 304 to G-AX04 at 09:45. Dublin to London cannot fit. The original aircraft also needs to reach Paris for DX 305. A suggested 09:52–11:12 ferry fits after the wash. The demo blocks new gaps and loss of feasibility even after a crew swap. Return DX 304 to G-AX02 or cancel. Unrelated existing gaps are advisory.
5. See `rotations.ts`, `ferry-preview.*`, `proposal.ts` and `move-review.*` in the source demo. Continue with [positioning and alternative schedules](#compare-schedules-and-add-a-ferry). A real ferry needs validated times, crew and authoritative confirmation.

### Compare schedules and add a ferry

**Try it** — Open `/gantt?continuity=1&locations=1&t=270&q=G-AX02`. Move DX 220 to 07:00 and replace its crew with Lea and Gus. **Compare schedules** copies A to B. In B select **Add ferry** and assign Kai and Robin. A still needs the aircraft in Edinburgh. B adds a London to Edinburgh flight from 05:25 to 06:45. Apply B and undo once. For a ferry alone, inspect DX 104 with continuity on and crew location checks off. **Plan ferry** leaves that locked departure untouched. With location checks enabled, the same aircraft slot has no eligible crew in this fixture.

- Keep the saved revision and the two immutable drafts separate. Copy only on request. Show which plan is editable and which will be submitted. Switching plans restores that plan's times, aircraft, linked work and crew. Compare the affected items on one UTC scale. Report seat replacements separately from seats on added flights. Existing gaps are advisory here. The host sets that policy.
- Treat each addition as a new occurrence with explicit route, interval, crew and two neighbouring occurrence IDs. Never change a locked anchor to insert a flight. Rebuild the projected rotation after all moves. Reject a missing or changed slot. Recheck all new and moved flights against one another and against unfiltered commitments. Keep crew travel estimates distinct from confirmed travel.
- On refresh, freeze both drafts until review. On acceptance, commit the chosen replacements and inserts under one operation ID. Only confirmed flights appear in search, assignments and capacity. Undo must remove new IDs as well as restoring changed ones. The demo keeps local history until reload. A real host must check revision, permissions, approvals and undo server-side.
- Source example in `projects/demo/src/app/gantt/` uses `proposal.ts`, `flight-store.ts`, `gantt-page.ts`, `move-review.*` and `schedule-compare.*`. These policies stay outside the library. See `e2e/flight-options.spec.ts` for the browser scenarios. Run the guided story `gantt-options` using the demo recording setup.

### Suggest alternative schedules

**Try it** — Open `/gantt?continuity=1&q=G-AX02&t=480`. Move DX 304 to 11:30, include DX 305 and choose **Find alternatives**. G-AX02 needs one 80-minute ferry for the next morning. Switching both legs to G-AX04 adds three ferries totalling 250 minutes and changes four existing seats. Preview either option in B. **Back to alternatives** is available while A and B remain untouched. **Apply plan B** and **Undo** affect the whole operation. Crew travel is unchecked here. To test crew locations, open `/gantt?continuity=1&locations=1&t=270&q=G-AX02` and move DX 220 to 06:30.

- Keep search in the host. See `projects/demo/src/app/gantt/schedule-options.ts`, `gantt-page.ts`, `move-review.*` and `e2e/flight-suggestions.spec.ts`. Run the guided story `gantt-ranked`. These examples use fictional data and local checks.
- Offer this action before creating B, for one to four flights moving together on one proposed aircraft with continuity enabled and no manually added ferry. Check each aircraft at the requested time and 15, 30 or 60 minutes later on the same UTC date. Keep the exact group, offsets and explicit crew pairs. Try the first suitable replacement pair per flight, fill all affected route gaps and recheck the whole plan, including filtered bookings. A failed search can miss other combinations.
- Shortlist up to three results. Prefer distinct aircraft before filling remaining places. Sort by total added ferry minutes, changed seats on existing flights, delay from the requested time and number of changed aircraft assignments, in that order. For production, agree these priorities with planners and use a revision-aware service to check eligibility, travel and approvals.
- Keep search results separate from both drafts. Discard results if the draft or baseline changes. A preview needs an explicit confirmation and a fresh validation. Never let a late search response replace an edited proposal.

### Report capacity for a planning range

Keep the date chooser, editable schedule and read-only report separate. The library provides the axis and `timelineCapacity`. The host supplies date controls, zones, occupancy rules, data coverage and presentation. In the example, a pinned range drives the grid and report. The timeline can pan independently, with a visible range and a return action. Date changes never emit an edit. Switching to **Selected only** in the grid explicitly compares those IDs across dates.

1. Store a validated half-open range in the **same unit** as the bars. Convert inclusive whole dates to the start of the first day and the start of the day after the last. In a local time zone use calendar boundaries in that zone, including daylight saving transitions. The demo uses UTC and limits a range to 31 days. Keep the range with saved filters and shareable URLs, separate from the scroll anchor.
2. Fetch **every** capacity-consuming interval intersecting the window for each included resource, including earlier starts, moved occurrences and reservations hidden by search. Apply global and resource-specific closures. Group by resource before measuring. For incomplete pages, show unknown or obtain a complete aggregate from the host. A loaded viewport alone cannot establish a free slot.
3. Call once per single-capacity resource. Define the policy in the host. The fictional fleet counts flights and service, excludes crew-only standby and treats maintenance and holds as closed. A parked aircraft might still be in the wrong location or lack eligible crew.

```ts
import { timelineCapacity } from '@daxur-studios/ui';

// Minutes from midnight UTC for one aircraft. Both flights cross a window edge.
const result = timelineCapacity(
  { start: 480, end: 600 },
  [{ start: 410, end: 490 }, { start: 555, end: 635 }],
  [{ start: 500, end: 545 }],
);
const longest = result.longest ? result.longest.end - result.longest.start : 0;
// 55 booked + 45 closed + 20 free = 120. The longest gap lasts 10 minutes.
```

4. Present the totals alongside `gaps` and `longest` (earliest on ties, null if full). An overlap counts once in the totals, with closed time taking precedence. `overlap` separately measures time with multiple bookings or a booking inside a closure. Points use zero time. Never sum overlap into occupied time. The helper assumes at most one simultaneous booking per resource. Pooled headcounts need a separate model.
5. Stamp the scope, time zone, active criteria, source revision and data freshness. Distinguish the time a report was generated from when source data was last confirmed. Preserve a stale snapshot visibly and require refresh before jumping from it. A jump may reveal a candidate gap. Revalidate every actual proposal separately before saving.

**Acceptance check.** Choose 08:00–10:00 UTC. Verify the 08:20–09:05 closure splits 20 minutes into two gaps. Hide one flight with a filter and check that capacity stays unchanged. Navigate to the planner, propose 09:35 instead of 09:15, cancel and check the original. Repeat and confirm. The old report should be stale. Refresh should give 40 minutes total and a 30-minute gap. Repeat with an overnight window and a booking touching its end.

**Demo check.** Ask a question the first frame leaves open. Point at the evidence that changes the decision. The report explains why 15 continuous minutes will not fit. The grid can show whether a crew member changes between legs. Avoid sorting a single, already chronological row to reveal a time that is printed on it.

### Review a group before applying

1. Keep the displayed schedule unchanged. During a gesture, use `(previewChange)` for fast local checks. On `(edit)`, retain the proposal separately from that transient value, which clears after release. To start from a button, `chart.proposeMove(id)` returns the same selection at its original position or null if unavailable. Inspect any conflict. A rejected group may have an empty `related` list. Never apply the remaining primary by itself.
2. Show the old and new time and resource for every member of `[proposal, ...proposal.related]`. For optional followers use `linkMode="visual"` and explicitly validate every affected incoming and outgoing link in the host. Include followers by choice and carry the end delta once. Keep stable occurrence IDs even across midnight.
3. Check a single replacement snapshot with all old positions vacated. For example, `[...new TimelineAvailability(allBars, closures, 'block').conflicts(proposal)]` enumerates all slot issues. Keep hidden bookings in scope. Check each alternative against the other proposed changes. Distinguish pre-existing problems from new ones in text.
4. Bind the checked draft to `[reviewProposal]`. This input only paints. It takes precedence over the live gesture and never emits an edit. Use a modal or otherwise prevent a second edit while reviewing. Hold the proposal through validation and save. On rejection retain the selection and explain the issue. On acceptance replace from the server response. On Cancel discard only the draft. Clear the input and call `chart.focusBar(id)` after rendering, revealing hidden rows first.

### Keep drafts safe during refresh

The host owns the following workflow. Use the same handler for drag, keyboard, grid and inspector actions. The packaged chart emits intent and paints the retained proposal. The fictional fleet dialog and service are demo code.

| Event | Host behaviour |
| --- | --- |
| Start a move | Capture stable occurrence IDs, the selected group, base versions, original values and requested changes. Keep the draft outside any paged data cache. |
| Refresh during drag | Hold the visible geometry steady. Indicate a pending update. On release, keep the proposal and compare against the newer snapshot. On pointer cancellation still publish the refresh. |
| Relevant booking or resource changes | Disable Apply. Show original, latest and proposed values with dates and zone. Offer Review latest and Cancel. Preserve the user's choices. Explain how group positions change before requiring another explicit Apply. If a member disappeared, block the group. |
| Apply | Freeze the reviewed request under one operation ID. Check all versions, permissions, dependencies and resource occupancy together at the write boundary, including vacant slots newly taken by another user. Save all members or none. A successful preview cannot guarantee a successful save. |
| Checking or saving | Keep the draft visible. Ignore late responses for abandoned checks. Once submitted, prevent duplicate submission. Closing a dialog cannot cancel a write already sent. |
| Rejected or stale | Keep the user's selection and draft. Display the reason and latest confirmed schedule. A revised request gets a new operation ID. |
| Reply lost | Show an unknown outcome. Query the receipt by original operation ID or retry the identical command with the same ID on an idempotent service. Never resend under a new ID to discover the outcome. |
| Confirmed | Publish the authoritative result, restore focus by ID, announce the change and allow a revision-checked undo only when supported. A later refresh must never be overwritten by an old undo. |

**Acceptance check.** In the source demo at `/gantt?review=1`, enable **Update on drag**. Drag DX 304 from 09:15 to 09:35 UTC. A second planner changes it to 09:20. Review latest must retain 09:35. Cancel leaves 09:20. Apply then Undo also leaves 09:20. In the review sheet, expand **Simulate a schedule update** to reserve a vacant destination, reject a request or lose a save reply. Check that one reconciliation adds only one undo.

The sample uses one in-memory schedule version and one simulated planner per page. Reload clears everything. A shared app needs durable server-side receipts, authorisation, resource concurrency checks and recovery after reload. Keep any pending operation identifiers in storage approved by the host.

**Recording this workflow in a separate project.** Use the approved Stop Motion UI package's `skills/adopt-stop-motion-capture/SKILL.md`. Verify `guidedSteps` in `doctor --host-page --json`. Run a dedicated narrated Playwright walkthrough with synthetic data. Point at the original bar, drag to the intended time, assert the preview before release, point at the newer booking and then the retained draft. Check the confirmed result and the time after Undo. Use one short thought per target, the recorder's default motion and the project's approved speech provider. Inspect the encoded video and continuity report. Keep normal Playwright tests independent of recording.

## 4. Add paging and Find only where needed

**Small dataset** — use `projectTimeline` as above. To jump to a loaded match, bind `#chart` to the component and call `chart.reveal(id)` after the display list renders. This centres the bar and leaves focus and selection alone. Clear or temporarily relax a hiding filter first.

**Remote dataset** — keep the ordered row directory available. Virtual rendering is built in. The following work belongs in the app's data adapter.

1. Convert `(windowChange)` into aligned row and time tiles plus a small scroll margin. Both row indices are inclusive. For an exclusive API end use `lastRow + 1`. Request all intervals intersecting each tile, including those starting before it. Return consistent IDs for duplicates. Handle point events separately.
2. Construct one `TimelinePages` with `{key, load}` and a spare page count. Include dataset, permissions, filters, order, resolution and both bounds in keys. Forward the `AbortSignal` to the transport. Call `pages.show(tiles)` when the working set changes. Bind `pages.bars()` or project it. Pin tiles for an active drag, selection, dependencies and marquee span. Preserve bar object identity while dragging.
3. Display `pages.loading()`, `pages.failed().size` and a `pages.retry()` action. Keep drafts outside the cache. Call `pages.clear()` on invalidation or disposal. Request the current tiles again after invalidation.
4. Scope Ctrl/Cmd+F to the active timeline. Keep focus in the search field. Use `TimelineFinder` with an authorised lookup across the dataset. It receives `{text, anchor, direction, cursor?}` and an abort signal and returns a promise of `{id, row, label, start, end, cursor}` or null. Keep the original anchor across Enter and Shift+Enter. Pass direction 1 or -1. Show `finder.status()`, reset on dismissal or dataset changes.
5. For a hit, expose its row, expand its group, set the left edge to its start and call `chart.revealRow(hit.row)` after measurement. Wait for the matching page and the Angular render, then call `chart.reveal(hit.id)` for the correct stacked lane. Both methods return false when unavailable. Retry after the relevant render or window event. Ignore superseded hits.
6. For shareable links persist allowed view settings such as date, zoom, top row and lens per route. Restore after measurement. Provide a reset action. Keep sensitive searches, private records and drafts out of URLs.

### Plan with the keyboard

**In the library** each displayed bar is a button. Supply a readable label, a time formatter and a `describeBar` callback with resource, date, time zone and state. Give `--ui-gantt-focus` enough contrast against your fills in both themes. Keep selection and keyboard focus visibly distinct.

| On a bar | Result |
| --- | --- |
| Up / Down | Browse the next occupied lane in the displayed time band, including stacks and loaded rows outside the viewport. The nearest interval to the current visible midpoint wins. Use Tab for other visible bookings and Find for unloaded ones. |
| Enter | Activate for details. In selection mode, Space or a tap can still toggle selection. |
| Ctrl, Cmd or Shift + Space | Toggle membership when selection is enabled. Escape clears the set when idle. |
| Left / Right | Request a one-step move when permitted. Shift trims the end and Alt trims the start. Only moves use the selected group. |

**In the host** keep Find active while Enter and Shift+Enter cycle results. Offer **Focus result** (Ctrl/Cmd+Enter) once the actual row and time page are loaded. Transfer to the specific occurrence with `chart.focusBar(hit.id)` after render, or to its Inspect button in the grid. The method returns false when the chart is unmeasured, dragging or missing that ID. A true result schedules focus. Verify it after rendering. Preserve a filter exception until the user dismisses it. Keep Escape available to leave Find without editing.

1. Offer **Move selected** and a details action for exact edits. Use `chart.proposeMove(id)` with the focused ID as the anchor. Only include the selection when the anchor is a member. Offer eligible resources and a time control, with explicit Apply and Cancel. The host decides whether an unassigned pool exists and which items can enter it.
2. After a save or cancellation, expand the destination group, restore its page and focus the same ID. If an edit leaves a pinned grid interval, explain the switch to the timeline and retain the range. Announce the outcome in a persistent polite live region with the booking, resource and time. Never announce confirmation before the host accepts the change.
3. Test with `page.keyboard.press()` from the opening shortcut through inspection, review and return. A locator's `press()` can focus the target for you and hide a failure. Assert focus, viewport visibility, selection, result text and the actual saved state separately. Check spoken feedback with assistive technology.

## 5. Verify in the consuming app

Run its normal Angular build and focused tests. Use Playwright roles and accessible names such as `page.getByRole('button', {name: /DX1 London/})`. Assert against the data or a visible result after a jump because offscreen buttons can leave the DOM.

- [ ] Light and dark, narrow and wide, tiny events, clipped edges, stacked overlaps, keyboard focus and details.
- [ ] Where enabled, test drag, Escape, Left/Right, Alt+arrow for start, Shift+arrow for end, multiselect, hidden collisions, linked save and rejected save.
- [ ] Check a midnight crossing, a month boundary, chosen time zone and zoom. Verify the same record on linked screens.
- [ ] For remote screens, pan both axes, find an initially unloaded hit, reverse search, retry a failed page and restore a link. Check that cache size and rendered nodes stay bounded as you scroll.

**More detail if needed** — [packaged API examples](README.md#timeline). In the UI source checkout, look under `projects/demo/src/app/gantt/` for `gantt-page` (fleet and video), `assignment-board` (linked people), `roster-page` and `roster-source` (paging), `timeline-find` and `view-url` (navigation), `leg-shell`, `flight-bar` and `estimate` (styles). Browser examples live in `e2e/{gantt,flight-keyboard,flight-review,flight-grid,flight-calendar,assignments,crew-cover,roster,global-find}.spec.ts`. These examples use fictional records and local changes.
