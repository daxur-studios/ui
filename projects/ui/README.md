# @daxur-studios/ui

Reusable UI components, primitives, and styling tokens for Daxur Studios.

## App navigation

Use the secondary entry point `@daxur-studios/ui/navigation` with `@daxur-studios/portal-layout` 0.1.0. The primary entry point has no Portal Layout import. Import only the standalone Angular components used in your template.

```html
<ui-navigation-shell scope="studio">
  <ui-sidebar #nav area="studio.nav" edge="start" resizable>
    <button uiSidebarTop type="button" (click)="nav.toggle()">Toggle</button>
    <ui-navigation [items]="pages" [current]="pageId" />
    <span uiSidebarBottom>Account</span>
  </ui-sidebar>
  <ui-toolbar label="Document tools">
    <button uiLeading type="button" (click)="nav.toggle()">Navigation</button>
    <ui-tool><button type="button" (click)="exportFile()">Export</button></ui-tool>
    <ui-tool essential><button type="button" (click)="save()">Save</button></ui-tool>
  </ui-toolbar>
  <article>Workspace content</article>
</ui-navigation-shell>
```

- Give the shell a height. It scopes Portal Layout template contributions and keeps the workspace independently scrollable. For standalone use, put the sidebar beside content in a bounded flex row, or place a toolbar directly in any container. Keep an opener outside any panel that can disappear.
- Supply `UiDestination[]` with unique stable `id` and `label`. Add `href`, `children`, `image`, `icon`, `badge`, `detail` or a custom `panel` template. Navigation accepts an icon template with the destination as its implicit context. Use `(selected)` for commands and router handling. For plain clicks, prevent the original event synchronously, wait for navigation success, then close a modal sidebar and focus the destination. Preserve browser modifier clicks.
- Sidebar edges are left, right, start and end. Auto mode adapts to the parent width, with a rail below 960 CSS pixels and a closed modal drawer below 600. Override `railBelow` and `drawerBelow`, or choose push or overlay. Bind `[(width)]` and `[(expanded)]` for desktop preferences. Use the separator with pointer, arrows, Home and End. Double click resets width. In a rail, supply icon-only header and footer content using `nav.rail()`.
- Each `ui-tool` keeps its children together. Higher numeric `priority` stays visible longer. Essential tools move last. Choose overflow more, wrap or scroll and display full, compact or floating. Use a bounded vertical toolbar for a short action list inside the scrolling sidebar. Use `data-keep-open` on buttons that should leave More open. Pinned leading and trailing content must leave room for the More button.
- The shell scopes `portalTarget` areas such as `studio.nav.top`, `studio.nav.body`, `studio.nav.bottom`, `workspace.before` and `workspace.after`. Give shells and sidebar areas document-unique names for flow slots. Attach `portalFlowWidget` to a toolbar and bind `widgetDestination` to `studio.top`, `studio.bottom` or `studio.nav.tools`. Switch to a visible destination before hiding the sidebar. Set `widgetAnimate` to false for immediate moves.
- Override inherited UI scheme and density tokens, or set `--ui-sidebar-surface`, `--ui-sidebar-rail-width`, `--ui-navigation-hit`, `--ui-navigation-gap`, `--ui-navigation-selected`, `--ui-toolbar-surface` and `--ui-toolbar-padding`. See the workspace demo at `/navigation` for a complete consumer.

## Game controls

Import `UiGameSurface`, `UiGamePanel`, `UiGameLevel`, `UiGameSwitch` and `UiGameAction` from `@daxur-studios/ui` in a standalone Angular component. The surface provides the style for the other controls. Each surface can change its skin, mode and seed independently.

```html
<ui-game-surface skin="sigil" mode="dark" [seed]="7">
  <ui-game-panel>
    <ui-game-level label="Music" [(value)]="music" />
    <ui-game-switch label="Spatial audio" [(value)]="spatial" />
    <button type="button" uiGameAction="secondary" (click)="reset()">Reset</button>
    <button type="button" uiGameAction (click)="apply()">Apply</button>
  </ui-game-panel>
</ui-game-surface>
```

- Set `skin` to `flight` or `sigil` and `mode` to `dark` or `light`. Flight and dark are the defaults. Changing a skin preserves control instances.
- The level is an integer percentage from 0 through 100. The switch takes a boolean. Both support Angular reactive forms with `ReactiveFormsModule`. Use one binding per control. A null form write displays zero or off.
- In Flight the bend marks the current value. The default `flightStyle="adaptive"` opens Glide into Wave on hover, touch drag or keyboard focus. Each percentage has a stationary fin that grows, tilts and relaxes as the bend passes. Reduced motion skips the transitions. Forced colours show the browser range. Set `flightStyle="wave"` to keep the fins open, or choose `"fold"` or `"glide"` for a plain bend. Cybersigil ignores this input.
- The native button keeps submit, focus and disabled semantics. Use `type="button"` for actions that should leave a form open.
- The panel fits the supplied content. Allow up to 80 px above a sigil panel and 26 px around its other sides for the metalwork. In narrow containers adjust `--ui-frame-padding` and reserve room for the title under the crest.
- For separate metal details import `UiMetalDirective` and size a decorative canvas in CSS, for example `<canvas uiMetal="crest" [seed]="7"></canvas>`. Parts are `crest`, `corner`, `gem`, `rail` and `button`. The directive paints on resize and seed changes. Labels, hit testing and keyboard behaviour stay in HTML.

## Timeline

**[Start here for Gantt, timelines and calendars](GANTT.md)**. Use the standalone example, shared styles and screen recipes to integrate a schedule. The sections below cover individual APIs in detail.

Import `UiGantt` in a standalone Angular component. The host owns the data and decides whether to accept changes. These examples use minutes. Use integer frames for video or epoch milliseconds for real schedules. Keep `start`, `end`, `tick`, `snap` and the time formatter in the same unit.

```ts
import { signal } from '@angular/core';
import { UiGantt, type TimelineBar, type TimelineProposal } from '@daxur-studios/ui';

// Inside your component
readonly left = signal(360);
readonly selection = signal<readonly string[] | null>([]);
readonly rows = [{ id: 'a', label: 'Aircraft A' }];
readonly legs = signal<TimelineBar[]>([
  { id: 'out', row: 'a', label: 'LHR → AMS', start: 375, end: 465, movable: true },
  { id: 'back', row: 'a', label: 'AMS → LHR', start: 510, end: 600,
    movable: true, resizable: true },
]);
apply(proposal: TimelineProposal) {
  const edits = [proposal, ...proposal.related];
  const updates = new Map(edits.map(e => [e.after.id, e.after]));
  this.legs.update(legs => legs.map(b => updates.get(b.id) ?? b));
}
```

```html
<ui-gantt [rows]="rows" [bars]="legs()" [(start)]="left"
  linkMode="ripple" [links]="[{ from: 'out', to: 'back' }]" [scale]="2" [tick]="60" [snap]="5"
  [(selection)]="selection" [edgeSnap]="6"
  [barTemplate]="leg" (edit)="apply($event)" />
<ng-template #leg let-item let-pixels="width" let-preview="preview">
  @if (pixels > 90) { {{ item.label }} } @else if (pixels > 40) { {{ item.id }} }
</ng-template>
```

### Linked edits

- Leave `linkMode` at `visual` to draw arrows only. Use `validate` to prevent a bar from ending after a linked bar starts. Use `ripple` to add dependent moves to that validation.
- Ripple follows outgoing links. Each reachable bar moves by the primary bar's end-time change exactly once. Gaps, durations, metadata and downstream rows stay intact. Trimming the start or changing just the row leaves followers in place. Link only items that should move together.
- `previewChange` and `edit` carry a `TimelineProposal<T>`. The primary `before`, `after` and `action` remain available. Apply the primary edit and all `related` edits in one update, as above. Keep their `before` objects together for undo. The preview count can include offscreen bars. Use `--ui-gantt-linked` to colour the dependent outlines.
- A reachable cycle during propagation, a locked follower, an unresolved endpoint or a broken time constraint prevents the drop. The host can veto the whole proposal with `canEdit`. Check `conflict.reason` and `conflict.id` on preview or the `blocked` event for rejected drops and keyboard edits. Supply all relevant links, even across pages. The library cannot detect omitted links.
- For a custom renderer, cache `new TimelineConnections(links)` and call `connections.plan(edit, 'ripple', id => byId.get(id))` on each snapped proposal. This walks the affected graph without recursion.

### Selecting and aligning bars

- Pass an empty array to enable selection. Omit `selection` or use `null` for activation alone. Ctrl, Cmd or Shift plus click or Space toggles one ID. Set `[selecting]="true"` for a touch-friendly tap toggle. Otherwise a plain click still emits `activate`. Escape cancels the current drag or clears a selection when idle. To clear from a toolbar, write `[]`.
- Start in empty plot space and drag in either direction to select intersecting bars. Ctrl, Cmd or Shift adds to the initial selection. A click without a drag leaves it alone. On touch screens enable `selecting` to draw, leaving swipes available for panning otherwise. The outlines preview the set. Release to write `selection` once, or press Escape to discard it. Use `--ui-gantt-marquee` and `--ui-gantt-marquee-radius` to style the box.
- Hold near a plot edge to scroll during a box selection or move. Trimming only scrolls through time. Speed increases towards the edge after a short pause. Set `[autoScroll]="false"` to disable this. Native scrolling during an active drag also updates its preview. Cancelling leaves the viewport where it is.
- When paging, keep the same bar objects loaded for the active edit, selection and relevant links. A changed or evicted primary cannot commit. Use `marqueeChange` for the rectangle's time bounds and preview count (`{ start, end, count }`, then `null` on release or cancellation). Keep rows and the covered time span loaded to include bars outside the viewport. Only loaded items participate. Large selections take work proportional to the intersected content.
- Drag or nudge any selected bar to move the group. The same delta applies to every start and end. Vertical moves preserve distances in resource rows, ignoring extra lanes for stacked bars. A missing, locked or out-of-bounds member blocks the whole move. The `row` conflict identifies a member that would leave the available tracks. Keep selected IDs loaded or clear them when replacing pages.
- Moving an unselected bar or trimming an edge edits just that bar plus its normal Ripple followers. When moving a group, Ripple starts from every selected bar. A selected follower takes its requested row offset and shifts only once. A multi-bar move has `groupSize` including the primary. In `related` the other selected bars precede any extra followers. Apply and undo the whole proposal together.
- `edgeSnap` is an optional radius in CSS pixels, default zero. During a drag the nearest visible stationary endpoint on each destination row competes with the others. The closest match sets one exact delta for the group, even between grid steps. The aligned time is `snapTime`. Trims retain a minimum duration. Hold Alt while dragging to stay on the grid. Keyboard nudges always use the grid. Set `--ui-gantt-selected` and `--ui-gantt-magnet` for the outline and guide.
- For a custom renderer, pass a fourth argument `{ ids, destination }` to `TimelineConnections.plan` for group moves. Map each companion's original row ID to its destination, or return `undefined` to block. Use `downstream(ids).visited` to exclude Ripple participants when building a `TimelineEdges` index. Its `nearest` method expects time units, so divide the pixel radius by the scale.

### Booking conflicts and unavailable time

In the flight example turn on **Check slots** below the timeline. Try dragging DX 502 half an hour later over the refuel stop. Move DX 105 by the same amount to see a linked flight run into an inspection. The demo exempts standby from booking collisions. Video tracks still allow overlaps.

```html
<ui-gantt [rows]="aircraft" [bars]="bookings" collision="block"
  [unavailable]="maintenance" (edit)="apply($event)" (blocked)="explain($event)" />
```

- `collision` defaults to `'allow'`. Use `'block'` to reserve time across all lanes of each row or bind a symmetric predicate such as `(a, b) => a.kind !== 'standby' && b.kind !== 'standby'`. Returning true rejects the overlap. Existing bookings keep their display layout, including stacked and overlay lanes.
- `unavailable` takes `TimelineClosure[]`, for example `[{ id: 'wash', row: 'G-AX02', start: 500, end: 545, label: 'Wash' }]`. IDs must be unique, with finite start < end. Omit row to close every track. Use `--ui-gantt-closure` for the hatch and `--ui-gantt-invalid` for rejected previews. Guides remain informational.
- Ends can meet starts. Point markers reserve no time, but cannot land inside a closure, including its start. Validation uses the actual times regardless of zoom or minimum hit area.
- After link validation, each proposed destination is checked against closures, stationary bookings and the other destinations. Source slots are vacated together. The first conflict prevents the entire edit. The host's `canEdit` runs only if those checks pass. Inspect `conflict.movingId` and `conflict.id` on `previewChange` or `blocked` when the reason is `'collision'` (other bar ID) or `'unavailable'` (closure ID and `conflict.closure`). The highlighted intersection runs from `conflict.start` to `conflict.end` in the caller's time units.
- For headless use, cache `new TimelineAvailability(bars, maintenance, rule)` and call `.conflict(proposal)` after successful link planning. Query `.closures(row, start, end)` for each visible row and once with `undefined` for global spans. Replace the index when the data or rule changes. Only loaded bookings and closures are checked. Include the dates of offscreen destinations and revalidate on the server before saving.

### Loading and searching outside the viewport

`TimelinePages` holds the active pages and a chosen number of recently visited pages. Keep row identities stable. Map the chart's `windowChange` to a list of aligned resource and time blocks with a margin for scrolling. Supply a transport that accepts an AbortSignal. Each page must contain every interval intersecting the block, including long bars that started earlier. Use the same ID and data on both sides of a boundary.

```ts
const pages = new TimelinePages({
  key: (tile: Tile) => JSON.stringify(tile),
  load: (tile: Tile, signal: AbortSignal) => api.bookings(tile, signal),
}, 16);
pages.show(tilesFor(window)); // replace the working set, including any pinned edits
// Bind [bars]="pages.bars()" and show pages.loading() and pages.failed().size.
```

Keys include filters, sort, resolution and dataset identity. Repeated keys reuse pending or cached work. `retry()` refetches just the failed pages. Call `clear()` on disposal or to invalidate the cache before requesting fresh data. Keep unsaved edits and selected items in the host. Validate proposed changes against the full schedule on the server. Missing data is never proof of availability.

`TimelineFinder` locates a lightweight hit before the bar is loaded. Pass an async `(query, signal) => Promise<TimelineHit | null>`. The query carries text, an anchor time, direction (1 or -1) and an optional opaque cursor. Keep the anchor fixed for next and previous. Order ties deterministically. Change the text or anchor to restart. Use `status()` for feedback and call `reset()` on dismissal. Late responses are discarded.

```ts
const finder = new TimelineFinder((q, signal) => api.find(q, signal));
const hit = await finder.find(text, anchor, 1);
if (hit) {
  start.set(hit.start);
  chart.revealRow(hit.row); // brings the target block into windowChange
}
```

Once rendered, `chart.reveal(hit.id)` can centre a loaded item. Keep keyboard focus in Find for repeat navigation. On an explicit handoff, use `chart.focusBar(hit.id)` after the occurrence loads. Up and Down browse adjacent occupied lanes within the displayed time window. See [keyboard planning](GANTT.md#plan-with-the-keyboard). The demo binds Ctrl/Cmd+F on the Gantt route only. Flights and Video retain their local edits. In **Crewing → Sample roster**, try `C5000 DX 614` from 1 January 2027. Its next matching activity is on 3 January. The normal crew filter below the heading still searches a single date.

The crew example uses a simulated directory of 5,000 rows. The default source computes sample activities locally. For an API-backed host, `?view=crew&source=http` uses same-origin JSON POSTs to `/api/gantt/crew/page` (first inclusive, last exclusive, from and to inclusive day indices, overview flag, returns Activity[]) and `/api/gantt/crew/find` (TimelineQuery, returns TimelineHit or null). These endpoints are supplied by the host. See `e2e/global-find.spec.ts` for mock handlers. Use the same resource ordering and authorisation for both requests.

### Filtering, ordering and selection navigation

The example lets you add DX 220, search for DX 502 and add that too. **Add** includes matches overlapping the displayed time window across expanded rows, including locked bars and rows below the fold. **Selected first** keeps other rows in view. **Selected only** temporarily suspends the search. The arrows step through IDs in selection order and reveal the chosen bar, switching to selected only if a filter hides members. Clearing the selection restores the search. Changing examples clears it.

Keep search fields and order controls in the application. Use `projectTimeline` inside a computed signal when source data or criteria change. It preserves the original row and bar objects. For manual ordering, feed it your current row order and omit the comparator.

```ts
readonly display = computed(() => projectTimeline(this.rows(), this.bookings(), {
  includeBar: (bar, row) => this.matches(bar, row),
  compareRows: (a, b) => a.label.localeCompare(b.label),
  hideEmpty: true,
}));
```

```html
<ui-gantt [rows]="display().rows" [bars]="display().bars"
  [editScope]="bookings()" [links]="links()" [(selection)]="selectedIds"
  collision="block" (edit)="apply($event)" />
```

- All four options are optional. Use `includeRow` to omit entire rows. Empty rows remain available as drop targets unless hidden. Layout, edge snapping, marquee selection, window indices and relative row moves use displayed rows and bars.
- Supply the full loaded array as `editScope` and keep links and closures intact. Without this input only displayed bars are known. Ripple can shift hidden followers and hidden bookings can still reject edits. If the selection itself contains a filtered bar, the group move is blocked with reason `filtered` and the hidden ID. A selected bar that is simply scrolled out of view can still move.
- Call `UiGantt.reveal(id)` after rendering the new display list to centre the loaded bar horizontally and scroll to its lane. It leaves selection and keyboard focus alone. It returns false for excluded or unknown IDs, an unmeasured viewport or an active drag. Keep selected pages loaded until deselection.
- Use `UiGantt.revealRow(id, 'start')` to restore the top resource after measuring the viewport, or omit the second argument to centre the row. This works before its bars have loaded. It returns false during a gesture, before measurement or for a missing resource. Combine it with `start` to jump by time and resource. The browser clamps at the first and last rows.

### Collapsible groups and manual order

On `/gantt`, choose **Manual order** to drag whole rows by the sidebar grips. Use **Group by type** for aircraft or **Group tracks** for video to keep moves within each group. The group buttons show matching row counts. Green ticks count selected bars. **Selected only** temporarily opens the relevant groups. **Reset rows** clears the local order and opens everything. The demo also resets on reload or switching examples.

```ts
// rows is a writable signal with the full current order. Each row has a group key.
readonly collapsed = signal<ReadonlySet<string>>(new Set());
readonly display = computed(() => {
  const matches = projectTimeline(this.rows(), this.bookings(), {
    includeBar: (bar, row) => this.matches(bar, row),
    hideEmpty: true,
  });
  return groupTimeline(matches.rows, matches.bars, row => row.group, this.collapsed());
});
readonly keys = computed(() => new Map(this.rows().map(row => [row.id, row.group])));
readonly sameGroup = ({ from, to }: TimelineRowMove) => this.keys().get(from) === this.keys().get(to);
moveRow(move: TimelineRowMove) {
  const group = this.display().groups.find(g => g.id === this.keys().get(move.from));
  if (group && !group.collapsed)
    this.rows.update(rows => reorderTimelineRows(rows, move, group.rows));
}
```

```html
<ui-gantt [rows]="display().rows" [bars]="display().bars" [editScope]="bookings()"
  [reorderable]="true" [canReorder]="sameGroup" (rowMove)="moveRow($event)" />
```

- Render your own controls from `display().groups`. Replace the collapsed set to toggle keys. Groups follow first appearance and keep all matching members in `group.rows` while collapsed. Only expanded resources become timeline rows or drop targets.
- Grips are opt-in. Drag or use the up and down arrow keys on a focused grip. Escape cancels a drag. The host receives one `{ from, to }` request with stable row IDs, independent of bar edits. Keep the full edit scope, links and closures when hiding rows.
- `reorderTimelineRows` moves the source to the target position in the **source** order. Its optional third argument restricts which slots participate. Omit it to move across the entire list. Pass the displayed rows for a filtered flat list or the displayed group's members for a grouped list. Save the new order in the app if it should persist. Style the grips and insertion line with `--ui-gantt-grip-width`, `--ui-gantt-grip-gap`, `--ui-gantt-lift-opacity` and `--ui-gantt-drop`.

### Comparing a booking against an estimate

Use `comparison` to return a second time range per displayed item, in the same time units as the schedule. Return `undefined` for a missing estimate. The library paints a thin line in the bottom margin of the lane. Use `--ui-gantt-comparison` for the default colour or supply a `comparisonTemplate` for custom HTML or SVG.

```ts
readonly estimate = (leg: Leg) => this.reports().get(leg.id);
readonly describe = (leg: Leg) => {
  const next = this.estimate(leg);
  return next ? 'Estimated arrival ' + this.clock(next.end) : 'No report';
};
```

```html
<ui-gantt [rows]="rows()" [bars]="flights()" [comparison]="estimate"
  [describeBar]="describe" [comparisonTemplate]="mark" />
<ng-template #mark let-leg let-end="end" let-width="width" let-right="right">
  <svg width="100%" height="100%" aria-hidden="true">
    <path [attr.d]="'M0 4H' + width" stroke="currentColor" />
    @if (right) {
      <circle [attr.cx]="width - 2" cy="4" r="2" fill="currentColor" />
    }
  </svg>
</ng-template>
```

- Supply finite, ascending `start` and `end` values. Equal endpoints produce a point. The template receives the booking as its implicit value, absolute comparison times, visible pixel `width` and `height`, and `left` and `right` flags for visible endpoints. Use `describeBar` to append meaningful text to the tooltip and accessible name even at small widths.
- `indexComparisons` builds a second interval index on changes to layout or estimates. Scrolling queries only visible lanes and times. An estimate can remain visible after its booking scrolls away. Keep the parent booking loaded while its estimate is needed. Filtering the booking removes both. Overlapping estimates share the same 12 px gutter, so dense overlaps can become very thin.
- The mark is decorative. All pointer, keyboard, selection, snapping and availability behaviour uses the original schedule. A forecast crossing into the next flight is visible but does not reject a drop. Set business rules separately in the host.

### Flight lenses and saved views

In **Flights → Tracking**, compare DX 105 on the first row. Its plan runs from 08:30 to 10:00 UTC. The sample estimate runs from 08:42 to 11:00. **Bracket** pairs an upper scheduled edge with a lower estimate. **Mini bar** shows the whole estimate beneath a cut-corner ticket. **Delta** shows just the change in arrival, with an arrow pointing towards the new time. **Mock DX 105 ETA** toggles the original day's estimate between 11:00 and 10:20. The original report stays fixed when you edit a booking. Hours and days show individual flights. Weeks and months summarise matches.

**Tasks** shows open items with a count and checklist. **Crew** shows pairing, aircraft qualification, shift and overlap issues in a fictional dispatch team. **Late only**, **Open only** and **Flags only** combine with search. **Selected only** temporarily bypasses those filters. Click a flight for text details. The checks are illustrative application logic and have no operational authority.

In **Flights → Crew**, open **DX 105 → Change crew**. The outlined interval is the target flight. Solid blocks are existing assignments, including flights hidden by filters. Choose **Ben Lee** as first officer, then **Apply assignment**. Open **Flight assignments** to see the same flight on both crew rows. **Undo** restores the original pair. A candidate must cover the flight, hold the sample aircraft rating and have no conflicting booking. A leg ending at the next departure is allowed. Changing flight times can create a conflict. The chart flags both flights for review.

**Crewing** opens the [availability and assignment board](GANTT.md#combine-availability-and-assignments). Use **Week** and **Standby team** to find a reserve, or open any flight and choose **Find cover on board**. The linked team at `/gantt?view=assignments` has 27 fictional people. Filter by name or role, or use Ctrl/Cmd+F for flights and names on other dates. Open a booking and choose **Show in fleet** to jump to its aircraft. Links restore the view and omit local edits. The independent **Sample roster** at `/gantt?view=crew` exercises paging with 5,000 people.

Use **Views** in the top bar to save, load, rename or delete a named setup in this browser. Flights and video have separate lists. Saved settings include search, lens, estimate style, exception filter, order, folds, left edge, scale and zoom. Missing row IDs are ignored and new rows follow the saved rows. The current selection, temporary selection-only display, theme, validation choices, edits and simulated report updates are excluded. Reloading starts with the default schedule until you load a view.

### Calendar rulers

```ts
readonly ruler = utcTimelineAxis('day', {
  epochMs: Date.UTC(2026, 11, 13), unitMs: 60_000, workingHours: [6, 18],
});
```

Bind `[axis]="ruler"` alongside your normal start, scale and time formatter. The example uses minutes from midnight UTC. The defaults are Unix milliseconds and en-GB. Use `day`, `week` (Monday start) or `month` (calendar lengths). The helper bounds each request to 3,660 days. Working hours shade the rest of every UTC day with `--ui-gantt-shade`. They neither compress time nor restrict edits. Omit the axis to use numeric ticks or supply a custom `TimelineAxis` function returning labelled periods, ticks and shaded spans in the same units as the bars.

The demo keeps hour and day views editable. Weeks and months show one count per aircraft and UTC start day. Counts follow the filter, and mint marks dates containing selections. Activate a count to open the first matching booking that day in the hourly view. The demo owns this aggregation. The library continues to accept individual bars at any scale.

### Behaviour

- Row and bar IDs are unique within each collection. Set `overlap: 'overlay'` on a row to superimpose its contents. Otherwise simultaneous intervals stack. An end can touch another start. Equal endpoints make a point marker. Use `guides` for background ranges and vertical rules, and `links` for end-to-start arrows. A guide needs a label and start, with an optional end.
- Use immutable arrays for updates. Provide `canEdit` to reject a proposal during preview and on drop. Unloaded link targets are skipped when drawing. The app defines conflict policy and undo. `activate` returns the clicked bar for a dialog or inspector. `previewChange` emits a proposed edit or null when finished. Drag a bar between tracks or use either edge to trim. Escape cancels a drag. Left and Right move a focused bar one step. Hold Alt for the start or Shift for the end. On a narrow bar use keyboard trimming or zoom until handles appear at 42 px.
- `scale` is pixels per unit. `[(start)]` tracks the left edge. The ruler coarsens crowded ticks, and `formatTime` formats labels. Use `windowChange` for paging. Its first and last row indices are inclusive. Retain the row list, request a margin beyond the reported time span and include intervals crossing either boundary. The demo creates sample days locally and caches edits by ID.
- Template inputs `barTemplate` and `rowTemplate` receive the original object. Bar templates also get visible `width`, a `preview` flag and the booleans `trimStart` and `trimEnd`. The latter follow the actual pointer handles. Draw end grips only when their flag is true. Cropped ends, previews, locked bars and narrow bars have no grips. Supply non-interactive contents inside the existing button. Keep useful labels on each bar for accessible names even when the template is empty. Tiny events have a minimum visual width of 14 px, so adjacent short events may overlap visually. Time values stay unchanged.
- Set `laneHeight`, `sidebarWidth` and `sidebarTitle` to fit the layout. Set `--ui-gantt-height` or size the component directly. Override `--ui-gantt-grid`, `--ui-gantt-fill`, `--ui-gantt-border`, `--ui-gantt-ink`, `--ui-gantt-link`, `--ui-gantt-guide`, `--ui-gantt-range`, `--ui-gantt-preview` and `--ui-gantt-invalid` to match your palette.
- For a different renderer import `layoutTimeline(rows, bars)`, `queryTimeline(layout.tracks, firstLane, pastLastLane, start, end)` and `proposeEdit(bar, action, delta, step, row)` directly. The layout groups and sorts the loaded data, then reuses the earliest ending lane with a min-heap. Vertical and horizontal queries use binary searches. Large overlay groups can still scan many clips if one long clip spans the entire query. Replacing an input array rebuilds the loaded layout. Keep remote data windowed.

## Data table

Import `UiTable` and `UiCell` from `@daxur-studios/ui`. The playground at `/table` shows a sortable leaderboard. Supply immutable rows, unique stable row keys and unique column keys.

```html
<ui--table label="Teams" [columns]="columns" [rows]="teams()" [rowKey]="identify">
  <ng-template uiCell="score" let-team><strong>{{team.score}}</strong></ng-template>
</ui--table>
```

Define each `UiColumn<T>` with key, title and a value accessor for search and display. Use sortValue for numeric ordering, width in pixels, pin left/right, and sortable or filterable to opt fields out. Project [uiToolbar] content, pass headerTemplate for title content, or rowTemplate for custom td cells (implicit row and named columns, consumer controls pin styling). Disable searchable, filterable and configurable for simpler tables. Click to sort, Shift-click to combine, drag headings or use the grip arrow keys, double-click resize handles or press Enter to fit. Pinning pauses on narrow screens. Set --ui-table-max-height, --ui-table-heading, --ui-table-padding and --ui-table-hover alongside standard theme tokens.

For manual order supply a movable predicate and accept rowMove with row, previousIndex and currentIndex. The consumer owns validation and mutations. Disable other priority buttons using the table's transformed() signal. Search includes hidden fields. This local table renders every supplied row.

## Log viewer

Import `UiLogViewer` from `@daxur-studios/ui`. Give it a bounded plain-text snapshot, a source key that changes on replacement and a container with a height. Append incoming chunks to the snapshot. Set `streaming` to false for saved logs.

```html
<ui--log-viewer [text]="output()" [source]="buildId()" [streaming]="live()"
  [fileLinks]="true" (fileOpen)="openSource($event)" />
```

Search with Enter or Shift+Enter. Scroll up to pause following, or use Pause. Follow latest clears search. Call `reveal(zeroBasedLine)` to jump to a diagnostic. Supply a `canOpen` predicate to keep non-source tokens inert. File activation emits `UiLogLocation` for consumer validation. Only HTTP(S) addresses become links. Copy uses the supplied text. Project extra buttons with `uiLogActions`. Override `classify` with a function returning `UiLogTone`. The usual theme tokens apply along with `--ui-log-error`, `--ui-log-success`, `--ui-log-warning`, `--ui-log-metric`, `--ui-log-font` and `--ui-log-size`.
