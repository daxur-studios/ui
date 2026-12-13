import {
  ChangeDetectionStrategy,
  Component,
  computed,
  signal,
  linkedSignal,
  inject,
  viewChild,
  afterNextRender,
  Injector,
  ElementRef,
} from '@angular/core';
import { BreakpointObserver } from '@angular/cdk/layout';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import {
  UiGantt,
  projectTimeline,
  utcTimelineAxis,
  type TimelineProposal,
  type TimelineWindow,
} from '@daxur-studios/ui';
import { clips, connections, cuts, fleet, flights, tracks, type Segment } from './data';

/** Time formats stay in the application so the library can handle media frames too. */
const HOUR = 60;
/** Repeat the clock on either side of midnight. */
const DAY = 24 * HOUR;
/** Pan by a full week on the weekly ruler. */
const WEEK = 7 * DAY;
/** Keep this sample anchored to its published schedule, independent of device timezone. */
const EPOCH = Date.UTC(2026, 11, 13);
/** Map the planner's minute units to UTC timestamps. */
const MINUTE_MS = 60_000;
/** Fit multiple dates on desktop while preserving tappable day counts. */
const DAY_WIDTH = { day: 560, week: 132, month: 36 };
type Period = 'hours' | keyof typeof DAY_WIDTH;
/** Share the date formatter across hundreds of summary cells. */
const shortDate = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});
function dateLabel(value: number) {
  return shortDate.format(EPOCH + value * MINUTE_MS);
}
/** Frame rate of the editing example. */
const FPS = 25;
/** Initial 06:00 UTC left edge. */
const MORNING = 6 * HOUR;
/** Smallest flight scheduling increment in minutes. */
const STEP = 5;
/** Time to pixel ratios from overview to precise trimming. */
const SCALES = [0.45, 0.9, 1.8, 3.6, 7.2];
/** Start with enough space for a route and its times. */
const INITIAL = 2;
/** Fit a narrow sidebar on small screens. */
const SIDEBAR = 160;
/** Leave visual context on both sides of a zoomed selection. */
const FOCUS_FRACTION = 0.8;
/** Consistent two-digit clocks. */
function pad(value: number) {
  return String(value).padStart(2, '0');
}
function clock(value: number) {
  const minutes = ((Math.round(value) % DAY) + DAY) % DAY;
  return pad(Math.floor(minutes / HOUR)) + ':' + pad(minutes % HOUR);
}
function frames(value: number) {
  return (
    (value < 0 ? '−' : '') +
    pad(Math.floor(Math.abs(value) / FPS)) +
    ':' +
    pad(Math.abs(Math.round(value)) % FPS)
  );
}

/** Flights keep their original day's ID even if a drag crosses midnight. */
function sourceDay(id: string) {
  return id.includes('/') ? Number(id.split('/')[0]) : 0;
}

/** Standby represents crew availability and does not reserve an aircraft. */
function occupiesAircraft(a: Segment, b: Segment) {
  return a.kind !== 'standby' && b.kind !== 'standby';
}

/** Create each day's bars once while loaded so concurrent edits can be detected by identity. */
function flightPage(day: number) {
  const key = (id: string) => (day === 0 ? id : day + '/' + id);
  return {
    closures: [
      {
        id: key('inspection'),
        label: 'Inspection',
        row: 'G-AX01',
        start: day * DAY + 810,
        end: day * DAY + 885,
      },
      {
        id: key('wash'),
        label: 'Wash',
        row: 'G-AX02',
        start: day * DAY + 500,
        end: day * DAY + 545,
      },
    ],
    bars: flights.map((b) => ({
      ...b,
      id: key(b.id),
      start: b.start + day * DAY,
      end: b.end + day * DAY,
    })),
    links: connections.map((link) => ({ from: key(link.from), to: key(link.to) })),
  };
}

/** Local, editable examples. Reloading restores the sample data. */
@Component({
  selector: 'demo-gantt',
  imports: [RouterLink, UiGantt],
  templateUrl: './gantt-page.html',
  styleUrl: './gantt-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GanttPage {
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('details');
  protected readonly video = signal(false);
  protected readonly ripple = signal(true);
  protected readonly selecting = signal(false);
  protected readonly selection = signal<readonly string[] | null>([]);
  /** Close enough to align a mouse or fingertip without losing deliberate grid moves. */
  protected readonly edgeRadius = 6;
  protected readonly count = computed(() => this.selection()?.length ?? 0);
  protected clearGroup() {
    this.setSelection([]);
    this.selecting.set(false);
    this.notice.set('');
  }
  protected toggleSelect() {
    this.selecting.update((on) => !on);
    this.notice.set('');
  }
  protected readonly light = signal(false);
  protected readonly start = signal(MORNING);
  protected readonly zoom = signal(INITIAL);
  private readonly chart = viewChild.required<UiGantt<Segment>>(UiGantt);
  private readonly injector = inject(Injector);
  protected readonly search = signal('');
  protected readonly order = signal('default');
  protected readonly only = signal(false);
  protected readonly onlySelected = computed(() => this.only() && !!this.count());
  protected readonly cursor = signal<string | null>(null);
  private readonly cursorIndex = computed(
    () => this.selection()?.indexOf(this.cursor() ?? '') ?? -1,
  );
  protected readonly period = signal<Period>('hours');
  protected readonly overview = computed(
    () => this.period() === 'week' || this.period() === 'month',
  );
  protected readonly axis = computed(() => {
    const period = this.period();
    return period === 'hours'
      ? undefined
      : utcTimelineAxis(period, {
          epochMs: EPOCH,
          unitMs: MINUTE_MS,
          workingHours: period === 'day' ? [6, 18] : undefined,
        });
  });
  protected readonly scale = computed(() => {
    const period = this.period();
    return period === 'hours' ? SCALES[this.zoom()] : DAY_WIDTH[period] / DAY;
  });
  private readonly chosen = computed(() => new Set(this.selection()));
  /** A selected-only view temporarily overrides the search, which is restored on exit. */
  protected readonly view = computed(() => {
    const rows = this.rows(),
      bars = this.bars();
    const query = this.search().toLowerCase().replace(/\s/g, '');
    const only = this.onlySelected();
    const order = this.order();
    if (!only && !query && order === 'default') return { rows, bars };
    const ids = only ? this.chosen() : null;
    const priority =
      order === 'selected'
        ? new Set(bars.filter((b) => this.chosen().has(b.id)).map((b) => b.row))
        : null;
    return projectTimeline(rows, bars, {
      includeBar: (bar, row) =>
        ids
          ? ids.has(bar.id)
          : !query ||
            [row.label, row.detail, bar.code, bar.label, bar.kind].some((value) =>
              value.toLowerCase().replace(/\s/g, '').includes(query),
            ),
      hideEmpty: only || !!query,
      compareRows: priority
        ? (a, b) => Number(priority.has(b.id)) - Number(priority.has(a.id))
        : order === 'default'
          ? undefined
          : order === 'reverse'
            ? (a, b) => b.label.localeCompare(a.label)
            : (a, b) => a.detail.localeCompare(b.detail),
    });
  });
  protected readonly hidden = computed(() => {
    if (!this.count() || this.view().bars === this.bars()) return 0;
    const chosen = this.chosen();
    let hidden = chosen.size;
    for (const b of this.view().bars) if (chosen.has(b.id)) hidden--;
    return hidden;
  });
  /** Include matches in the entire time window, even below the fold. */
  protected readonly matches = computed(() => {
    const window = this.current();
    if (!window) return [];
    const chosen = this.chosen();
    return this.view().bars.filter(
      (b) =>
        !chosen.has(b.id) &&
        b.start < window.end &&
        (b.start === b.end ? b.start >= window.start : b.end > window.start),
    );
  });
  protected addMatches() {
    this.setSelection([...(this.selection() ?? []), ...this.matches().map((b) => b.id)]);
    this.selecting.set(true);
  }
  protected setSelection(ids: readonly string[] | null) {
    this.selection.set(ids);
    if (!ids?.length) this.only.set(false);
    this.cursor.set(null);
    this.notice.set('');
  }
  protected filter(value: string) {
    this.cursor.set(null);
    this.search.set(value);
    this.only.set(false);
    this.notice.set('');
  }
  protected toggleOnly() {
    this.only.set(!this.onlySelected());
    this.notice.set('');
  }
  /** Reveal after the filtered rows and new scroll height have actually rendered. */
  private reveal(id: string) {
    afterNextRender(() => this.chart().reveal(id), { injector: this.injector });
  }
  protected visit(direction: number) {
    const ids = this.selection();
    if (!ids?.length) return;
    const index = this.cursorIndex();
    const next =
      index < 0
        ? direction > 0
          ? 0
          : ids.length - 1
        : (index + direction + ids.length) % ids.length;
    const id = ids[next];
    this.cursor.set(id);
    if (this.hidden()) this.only.set(true);
    if (this.period() !== 'hours') {
      this.period.set('hours');
      this.zoom.set(INITIAL);
    }
    this.notice.set(next + 1 + ' / ' + ids.length + ' · ' + id);
    this.reveal(id);
  }
  /** Summarise by UTC start day so a tiny hit target opens a useful detail view. */
  protected readonly displayed = computed(() => {
    const bars = this.view().bars;
    if (!this.overview()) return bars;
    const days = new Map<string, Segment[]>();
    for (const bar of bars) {
      const id = bar.row + '/' + Math.floor(bar.start / DAY);
      const items = days.get(id) ?? [];
      items.push(bar);
      days.set(id, items);
    }
    return Array.from(days, ([id, items]): Segment => {
      const { row, start } = items[0];
      const day = Math.floor(start / DAY) * DAY;
      const picked = items.some((item) => this.chosen().has(item.id));
      return {
        id,
        row,
        start: day,
        end: day + DAY,
        code: String(items.length),
        kind: 'leg',
        hasSelection: picked,
        label:
          row +
          ' · ' +
          dateLabel(day) +
          ' · ' +
          items.length +
          (items.length === 1 ? ' booking' : ' bookings'),
      };
    });
  });
  protected setPeriod(period: Period) {
    if (this.period() === period) return;
    const view = this.current();
    const centre = view ? (view.start + view.end) / 2 : this.start();
    const width = view ? (view.end - view.start) * this.scale() : 0;
    this.period.set(period);
    this.start.set(centre - width / this.scale() / 2);
    this.notice.set('');
  }
  protected activate(bar: Segment) {
    if (!this.overview()) return this.inspect(bar);
    const first = this.view()
      .bars.filter((b) => b.row === bar.row && b.start >= bar.start && b.start < bar.end)
      .sort((a, b) => a.start - b.start)[0];
    if (!first) return;
    this.period.set('hours');
    this.zoom.set(INITIAL);
    this.start.set(first.start - HOUR / 2);
    this.notice.set(bar.label);
    this.reveal(first.id);
  }

  protected readonly max = SCALES.length - 1;
  protected readonly rows = computed(() => (this.video() ? tracks : fleet));
  protected readonly marquee = signal<{ start: number; end: number; count: number } | null>(null);
  /** Retain the rectangle and a margin so paging never erases the far end of a selection. */
  private readonly firstDay = computed(() =>
    Math.floor(Math.min(this.current()?.start ?? MORNING, this.marquee()?.start ?? Infinity) / DAY),
  );
  private readonly lastDay = computed(() =>
    Math.floor(Math.max(this.current()?.end ?? MORNING, this.marquee()?.end ?? -Infinity) / DAY),
  );
  private readonly draggingDay = computed(() => {
    const id = this.preview()?.before.id;
    return id ? sourceDay(id) : null;
  });
  /** Pin only the days needed by the active gesture, selection and local edit history. */
  private readonly days = computed(() => {
    const days = new Set<number>();
    for (let d = this.firstDay() - 1; d <= this.lastDay() + 1; d++) days.add(d);
    const drag = this.draggingDay();
    if (drag !== null) days.add(drag);
    for (const id of this.selection() ?? []) days.add(sourceDay(id));
    for (const id of this.changes().keys()) days.add(sourceDay(id));
    return days;
  });
  private readonly cache = linkedSignal<Set<number>, Map<number, ReturnType<typeof flightPage>>>({
    source: this.days,
    computation: (days, previous) => {
      const next = new Map<number, ReturnType<typeof flightPage>>();
      for (const day of days) next.set(day, previous?.value.get(day) ?? flightPage(day));
      return next;
    },
  });
  private readonly pages = computed(() => [...this.cache().values()]);
  private readonly changes = signal(new Map<string, Segment>());
  protected readonly bars = computed(() => {
    const source = this.video() ? clips : this.pages().flatMap((page) => page.bars);
    const edits = this.changes();
    return source.map((b) => edits.get(b.id) ?? b);
  });
  private readonly labels = computed(() => new Map(this.bars().map((b) => [b.id, b.label])));
  protected readonly links = computed(() =>
    this.video() ? (this.ripple() ? cuts : []) : this.pages().flatMap((page) => page.links),
  );
  protected readonly checkSlots = signal(false);
  protected readonly collision = computed(() =>
    !this.video() && this.checkSlots() ? occupiesAircraft : ('allow' as const),
  );
  protected readonly closures = computed(() =>
    this.video() || !this.checkSlots() ? [] : this.pages().flatMap((page) => page.closures),
  );
  protected toggleSlots() {
    this.checkSlots.update((on) => !on);
    this.notice.set(
      this.checkSlots()
        ? 'Avoid occupied slots and striped closures'
        : 'Overlapping bookings stack',
    );
  }
  protected readonly guides = computed(() =>
    this.video()
      ? [
          { start: 86, label: 'Playhead' },
          { start: 288, end: 412, label: 'In / out' },
        ]
      : [
          { start: 487, label: '08:07' },
          { start: 630, end: 675, label: 'Slot window' },
        ],
  );
  protected readonly time = computed(() => (this.video() ? frames : clock));
  protected readonly tick = computed(() =>
    this.video() ? [200, 100, 50, 25, 10][this.zoom()] : HOUR * [4, 2, 1, 0.5, 0.25][this.zoom()],
  );
  protected readonly step = computed(() => (this.video() ? 1 : STEP));
  protected readonly current = signal<TimelineWindow | null>(null);
  protected readonly selected = signal<Segment | null>(null);
  protected readonly preview = signal<TimelineProposal<Segment> | null>(null);
  protected readonly history = signal<Segment[][]>([]);
  protected readonly notice = signal('');
  protected readonly sidebar = SIDEBAR;
  private readonly breakpoint = toSignal(inject(BreakpointObserver).observe('(max-width: 680px)'));
  protected readonly compact = computed(() => this.breakpoint()?.matches);
  protected readonly date = computed(() => dateLabel(this.start()));
  protected toggleRipple() {
    this.ripple.update((on) => !on);
    this.notice.set(
      this.ripple() ? 'Linked bars follow the end time' : 'Linked bars stay in place',
    );
  }
  /** Include offscreen dependents in the count, even when no preview will fit. */
  protected describe({ after, related, conflict, groupSize, snapTime }: TimelineProposal<Segment>) {
    if (conflict) {
      if (conflict.reason === 'unavailable') {
        const c = conflict.closure;
        return (
          'Blocked · ' +
          conflict.movingId +
          ' · ' +
          c.label +
          ' ' +
          clock(c.start) +
          ' – ' +
          clock(c.end)
        );
      }
      if (conflict.reason === 'collision') {
        const label = this.labels().get(conflict.id);
        return (
          'Blocked · ' +
          conflict.movingId +
          ' overlaps ' +
          conflict.id +
          (label ? ' · ' + label : '')
        );
      }
      const reason = {
        filtered: 'hidden by filter · show selected first',
        locked: 'locked',
        missing: 'not loaded',
        order: 'connection conflict',
        row: 'outside tracks',
        cycle: 'circular link',
        rejected: 'edit rejected',
      }[conflict.reason];
      return 'Blocked · ' + conflict.id + ' · ' + reason;
    }
    const linked = related.length + 1 - (groupSize ?? 1);
    const extra =
      (groupSize ? ' · ' + groupSize + ' selected' : '') +
      (linked ? ' · +' + linked + ' linked' : '') +
      (snapTime === undefined ? '' : ' · Aligned ' + this.time()(snapTime));
    return after.code + ' · ' + this.time()(after.start) + ' – ' + this.time()(after.end) + extra;
  }
  protected changeExample(video: boolean) {
    if (this.video() === video) return;
    this.clearGroup();
    this.filter('');
    this.order.set('default');
    this.video.set(video);
    this.history.set([]);
    this.notice.set('');
    this.resetView();
  }
  protected resetView() {
    this.period.set('hours');
    this.start.set(this.video() ? 0 : MORNING);
    this.zoom.set(INITIAL);
  }
  protected pan(direction: number) {
    const period = this.period();
    if (period === 'month') {
      const d = new Date(EPOCH + this.start() * MINUTE_MS);
      const day = d.getUTCDate();
      d.setUTCMonth(d.getUTCMonth() + direction + 1, 0);
      d.setUTCDate(Math.min(day, d.getUTCDate()));
      this.start.set((d.getTime() - EPOCH) / MINUTE_MS);
      return;
    }
    const stride = period === 'hours' ? this.tick() : period === 'day' ? DAY : WEEK;
    this.start.update((t) => t + direction * stride);
  }
  protected magnify(direction: number) {
    const view = this.current();
    if (view)
      this.start.update(
        (t) =>
          t + ((view.end - view.start) * (1 - this.scale() / SCALES[this.zoom() + direction])) / 2,
      );
    this.zoom.update((z) => z + direction);
  }
  protected focusBar(bar: Segment) {
    const view = this.current();
    if (!view) return;
    const width = (view.end - view.start) * this.scale();
    const fit =
      SCALES.filter((scale) => scale * (bar.end - bar.start) <= width * FOCUS_FRACTION).length - 1;
    this.period.set('hours');
    this.zoom.set(Math.max(0, fit));
    this.start.set((bar.start + bar.end - width / this.scale()) / 2);
    this.dialog().nativeElement.close();
  }
  protected inspect(bar: Segment) {
    this.selected.set(bar);
    this.dialog().nativeElement.showModal();
  }
  /** Install one immutable snapshot for a drop, keyboard edit or undo. */
  private replace(bars: Segment[]) {
    this.changes.update((items) => {
      const next = new Map(items);
      for (const bar of bars) next.set(bar.id, bar);
      return next;
    });
  }
  protected apply(proposal: TimelineProposal<Segment>) {
    const edits = [proposal, ...proposal.related];
    this.history.update((list) => [...list, edits.map((edit) => edit.before)]);
    this.replace(edits.map((edit) => edit.after));
    this.notice.set(this.describe(proposal));
  }
  protected undo() {
    const last = this.history().at(-1);
    if (last) {
      this.replace(last);
      this.history.update((list) => list.slice(0, -1));
      this.notice.set('Last edit undone');
    }
  }
}
