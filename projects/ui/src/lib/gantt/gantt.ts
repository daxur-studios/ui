import { TimelineEdges } from './edges';
import { TimelineConnections, type TimelineLinkMode, type TimelineProposal } from './connections';
import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  model,
  output,
  signal,
  TemplateRef,
  viewChild,
} from '@angular/core';
import {
  layoutTimeline,
  lowerBound,
  proposeEdit,
  queryTimeline,
  type TimelineBar,
  type TimelineEdit,
  type TimelineGuide,
  type TimelineLink,
  type TimelineRow,
  type TimelineWindow,
} from './timeline';

/** Recenter the native scrollbar before either end, keeping time continuous. */
const SCROLL_CENTRE = 16384;
/** Leave enough travel to absorb a large wheel delta before recentering. */
const SCROLL_LIMIT = SCROLL_CENTRE / 2;
/** Ignore pointer jitter on clicks. */
const DRAG_THRESHOLD = 4;
/** Provide a visible hit region even when duration is subpixel. */
const MIN_WIDTH = 14;
/** Keep short bars tappable, with keyboard trimming available at all widths. */
const HANDLE_THRESHOLD = 42;
/** Clamp custom scales to keep tick counts bounded. */
const MIN_TICK_SPACE = 44;
/** Keep a tick on the edge after accumulated subpixel rounding. */
const EDGE_TOLERANCE = 0.01;
/** Header and lane defaults, in CSS pixels. */
const METRICS = { header: 48, lane: 72, gutter: 156, inset: 12, bend: 30, arc: 54 };
/** Supply a basic ruler for numeric timelines without requiring a formatter. */
const numericLabel = (value: number) => String(+value.toPrecision(12));

/** Context for user-defined bar and preview templates. Width is clipped to the viewport. */
export interface GanttBarContext<T extends TimelineBar> {
  $implicit: T;
  width: number;
  preview: boolean;
}

interface Drag<T extends TimelineBar> {
  id: number;
  x: number;
  y: number;
  bar: T;
  lane: number;
  action: TimelineEdit['action'];
  moved: boolean;
  edges?: TimelineEdges;
  members: T[];
  ids: readonly string[];
}

/** A virtual time viewport. The consumer owns data, edit acceptance and content. */
@Component({
  selector: 'ui-gantt',
  imports: [NgTemplateOutlet],
  templateUrl: './gantt.html',
  styleUrl: './gantt.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UiGantt<T extends TimelineBar = TimelineBar> {
  readonly rows = input.required<readonly TimelineRow[]>();
  readonly bars = input.required<readonly T[]>();
  readonly links = input<readonly TimelineLink[]>([]);
  /** Opt in to connection validation or moving downstream bars together. */
  readonly linkMode = input<TimelineLinkMode>('visual');
  readonly guides = input<readonly TimelineGuide[]>([]);
  readonly start = model(0);
  /** Pixels per time unit. The containing app chooses the unit. */
  readonly scale = input(1);
  readonly tick = input(60);
  readonly snap = input(1);
  /** Enable multi-select by supplying an array, initially empty. Null retains activation only. */
  readonly selection = model<readonly string[] | null>(null);
  /** Toggle membership on ordinary taps instead of opening the inspector. */
  readonly selecting = input(false);
  /** Pointer attraction radius in CSS pixels. Zero keeps grid snapping alone. */
  readonly edgeSnap = input(0);
  protected readonly selected = computed(() => new Set(this.selection()));
  readonly laneHeight = input<number, number>(METRICS.lane, {
    transform: (value) =>
      Number.isFinite(value) ? Math.max(METRICS.inset * 3, value) : METRICS.lane,
  });
  readonly sidebarWidth = input<number>(METRICS.gutter);
  readonly sidebarTitle = input('Tracks');
  readonly formatTime = input<(time: number) => string>(numericLabel);
  readonly barTemplate = input<TemplateRef<GanttBarContext<T>>>();
  readonly rowTemplate = input<TemplateRef<{ $implicit: TimelineRow }>>();
  readonly canEdit = input<(proposal: TimelineProposal<T>) => boolean>(() => true);
  readonly activate = output<T>();
  readonly edit = output<TimelineProposal<T>>();
  readonly blocked = output<TimelineProposal<T>>();
  readonly previewChange = output<TimelineProposal<T> | null>();
  readonly windowChange = output<TimelineWindow>();

  private readonly scrollport = viewChild.required<ElementRef<HTMLElement>>('scrollport');
  private readonly destroy = inject(DestroyRef);
  private readonly size = signal({ width: 0, height: 0 });
  private readonly top = signal(0);
  private previous = SCROLL_CENTRE;
  private drag?: Drag<T>;
  private dragged = false;
  protected click(event: MouseEvent, bar: T) {
    if (event.detail && this.dragged) return;
    if (
      this.selection() !== null &&
      (this.selecting() || event.ctrlKey || event.metaKey || event.shiftKey)
    ) {
      this.toggle(bar);
    } else this.activate.emit(bar);
  }
  private toggle(bar: T) {
    const ids = new Set(this.selected());
    if (!ids.delete(bar.id)) ids.add(bar.id);
    this.selection.set([...ids]);
  }
  protected escape() {
    if (this.drag) this.cancel();
    else if (this.selected().size) this.selection.set([]);
  }
  private groupIds(bar: T, action: TimelineEdit['action']) {
    return action === 'move' && this.selected().has(bar.id) ? this.selection()! : [bar.id];
  }
  private readonly rowIndex = computed(() => new Map(this.rows().map((row, i) => [row.id, i])));
  private translate(from: string, to: string) {
    const rows = this.rows();
    const index = this.rowIndex();
    const offset = index.get(to)! - index.get(from)!;
    return (row: string) => rows[index.get(row)! + offset]?.id;
  }
  protected readonly preview = signal<TimelineProposal<T> | null>(null);
  protected readonly header = METRICS.header;
  protected readonly handleWidth = HANDLE_THRESHOLD;
  protected readonly width = computed(() => Math.max(0, this.size().width - this.sidebarWidth()));
  protected readonly height = computed(() => Math.max(0, this.size().height - this.header));
  protected readonly scrollWidth = SCROLL_CENTRE * 2;
  protected readonly layout = computed(() => layoutTimeline(this.rows(), this.bars()));
  private readonly unit = computed(() =>
    this.scale() > 0 && Number.isFinite(this.scale()) ? this.scale() : 1,
  );
  private readonly end = computed(() => this.start() + this.width() / this.unit());
  private readonly range = computed(() => {
    const tracks = this.layout().tracks;
    const low = this.top() / this.laneHeight();
    const high = (this.top() + this.height()) / this.laneHeight();
    return queryTimeline(tracks, low, high, this.start(), this.end());
  });
  protected readonly tracks = computed(() =>
    this.layout().tracks.slice(this.range().firstRow, this.range().lastRow + 1),
  );
  protected readonly barsInView = computed(() =>
    this.range().visible.map(({ bar, lane }) => ({ ...this.box(bar, lane), lane })),
  );
  protected readonly ticks = computed(() => {
    const desired = this.tick() > 0 && Number.isFinite(this.tick()) ? this.tick() : 1;
    const interval = desired * Math.max(1, Math.ceil(MIN_TICK_SPACE / (this.unit() * desired)));
    // Repeated pixel deltas can leave a tick a fraction of a pixel behind the edge.
    const first = Math.ceil((this.start() - EDGE_TOLERANCE / this.unit()) / interval) * interval;
    const count = Math.floor((this.end() - first) / interval) + 1;
    return Array.from({ length: count }, (_, i) => {
      const time = first + interval * i;
      return { time, x: this.x(time), label: this.formatTime()(time) };
    });
  });
  protected readonly bands = computed(() =>
    this.guides()
      .filter((g) => g.start <= this.end() && (g.end ?? g.start) >= this.start())
      .map((g) => ({
        ...g,
        x: Math.max(0, this.x(g.start)),
        width:
          g.end === undefined
            ? 0
            : Math.min(this.width(), this.x(g.end)) - Math.max(0, this.x(g.start)),
      })),
  );
  private readonly connections = computed(() => new TimelineConnections(this.links()));
  protected readonly paths = computed(() => {
    const items = this.layout().items;
    const nearby = new Set<TimelineLink>();
    for (const item of this.range().visible)
      for (const link of this.connections().adjacent(item.bar.id)) nearby.add(link);
    const paths = [];
    for (const link of nearby) {
      const from = items.get(link.from);
      const to = items.get(link.to);
      if (!from || !to) continue;
      const a = this.x(from.bar.end),
        b = this.x(to.bar.start);
      const y = this.y(from.lane),
        z = this.y(to.lane);
      const bend = Math.max(METRICS.bend, (b - a) / 2);
      const lift = y === z && b < a ? this.laneHeight() / 2 : 0;
      paths.push({
        link,
        d: `M${a} ${y} C${a + bend} ${y - lift} ${b - bend} ${z - lift} ${b} ${z} m-6 -4 l6 4 -6 4`,
      });
    }
    return paths;
  });
  private readonly byRow = computed(
    () => new Map(this.layout().tracks.map((track) => [track.row.id, track])),
  );
  protected readonly sources = computed(() => {
    const proposal = this.preview();
    return new Set(
      proposal ? [proposal.before.id, ...proposal.related.map((e) => e.before.id)] : [],
    );
  });
  protected readonly ghosts = computed(() => {
    const proposal = this.preview();
    if (!proposal) return [];
    const visible = [];
    for (const change of [proposal, ...proposal.related]) {
      const ghost = this.ghost(change);
      if (ghost) visible.push(ghost);
    }
    return visible;
  });
  private ghost(change: TimelineEdit<T>) {
    const { before, after, action } = change;
    const origin = this.layout().items.get(before.id);
    const track = this.byRow().get(after.row);
    if (!origin || !track) return null;
    const lane = before.row === after.row ? origin.lane : track.first;
    if (
      after.end < this.start() ||
      after.start > this.end() ||
      this.rowTop(lane + 1) <= 0 ||
      this.rowTop(lane) >= this.height()
    )
      return null;
    const y = this.y(origin.lane),
      z = this.y(lane);
    const anchor = (bar: T) => this.x(action === 'move' ? (bar.start + bar.end) / 2 : bar[action]);
    const a = anchor(before),
      b = anchor(after);
    const sign = y < METRICS.arc ? 1 : -1;
    const edge = sign * (this.laneHeight() / 2 - METRICS.inset);
    const lift = sign * METRICS.arc;
    return {
      ...this.box(after, lane),
      d: `M${a} ${y + edge} C${a} ${y + lift} ${b} ${z + lift} ${b} ${z + edge}`,
    };
  }

  constructor() {
    afterNextRender(() => {
      const el = this.scrollport().nativeElement;
      el.scrollLeft = this.previous;
      const observer = new ResizeObserver(() =>
        this.size.set({ width: el.clientWidth, height: el.clientHeight }),
      );
      observer.observe(el);
      this.destroy.onDestroy(() => observer.disconnect());
    });
    const window = computed(
      () => {
        const { firstRow, lastRow } = this.range();
        return { start: this.start(), end: this.end(), firstRow, lastRow };
      },
      {
        equal: (a, b) =>
          a.firstRow === b.firstRow &&
          a.lastRow === b.lastRow &&
          a.start === b.start &&
          a.end === b.end,
      },
    );
    effect(() => {
      if (this.width() > 0) this.windowChange.emit(window());
    });
  }

  protected x(time: number) {
    return (time - this.start()) * this.unit();
  }
  private y(lane: number) {
    return (lane + 0.5) * this.laneHeight() - this.top();
  }
  protected rowTop(lane: number) {
    return lane * this.laneHeight() - this.top();
  }
  private box(bar: T, lane: number) {
    const left = this.x(bar.start),
      right = this.x(bar.end);
    const x = Math.max(0, left);
    const width = Math.min(this.width(), right) - x;
    return {
      bar,
      x: Math.max(
        0,
        Math.min(x - (bar.start === bar.end ? MIN_WIDTH / 2 : 0), this.width() - MIN_WIDTH),
      ),
      y: this.rowTop(lane) + METRICS.inset,
      width: Math.max(MIN_WIDTH, width),
      height: this.laneHeight() - 2 * METRICS.inset,
      left: left >= 0,
      right: right <= this.width(),
      label: bar.label + ' · ' + this.formatTime()(bar.start) + ' – ' + this.formatTime()(bar.end),
    };
  }

  protected scroll() {
    const el = this.scrollport().nativeElement;
    if (this.drag) this.cancel();
    this.top.set(el.scrollTop);
    const delta = el.scrollLeft - this.previous;
    if (delta) this.start.update((start) => start + delta / this.unit());
    if (Math.abs(el.scrollLeft - SCROLL_CENTRE) > SCROLL_LIMIT) el.scrollLeft = SCROLL_CENTRE;
    this.previous = el.scrollLeft;
  }

  protected begin(event: PointerEvent, bar: T, lane: number) {
    if (event.button !== 0 || !event.isPrimary || this.drag) return;
    this.dragged = false;
    const edge = (event.target as HTMLElement).dataset['edge'];
    const action = edge === 'start' || edge === 'end' ? edge : 'move';
    if (action === 'move' && !bar.movable) return;
    const button = event.currentTarget as HTMLElement;
    button.setPointerCapture(event.pointerId);
    const ids = this.groupIds(bar, action);
    const members = [bar];
    const items = this.layout().items;
    for (const id of ids) {
      const member = items.get(id)?.bar;
      if (member && member !== bar) members.push(member);
    }
    this.drag = {
      ids,
      members,
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      action,
      bar,
      lane,
      moved: false,
    };
  }
  protected move(event: PointerEvent) {
    const drag = this.drag;
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x,
      dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    this.dragged = drag.moved = true;
    const lane = drag.lane + Math.round(dy / this.laneHeight());
    const tracks = this.layout().tracks;
    const index = lowerBound(tracks, (t) => t.first + t.lanes.length > lane);
    const row =
      drag.action === 'move'
        ? (tracks[Math.min(index, tracks.length - 1)]?.row.id ?? drag.bar.row)
        : drag.bar.row;
    const delta = dx / this.unit();
    let alignment;
    if (this.edgeSnap() > 0 && !event.altKey && Math.abs(dx) >= DRAG_THRESHOLD) {
      if (!drag.edges) {
        const moving =
          this.linkMode() === 'ripple' && drag.action !== 'start'
            ? this.connections().downstream(drag.ids).visited
            : new Set(drag.ids);
        drag.edges = new TimelineEdges(
          this.range().visible.map((item) => item.bar),
          moving,
          this.start(),
          this.end(),
        );
      }
      alignment = drag.edges.nearest(
        drag.members,
        this.translate(drag.bar.row, row),
        drag.action,
        delta,
        this.edgeSnap() / this.unit(),
        this.snap(),
      );
    }
    const change = proposeEdit(
      drag.bar,
      drag.action,
      alignment?.delta ?? delta,
      this.snap(),
      row,
      !!alignment,
    );
    const proposal = change && this.plan(change, drag.ids, alignment?.time);
    this.preview.set(proposal);
    this.previewChange.emit(proposal);
  }
  protected finish(event: PointerEvent) {
    if (this.drag?.id !== event.pointerId) return;
    this.move(event);
    const change = this.preview();
    if (change) this.commit(change);
    this.cancel();
  }
  protected cancel() {
    if (!this.drag) return;
    this.drag = undefined;
    if (this.preview()) {
      this.preview.set(null);
      this.previewChange.emit(null);
    }
  }
  private plan(
    change: TimelineEdit<T>,
    ids = this.groupIds(change.before, change.action),
    snapTime?: number,
  ): TimelineProposal<T> {
    const items = this.layout().items;
    const group =
      ids.length > 1
        ? { ids, destination: this.translate(change.before.row, change.after.row) }
        : undefined;
    const result = this.connections().plan(
      change,
      this.linkMode(),
      (id) => items.get(id)?.bar,
      group,
    );
    const proposal = snapTime === undefined ? result : { ...result, snapTime };
    if (proposal.conflict || this.canEdit()(proposal)) return proposal;
    return { ...proposal, conflict: { reason: 'rejected', id: change.before.id } };
  }
  private commit(change: TimelineProposal<T>) {
    const { before, after } = change;
    if (this.layout().items.get(before.id)?.bar !== before) return;
    if (before.start === after.start && before.end === after.end && before.row === after.row)
      return;
    if (change.conflict) this.blocked.emit(change);
    else this.edit.emit(change);
  }
  protected key(event: KeyboardEvent, bar: T) {
    if (
      event.key === ' ' &&
      this.selection() !== null &&
      (event.ctrlKey || event.metaKey || event.shiftKey)
    ) {
      event.preventDefault();
      if (!event.repeat) this.toggle(bar);
      return;
    }
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const direction = event.key === 'ArrowLeft' ? -1 : 1;
    const action = event.shiftKey ? 'end' : event.altKey ? 'start' : 'move';
    const change = proposeEdit(bar, action, direction * this.snap(), this.snap());
    if (change) {
      event.preventDefault();
      this.commit(this.plan(change));
    }
  }
}
