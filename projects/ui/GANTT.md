# Adopt the Daxur Gantt, timeline and calendar

**TL;DR** Use `UiGantt` from `@daxur-studios/ui` for a horizontal time axis with resource rows. Start with the three files below. Share the styling and time conversions across screens. Keep each screen's data, permissions, search and save behaviour in the app.

**For an agent working from this package**

1. Inspect the requested screen and its data source. Identify the resource represented by each row, the occurrence represented by each bar and the actions the user can perform. Keep unspecified edits disabled.
2. Follow the app's existing theme, time zone, permissions, routing and test conventions. Reuse its shared timeline styling and adapters. For shared editing, start with [draft recovery](#keep-drafts-safe-during-refresh).
3. Run the relevant checks below and report anything still using sample data. For narrated demos, follow the recording guidance in the draft recovery section. This guide stands alone without the demo repository or a chat transcript.

## 1. Pick the closest screen

| Screen | Rows and bars | Start with |
| --- | --- | --- |
| Fleet or equipment planner | One resource per row, one bar per booking | Starter below. Validate dependencies, block double bookings, open details on activation. |
| People and assignments | One person per row, one bar per assignment | Use a unique assignment ID for each occurrence and retain the shared booking ID. Derive both screens from the same records. |
| Large read-only roster | People with overlapping duties, standby and travel | Omit edit flags. Stack overlaps. Use the paging and Find recipe below. |
| Day, week or month calendar | Resources with appointments or daily counts | Use a UTC ruler, zoom and a date jump. For summaries, drill into the day on activation. |
| Video or audio timeline | Tracks with clips | Use integer frames, numeric ticks and a timecode formatter. Allow overlaps. Enable edge snapping. |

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

## 5. Verify in the consuming app

Run its normal Angular build and focused tests. Use Playwright roles and accessible names such as `page.getByRole('button', {name: /DX1 London/})`. Assert against the data or a visible result after a jump because offscreen buttons can leave the DOM.

- [ ] Light and dark, narrow and wide, tiny events, clipped edges, stacked overlaps, keyboard focus and details.
- [ ] Where enabled, test drag, Escape, Left/Right, Alt+arrow for start, Shift+arrow for end, multiselect, hidden collisions, linked save and rejected save.
- [ ] Check a midnight crossing, a month boundary, chosen time zone and zoom. Verify the same record on linked screens.
- [ ] For remote screens, pan both axes, find an initially unloaded hit, reverse search, retry a failed page and restore a link. Check that cache size and rendered nodes stay bounded as you scroll.

**More detail if needed** — [packaged API examples](README.md#timeline). In the UI source checkout, look under `projects/demo/src/app/gantt/` for `gantt-page` (fleet and video), `assignment-board` (linked people), `roster-page` and `roster-source` (paging), `timeline-find` and `view-url` (navigation), `leg-shell`, `flight-bar` and `estimate` (styles). Browser examples live in `e2e/{gantt,assignments,roster,global-find}.spec.ts`. These examples use fictional records and local changes.
