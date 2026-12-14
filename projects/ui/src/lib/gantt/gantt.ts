import { adjacentBooking } from './navigation';
import { TimelineDirectory } from './packing';
import { indexComparisons, type TimelineComparison } from './comparison';
import type { TimelineRowMove } from './view';
import type { TimelineAxis } from './calendar';
import { TimelineAvailability, type TimelineClosure, type TimelineCollision } from './availability';
import { EdgeScroll, edgeSpeed, marqueeIds, type Marquee } from './gesture';
import { TimelineEdges } from './edges';
import { TimelineConnections, type TimelineLinkMode, type TimelineProposal } from './connections';
import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  Injector,
  viewChildren,
  input,
  model,
  output,
  signal,
  TemplateRef,
  viewChild,
} from '@angular/core';
import {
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
  /** True only for real, visible endpoints with an active pointer trim region. */
  trimStart: boolean;
  trimEnd: boolean;
}

/** Clipped comparison geometry. The implicit value is the scheduled item. */
export interface GanttComparisonContext<T extends TimelineBar> extends TimelineComparison {
  $implicit: T;
  width: number;
  height: number;
  left: boolean;
  right: boolean;
}

interface PointerOrigin {
  id: number;
  x: number;
  y: number;
  time: number;
  top: number;
  moved: boolean;
  pointer: PointerEvent;
}

interface RowDrag extends PointerOrigin {
  action: 'reorder';
  row: TimelineRow;
  rows: readonly TimelineRow[];
}

interface BoxDrag extends PointerOrigin {
  action: 'select';
  keep: readonly string[];
}

interface Drag<T extends TimelineBar> extends PointerOrigin {
  bar: T;
  lane: number;
  action: TimelineEdit['action'];
  edges?: { range: object; index: TimelineEdges };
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
  /** Replace the numeric ruler with a host supplied two-tier axis. */
  readonly axis = input<TimelineAxis>();
  /** Keep dependencies and collision checks complete when the displayed bars are filtered. */
  readonly editScope = input<readonly T[]>();
  private readonly scope = computed(() => {
    const scope = this.editScope();
    return scope && scope !== this.bars() ? new Map(scope.map((b) => [b.id, b])) : null;
  });
  readonly snap = input(1);
  /** Enable multi-select by supplying an array, initially empty. Null retains activation only. */
  readonly selection = model<readonly string[] | null>(null);
  /** Toggle membership on ordinary taps instead of opening the inspector. */
  readonly selecting = input(false);
  /** Pointer attraction radius in CSS pixels. Zero keeps grid snapping alone. */
  readonly edgeSnap = input(0);
  /** Keep the pointer moving through time and tracks while held near a plot edge. */
  readonly autoScroll = input(true);
  /** Live box bounds help paging hosts retain covered time until release. */
  readonly marqueeChange = output<{ start: number; end: number; count: number } | null>();
  protected readonly selected = computed(() => new Set(this.selection()));
  readonly laneHeight = input<number, number>(METRICS.lane, {
    transform: (value) =>
      Number.isFinite(value) ? Math.max(METRICS.inset * 3, value) : METRICS.lane,
  });
  readonly sidebarWidth = input<number>(METRICS.gutter);
  readonly sidebarTitle = input('Tracks');
  readonly formatTime = input<(time: number) => string>(numericLabel);
  /** Additional text for the native tooltip and accessible name, including compact content. */
  readonly describeBar = input<(bar: T) => string>();
  /** Optional second interval per item, such as a forecast or baseline. */
  readonly comparison = input<(bar: T) => TimelineComparison | undefined>();
  readonly comparisonTemplate = input<TemplateRef<GanttComparisonContext<T>>>();
  readonly barTemplate = input<TemplateRef<GanttBarContext<T>>>();
  /** Show sidebar grips and emit requests. The host owns the resulting row order. */
  readonly reorderable = input(false);
  /** Restrict moves to valid destinations, for instance rows of the same group. */
  readonly canReorder = input<(move: TimelineRowMove) => boolean>(() => true);
  readonly rowMove = output<TimelineRowMove>();
  readonly rowTemplate = input<TemplateRef<{ $implicit: TimelineRow }>>();
  /** Overlap validation is independent of stack or overlay rendering. */
  readonly collision = input<TimelineCollision<T>>('allow');
  /** Time bands that reject edits, even when occupying different lanes. */
  readonly unavailable = input<readonly TimelineClosure[]>([]);
  readonly canEdit = input<(proposal: TimelineProposal<T>) => boolean>(() => true);
  readonly activate = output<T>();
  readonly edit = output<TimelineProposal<T>>();
  readonly blocked = output<TimelineProposal<T>>();
  readonly previewChange = output<TimelineProposal<T> | null>();
  /** Paint the host's checked or retained draft without committing or echoing it as a gesture. */
  readonly reviewProposal = input<TimelineProposal<T> | null>(null);
  readonly windowChange = output<TimelineWindow>();

  private readonly scrollport = viewChild.required<ElementRef<HTMLElement>>('scrollport');
  private readonly destroy = inject(DestroyRef);
  private readonly size = signal({ width: 0, height: 0 });
  private readonly top = signal(0);
  private previous = SCROLL_CENTRE;
  private readonly plot = viewChild.required<ElementRef<HTMLElement>>('plot');
  private drag?: Drag<T> | BoxDrag | RowDrag;
  private readonly injector = inject(Injector);
  private readonly grips = viewChildren<ElementRef<HTMLButtonElement>>('grip');
  private readonly barButtons = viewChildren<ElementRef<HTMLButtonElement>>('barButton');
  protected readonly rowDrop = signal<{
    row: TimelineRow;
    y: number;
    line?: number;
    move?: TimelineRowMove;
  } | null>(null);
  protected readonly marquee = signal<Marquee | null>(null);
  protected readonly highlighted = computed(() => {
    const box = this.marquee();
    return box
      ? marqueeIds(
          this.layout().tracks,
          box,
          this.laneHeight(),
          METRICS.inset,
          MIN_WIDTH / this.unit(),
        )
      : this.selected();
  });
  protected readonly marqueeBox = computed(() => {
    const rect = this.marquee();
    if (!rect) return null;
    const left = Math.max(0, this.x(rect.start));
    const top = Math.max(0, rect.top - this.top());
    return {
      left,
      top,
      width: Math.max(1, Math.min(this.width(), this.x(rect.end)) - left),
      height: Math.max(1, Math.min(this.height(), rect.bottom - this.top()) - top),
    };
  });
  private readonly pan = new EdgeScroll((dx, dy) => {
    const el = this.scrollport().nativeElement;
    el.scrollBy(dx, dy);
    this.scroll();
  });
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
  private readonly directory = computed(() => new TimelineDirectory<T>(this.rows()));
  private readonly rowIndex = computed(() => this.directory().index);
  private translate(from: string, to: string) {
    const rows = this.rows();
    const index = this.rowIndex();
    const offset = index.get(to)! - index.get(from)!;
    return (row: string) => rows[index.get(row)! + offset]?.id;
  }
  private readonly gesture = signal<TimelineProposal<T> | null>(null);
  protected readonly preview = computed(() => this.reviewProposal() ?? this.gesture());
  protected readonly header = METRICS.header;
  protected readonly handleWidth = HANDLE_THRESHOLD;
  protected readonly width = computed(() => Math.max(0, this.size().width - this.sidebarWidth()));
  protected readonly height = computed(() => Math.max(0, this.size().height - this.header));
  protected readonly scrollWidth = SCROLL_CENTRE * 2;
  protected readonly layout = computed(() => this.directory().layout(this.bars()));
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
  private readonly comparisonIndex = computed(() => {
    const compare = this.comparison();
    return compare && indexComparisons(this.layout(), compare);
  });
  protected readonly comparisons = computed(() => {
    const query = this.comparisonIndex();
    if (!query) return [];
    const low = this.top() / this.laneHeight();
    const high = (this.top() + this.height()) / this.laneHeight();
    return query(low, high, this.start(), this.end()).map((item) => {
      const { x, width } = this.span(item);
      const height = METRICS.inset / item.count;
      const y = this.rowTop(item.lane + 1) - METRICS.inset + height * item.slice;
      const context: GanttComparisonContext<T> = {
        $implicit: item.bar,
        start: item.start,
        end: item.end,
        height,
        width: Math.max(1, width),
        left: item.start >= this.start(),
        right: item.end <= this.end(),
      };
      return { x, y, context };
    });
  });
  private readonly ruler = computed(() => this.axis()?.(this.start(), this.end(), this.unit()));
  private span(interval: { start: number; end: number }) {
    const x = Math.max(0, this.x(interval.start));
    return { x, width: Math.min(this.width(), this.x(interval.end)) - x };
  }
  protected readonly periods = computed(
    () => this.ruler()?.periods.map((p) => ({ ...p, ...this.span(p) })) ?? [],
  );
  protected readonly shade = computed(
    () => this.ruler()?.shade.map((p) => ({ ...p, ...this.span(p) })) ?? [],
  );
  protected readonly ticks = computed(() => {
    const custom = this.ruler();
    if (custom) return custom.ticks.map((t) => ({ ...t, x: this.x(t.time) }));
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
  private readonly availability = computed(() => {
    const rule = this.collision();
    if (rule === 'allow' && !this.unavailable().length) return null;
    return new TimelineAvailability<T>(
      rule === 'allow' ? [] : (this.editScope() ?? this.bars()),
      this.unavailable(),
      rule,
    );
  });
  protected readonly closures = computed(() => {
    const index = this.availability();
    if (!index || !this.unavailable().length) return [];
    const visible: {
      c: TimelineClosure;
      x: number;
      y: number;
      height: number;
      width: number;
      label: string;
    }[] = [];
    const append = (row: string | undefined, y: number, height: number) => {
      for (const c of index.closures(row, this.start(), this.end())) {
        const x = Math.max(0, this.x(c.start));
        const width = Math.min(this.width(), this.x(c.end)) - x;
        const label =
          c.label + ' · ' + this.formatTime()(c.start) + ' – ' + this.formatTime()(c.end);
        visible.push({ c, x, y, height, width, label });
      }
    };
    append(undefined, 0, this.height());
    for (const t of this.tracks())
      append(t.row.id, this.rowTop(t.first), t.lanes.length * this.laneHeight());
    return visible;
  });
  protected readonly blocker = computed(() => {
    const conflict = this.preview()?.conflict;
    return conflict?.reason === 'collision' ? conflict.id : null;
  });
  protected readonly blockedClosure = computed(() => {
    const conflict = this.preview()?.conflict;
    return conflict?.reason === 'unavailable' ? conflict.id : null;
  });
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
  private trackFor(id: string) {
    const index = this.rowIndex().get(id);
    return index === undefined ? undefined : this.layout().tracks[index];
  }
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
  /** Keep even a fully covered blocker visible on the moving bar. */
  protected readonly clash = computed(() => {
    const conflict = this.preview()?.conflict;
    if (conflict?.reason !== 'collision' && conflict?.reason !== 'unavailable') return null;
    const ghost = this.ghosts().find((item) => item.bar.id === conflict.movingId);
    if (!ghost || conflict.end < this.start() || conflict.start > this.end()) return null;
    const x = Math.max(0, this.x(conflict.start));
    const right = Math.min(this.width(), this.x(conflict.end));
    return { x, y: ghost.y, width: Math.max(1, right - x), height: ghost.height };
  });
  private ghost(change: TimelineEdit<T>) {
    const { before, after, action } = change;
    const origin = this.layout().items.get(before.id);
    const track = this.trackFor(after.row);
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
    this.destroy.onDestroy(() => this.pan.stop());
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
    const description = this.describeBar()?.(bar);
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
      label:
        bar.label +
        ' · ' +
        this.formatTime()(bar.start) +
        ' – ' +
        this.formatTime()(bar.end) +
        (description ? ' · ' + description : ''),
    };
  }

  /** Locate a resource even if its bookings have not loaded. Keep the time axis unchanged. */
  revealRow(id: string, align: 'start' | 'center' = 'center'): boolean {
    const track = this.trackFor(id);
    if (!track || this.drag || !this.height()) return false;
    const spare = Math.max(0, this.height() - track.lanes.length * this.laneHeight());
    this.scrollport().nativeElement.scrollTop =
      track.first * this.laneHeight() - (align === 'center' ? spare / 2 : 0);
    this.scroll();
    return true;
  }

  /** Centre a loaded, displayed bar in both dimensions without changing selection or focus. */
  reveal(id: string): boolean {
    const item = this.layout().items.get(id);
    if (!item || this.drag || !this.width()) return false;
    this.start.set((item.bar.start + item.bar.end - this.width() / this.unit()) / 2);
    const el = this.scrollport().nativeElement;
    el.scrollTop = (item.lane + 0.5) * this.laneHeight() - this.height() / 2;
    this.scroll();
    return true;
  }

  /** Restore keyboard focus by stable identity after repacking, revealing distant bars as needed. */
  focusBar(id: string): boolean {
    return this.focusOccurrence(id, false);
  }
  private readonly detector = inject(ChangeDetectorRef);
  private focusOccurrence(id: string, keyboard: boolean): boolean {
    const focus = () => {
      const button = this.barButtons().find(
        (ref) => ref.nativeElement.dataset['id'] === id,
      )?.nativeElement;
      if (!button) return;
      button.focus({ preventScroll: true });
      // The chart may itself extend below the page fold on a small screen.
      button.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    };
    const item = this.layout().items.get(id);
    if (!item || this.drag || !this.width() || !this.height()) return false;
    const { bar, lane } = item;
    const oldTop = this.top();
    const inTime =
      bar.start === bar.end
        ? bar.start >= this.start() && bar.start <= this.end()
        : bar.end > this.start() && bar.start < this.end();
    if (!inTime) {
      if (!this.reveal(id)) return false;
    } else {
      const top = this.rowTop(lane);
      const bottom = top + this.laneHeight();
      if (top < 0 || bottom > this.height()) {
        const delta = top < 0 ? top : Math.min(top, bottom - this.height());
        this.scrollport().nativeElement.scrollTop += delta;
        this.scroll();
      }
    }
    if (keyboard) {
      // A held arrow can repeat before the next frame. Render only when crossing the window.
      if (oldTop !== this.top()) this.detector.detectChanges();
      focus();
    } else afterNextRender(focus, { injector: this.injector });
    return true;
  }

  protected scroll() {
    const el = this.scrollport().nativeElement;
    const changed = this.top() !== el.scrollTop || this.previous !== el.scrollLeft;
    this.top.set(el.scrollTop);
    const delta = el.scrollLeft - this.previous;
    if (delta) this.start.update((start) => start + delta / this.unit());
    if (Math.abs(el.scrollLeft - SCROLL_CENTRE) > SCROLL_LIMIT) el.scrollLeft = SCROLL_CENTRE;
    this.previous = el.scrollLeft;
    if (changed && this.drag?.moved) this.updateDrag(this.drag);
  }

  private origin(event: PointerEvent): PointerOrigin {
    const rect = this.plot().nativeElement.getBoundingClientRect();
    return {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      time: this.start() + (event.clientX - rect.left) / this.unit(),
      top: this.top() + event.clientY - rect.top,
      moved: false,
      pointer: event,
    };
  }

  protected beginRow(event: PointerEvent, row: TimelineRow) {
    if (event.button !== 0 || !event.isPrimary || this.drag) return;
    const el = this.scrollport().nativeElement;
    el.setPointerCapture(event.pointerId);
    (event.currentTarget as HTMLElement).focus({ preventScroll: true });
    event.preventDefault();
    this.drag = { ...this.origin(event), action: 'reorder', row, rows: this.rows() };
  }

  private rowRequest(from: string, to?: string) {
    if (!this.reorderable() || to === undefined || from === to) return;
    const move = { from, to };
    return this.canReorder()(move) ? move : undefined;
  }

  /** Maintain focus even when the destination was outside the virtual window. */
  protected rowKey(event: KeyboardEvent, row: TimelineRow) {
    if (this.drag || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
    event.preventDefault();
    const step = event.key === 'ArrowUp' ? -1 : 1;
    const target = this.rows()[this.rowIndex().get(row.id)! + step];
    const move = this.rowRequest(row.id, target?.id);
    if (!move) return;
    this.rowMove.emit(move);
    const focus = () =>
      this.grips()
        .find((ref) => ref.nativeElement.dataset['row'] === row.id)
        ?.nativeElement.focus({ preventScroll: true });
    afterNextRender(
      () => {
        const track = this.trackFor(row.id);
        if (!track) return;
        const y = this.y(track.first) + ((track.lanes.length - 1) * this.laneHeight()) / 2;
        const margin = Math.min(this.laneHeight() / 2, this.height() / 2);
        const delta = y - Math.min(this.height() - margin, Math.max(margin, y));
        if (!delta) return focus();
        this.scrollport().nativeElement.scrollTop += delta;
        this.scroll();
        afterNextRender(focus, { injector: this.injector });
      },
      { injector: this.injector },
    );
  }

  protected beginBox(event: PointerEvent) {
    if (
      event.button !== 0 ||
      !event.isPrimary ||
      this.drag ||
      this.selection() === null ||
      (event.pointerType === 'touch' && !this.selecting()) ||
      (event.target as Element).closest('.bar')
    )
      return;
    this.dragged = false;
    const el = this.scrollport().nativeElement;
    el.setPointerCapture(event.pointerId);
    el.focus({ preventScroll: true });
    this.drag = {
      ...this.origin(event),
      action: 'select',
      keep: event.ctrlKey || event.metaKey || event.shiftKey ? this.selection()! : [],
    };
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
      ...this.origin(event),
      action,
      bar,
      lane,
    };
  }
  protected move(event: PointerEvent) {
    const drag = this.drag;
    if (!drag || drag.id !== event.pointerId) return;
    if (!drag.moved) {
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < DRAG_THRESHOLD) return;
      this.dragged = drag.moved = true;
      // A virtualized source can disappear. Leave clicks on the original button until this point.
      const el = this.scrollport().nativeElement;
      if (event.type === 'pointermove') el.setPointerCapture(event.pointerId);
      el.focus({ preventScroll: true });
    }
    drag.pointer = event;
    this.updateDrag(drag);
  }

  private updateDrag(drag: Drag<T> | BoxDrag | RowDrag) {
    const event = drag.pointer;
    const rect = this.plot().nativeElement.getBoundingClientRect();
    const x = Math.max(0, Math.min(this.width(), event.clientX - rect.left));
    const y = Math.max(0, Math.min(this.height(), event.clientY - rect.top));
    const time = this.start() + x / this.unit();
    const top = this.top() + y;
    if (this.autoScroll()) {
      const vy =
        drag.action === 'move' || drag.action === 'select' || drag.action === 'reorder'
          ? edgeSpeed(y, this.height())
          : 0;
      const limit = this.layout().height * this.laneHeight() - this.height();
      const canPan = vy < 0 ? this.top() > 0 : this.top() < limit;
      this.pan.update(drag.action === 'reorder' ? 0 : edgeSpeed(x, this.width()), canPan ? vy : 0);
    } else this.pan.stop();

    if (drag.action === 'reorder') {
      const tracks = this.layout().tracks;
      // At the bottom edge the pointer can sit exactly one pixel past the final track.
      const hit = this.top() + Math.min(y, Math.max(0, this.height() - 1));
      const index = lowerBound(tracks, (t) => (t.first + t.lanes.length) * this.laneHeight() > hit);
      const target = tracks[index];
      const move = this.rowRequest(drag.row.id, target?.row.id);
      const below = index > this.rowIndex().get(drag.row.id)!;
      const line = move ? this.rowTop(target.first + (below ? target.lanes.length : 0)) : undefined;
      this.rowDrop.set({ row: drag.row, y, line, move });
      return;
    }
    if (drag.action === 'select') {
      const start = Math.min(time, drag.time);
      const end = Math.max(time, drag.time);
      this.marquee.set({
        start,
        end,
        top: Math.min(top, drag.top),
        bottom: Math.max(top, drag.top),
        keep: drag.keep,
      });
      this.marqueeChange.emit({ start, end, count: this.highlighted().size });
      return;
    }
    const dy = top - drag.top;
    const lane = drag.lane + Math.round(dy / this.laneHeight());
    const tracks = this.layout().tracks;
    const index = lowerBound(tracks, (t) => t.first + t.lanes.length > lane);
    const row =
      drag.action === 'move'
        ? (tracks[Math.min(index, tracks.length - 1)]?.row.id ?? drag.bar.row)
        : drag.bar.row;
    const delta = time - drag.time;
    let alignment;
    if (this.edgeSnap() > 0 && !event.altKey && Math.abs(delta * this.unit()) >= DRAG_THRESHOLD) {
      const range = this.range();
      if (drag.edges?.range !== range) {
        const moving =
          this.linkMode() === 'ripple' && drag.action !== 'start'
            ? this.connections().downstream(drag.ids).visited
            : new Set(drag.ids);
        drag.edges = {
          range,
          index: new TimelineEdges(
            range.visible.map((item) => item.bar),
            moving,
            this.start(),
            this.end(),
          ),
        };
      }
      alignment = drag.edges.index.nearest(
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
    this.gesture.set(proposal);
    this.previewChange.emit(proposal);
  }
  protected finish(event: PointerEvent) {
    if (this.drag?.id !== event.pointerId) return;
    this.move(event);
    const row = this.rowDrop()?.move;
    if (row && this.drag.action === 'reorder') {
      const rows = this.rows();
      const original = this.drag.rows;
      if (original.length === rows.length && original.every((r, i) => r.id === rows[i].id))
        this.rowMove.emit(row);
    }
    const change = this.gesture();
    if (this.marquee()) this.selection.set([...this.highlighted()]);
    if (change) this.commit(change);
    this.cancel();
  }
  protected lost(event: PointerEvent) {
    // Ignore the button surrendering capture to the viewport.
    if (event.target === event.currentTarget || !this.drag?.moved) this.cancel(event);
  }
  protected cancel(event?: PointerEvent) {
    if (!this.drag || (event && this.drag.id !== event.pointerId)) return;
    const id = this.drag.id;
    this.drag = undefined;
    this.rowDrop.set(null);
    this.pan.stop();
    const el = this.scrollport().nativeElement;
    if (el.hasPointerCapture(id)) el.releasePointerCapture(id);
    if (this.marquee()) {
      this.marquee.set(null);
      this.marqueeChange.emit(null);
    }
    if (this.gesture()) {
      this.gesture.set(null);
      this.previewChange.emit(null);
    }
  }
  /** Start an exact move from a host action using the same selection and guards as a drag. */
  proposeMove(id: string): TimelineProposal<T> | null {
    const before = this.layout().items.get(id)?.bar;
    if (!before?.movable || this.drag) return null;
    return this.plan({ before, after: before, action: 'move' });
  }

  private plan(
    change: TimelineEdit<T>,
    ids = this.groupIds(change.before, change.action),
    snapTime?: number,
  ): TimelineProposal<T> {
    const items = this.layout().items;
    const scope = this.scope();
    if (scope && ids.length > 1) {
      for (const id of ids)
        if (!items.has(id) && scope.has(id))
          return { ...change, related: [], conflict: { reason: 'filtered', id } };
    }
    const group =
      ids.length > 1
        ? { ids, destination: this.translate(change.before.row, change.after.row) }
        : undefined;
    const result = this.connections().plan(
      change,
      this.linkMode(),
      (id) => items.get(id)?.bar ?? scope?.get(id),
      group,
    );
    const proposal = snapTime === undefined ? result : { ...result, snapTime };
    if (proposal.conflict) return proposal;
    const conflict = this.availability()?.conflict(proposal);
    if (conflict) return { ...proposal, conflict };
    if (this.canEdit()(proposal)) return proposal;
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
      event.key === 'Enter' &&
      this.selecting() &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.shiftKey &&
      !event.altKey
    ) {
      event.preventDefault();
      if (!event.repeat) this.activate.emit(bar);
      return;
    }
    if (
      event.key === ' ' &&
      this.selection() !== null &&
      (event.ctrlKey || event.metaKey || event.shiftKey)
    ) {
      event.preventDefault();
      if (!event.repeat) this.toggle(bar);
      return;
    }
    if (
      (event.key === 'ArrowUp' || event.key === 'ArrowDown') &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      !event.shiftKey &&
      !this.drag
    ) {
      const { tracks, items } = this.layout();
      const item = items.get(bar.id);
      if (!item) return;
      const next = adjacentBooking(
        tracks,
        item,
        event.key === 'ArrowUp' ? -1 : 1,
        this.start(),
        this.end(),
      );
      if (next) {
        event.preventDefault();
        this.focusOccurrence(next.id, true);
      }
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
