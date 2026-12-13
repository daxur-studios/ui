# @daxur-studios/ui

Reusable UI components, primitives, and styling tokens for Daxur Studios.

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
- Drag or nudge any selected bar to move the group. The same delta applies to every start and end. Vertical moves preserve distances in resource rows, ignoring extra lanes for stacked bars. A missing, locked or out-of-bounds member blocks the whole move. The `row` conflict identifies a member that would leave the available tracks. Keep selected IDs loaded or clear them when replacing pages.
- Moving an unselected bar or trimming an edge edits just that bar plus its normal Ripple followers. When moving a group, Ripple starts from every selected bar. A selected follower takes its requested row offset and shifts only once. A multi-bar move has `groupSize` including the primary. In `related` the other selected bars precede any extra followers. Apply and undo the whole proposal together.
- `edgeSnap` is an optional radius in CSS pixels, default zero. During a drag the nearest visible stationary endpoint on each destination row competes with the others. The closest match sets one exact delta for the group, even between grid steps. The aligned time is `snapTime`. Trims retain a minimum duration. Hold Alt while dragging to stay on the grid. Keyboard nudges always use the grid. Set `--ui-gantt-selected` and `--ui-gantt-magnet` for the outline and guide.
- For a custom renderer, pass a fourth argument `{ ids, destination }` to `TimelineConnections.plan` for group moves. Map each companion's original row ID to its destination, or return `undefined` to block. Use `downstream(ids).visited` to exclude Ripple participants when building a `TimelineEdges` index. Its `nearest` method expects time units, so divide the pixel radius by the scale.

### Behaviour

- Row and bar IDs are unique within each collection. Set `overlap: 'overlay'` on a row to superimpose its contents. Otherwise simultaneous intervals stack. An end can touch another start. Equal endpoints make a point marker. Use `guides` for background ranges and vertical rules, and `links` for end-to-start arrows. A guide needs a label and start, with an optional end.
- Use immutable arrays for updates. Provide `canEdit` to reject a proposal during preview and on drop. Unloaded link targets are skipped when drawing. The app defines conflict policy and undo. `activate` returns the clicked bar for a dialog or inspector. `previewChange` emits a proposed edit or null when finished. Drag a bar between tracks or use either edge to trim. Escape cancels a drag. Left and Right move a focused bar one step. Hold Alt for the start or Shift for the end. On a narrow bar use keyboard trimming or zoom until handles appear at 42 px.
- `scale` is pixels per unit. `[(start)]` tracks the left edge. The ruler coarsens crowded ticks, and `formatTime` formats labels. Use `windowChange` for paging. Its first and last row indices are inclusive. Retain the row list, request a margin beyond the reported time span and include intervals crossing either boundary. The demo creates sample days locally and caches edits by ID.
- Template inputs `barTemplate` and `rowTemplate` receive the original object. Bar templates also get visible `width` and a `preview` flag. Supply non-interactive contents inside the existing button. Keep useful labels on each bar for accessible names even when the template is empty. Tiny events have a minimum visual width of 14 px, so adjacent short events may overlap visually. Time values stay unchanged.
- Set `laneHeight`, `sidebarWidth` and `sidebarTitle` to fit the layout. Set `--ui-gantt-height` or size the component directly. Override `--ui-gantt-grid`, `--ui-gantt-fill`, `--ui-gantt-border`, `--ui-gantt-ink`, `--ui-gantt-link`, `--ui-gantt-guide`, `--ui-gantt-range`, `--ui-gantt-preview` and `--ui-gantt-invalid` to match your palette.
- For a different renderer import `layoutTimeline(rows, bars)`, `queryTimeline(layout.tracks, firstLane, pastLastLane, start, end)` and `proposeEdit(bar, action, delta, step, row)` directly. The layout groups and sorts the loaded data, then reuses the earliest ending lane with a min-heap. Vertical and horizontal queries use binary searches. Large overlay groups can still scan many clips if one long clip spans the entire query. Replacing an input array rebuilds the loaded layout. Keep remote data windowed.
