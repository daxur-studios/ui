import { AssignmentBoard } from './assignment-board';
import { CrewEditor } from './crew-editor';
import { Dispatch, assigned, type Pair } from './dispatch';
import { TimelineFind } from './timeline-find';
import { matchesSegment, seekSegment } from './find-segment';
import type { TimelineLookup, TimelineHit } from '@daxur-studios/ui';
import { TimelineFilters } from './timeline-filters';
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
  groupTimeline,
  reorderTimelineRows,
  type TimelineRowMove,
  projectTimeline,
  utcTimelineAxis,
  type TimelineProposal,
  type TimelineWindow,
} from '@daxur-studios/ui';
import { SavedViews, type ViewState } from './saved-views';
import { FlightDetails } from './flight-details';
import { RosterPage } from './roster-page';
import { ViewUrl } from './view-url';
import { LegShell } from './leg-shell';
import { FlightBar } from './flight-bar';
import { Estimate } from './estimate';
import { LensPanel } from './lens-panel';
import {
  LENSES,
  STYLES,
  operations,
  status,
  comparison,
  report,
  type Lens,
  type Style,
} from './operations';
import { clips, connections, cuts, fleet, flights, tracks, type Track, type Segment } from './data';

import { HOUR, DAY, EPOCH, MINUTE_MS, pad, clock, dateLabel } from './time';
/** Pan by a full week on the weekly ruler. */
const WEEK = 7 * DAY;
/** Fit multiple dates on desktop while preserving tappable day counts. */
const DAY_WIDTH = { day: 560, week: 132, month: 36 };
type Period = 'hours' | keyof typeof DAY_WIDTH;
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
      report: report(b, day * DAY),
      start: b.start + day * DAY,
      end: b.end + day * DAY,
    })),
    links: connections.map((link) => ({ from: key(link.from), to: key(link.to) })),
  };
}

/** Local, editable examples. Reloading restores the sample data. */
@Component({
  selector: 'demo-gantt',
  imports: [
    RouterLink,
    UiGantt,
    RosterPage,
    AssignmentBoard,
    CrewEditor,
    TimelineFilters,
    TimelineFind,
    LegShell,
    FlightBar,
    Estimate,
    LensPanel,
    FlightDetails,
    SavedViews,
  ],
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
  protected readonly lens = signal<Lens>('Schedule');
  protected readonly shape = signal<Style>('Bracket');
  protected readonly revised = signal(false);
  protected readonly attention = signal(false);
  protected readonly activeLens = computed<Lens>(() => (this.video() ? 'Schedule' : this.lens()));
  protected readonly operational = computed(
    () => this.activeLens() !== 'Schedule' && !this.overview(),
  );
  protected readonly tracking = computed(() => this.operational() && this.lens() === 'Tracking');
  protected readonly comparison = computed(() => {
    if (!this.tracking()) return undefined;
    const revised = this.revised(),
      shape = this.shape();
    return (bar: Segment) => comparison(bar, operations(bar, revised), shape);
  });
  protected readonly dispatch = computed(() => new Dispatch(this.bars()));
  protected readonly assigned = assigned;
  protected readonly info = (bar: Segment) =>
    operations(bar, this.revised(), this.dispatch().issues.get(bar.id));
  protected readonly describeBar = (bar: Segment) => {
    if (bar.kind !== 'leg' || this.overview()) return '';
    const type = bar.positioning ? 'Positioning' : 'Customer';
    if (!this.operational()) return bar.code + ' · ' + type + (bar.movable ? '' : ' · Locked');
    const info = this.info(bar);
    const state = status(this.lens(), info);
    const estimate = this.tracking() && info.estimate;
    return (
      bar.code +
      ' · ' +
      type +
      ' · ' +
      (this.lens() === 'Crew' && info.issues.length
        ? info.issues.map((i) => i.text).join(' · ')
        : state.text) +
      (estimate ? ' · Estimated ' + clock(estimate.start) + ' – ' + clock(estimate.end) : '')
    );
  };
  protected chooseLens(lens: Lens) {
    if (this.overview() && lens !== 'Schedule') this.setPeriod('hours');
    if (lens === this.lens()) return;
    this.lens.set(lens);
    this.attention.set(false);
    this.notice.set('');
  }
  protected readonly search = signal('');
  protected readonly order = signal('default');
  protected readonly grouped = computed(() => this.order() === 'grouped');
  protected readonly manual = computed(() => this.grouped() || this.order() === 'manual');
  private readonly custom = signal<readonly Track[] | null>(null);
  protected readonly collapsed = signal<ReadonlySet<string>>(new Set());
  private readonly groupIds = computed(
    () => new Map(this.rows().map((row) => [row.id, row.group])),
  );
  protected readonly canReorder = ({ from, to }: TimelineRowMove) =>
    !this.grouped() || this.groupIds().get(from) === this.groupIds().get(to);
  protected moveRow(move: TimelineRowMove) {
    if (!this.manual() || !this.canReorder(move)) return;
    const candidates = this.view().rows.filter((row) =>
      this.canReorder({ from: move.from, to: row.id }),
    );
    const next = reorderTimelineRows(this.custom() ?? this.rows(), move, candidates);
    this.custom.set(next);
    this.notice.set(
      move.from +
        ' moved to position ' +
        (this.view().rows.findIndex((row) => row.id === move.from) + 1),
    );
  }
  protected toggleGroup(id: string) {
    const next = new Set(this.collapsed());
    if (!next.delete(id)) next.add(id);
    this.collapsed.set(next);
    this.notice.set('');
  }
  protected resetRows() {
    this.custom.set(null);
    this.expandAll();
  }
  protected expandAll() {
    this.collapsed.set(new Set());
    this.notice.set('');
  }
  protected readonly only = signal(false);
  protected readonly onlySelected = computed(() => this.only() && !!this.count());
  protected readonly cursor = signal<string | null>(null);
  private readonly finder = viewChild(TimelineFind);
  private readonly extra = signal<string | null>(null);
  protected readonly lookup: TimelineLookup = async (q) =>
    seekSegment(q, this.video(), this.changes(), this.assignments());
  /** Include the single result even when hidden by the current filter. */
  protected jump(hit: TimelineHit) {
    this.period.set('hours');
    this.zoom.set(INITIAL);
    this.extra.set(hit.id);
    const group = this.groupIds().get(hit.row);
    if (group && this.collapsed().has(group)) this.toggleGroup(group);
    this.cursor.set(hit.id);
    this.start.set(hit.start);
    if (!this.pendingFlight) this.reveal(hit.id);
  }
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
  private readonly filtered = computed(() => {
    const rows = this.manual() ? (this.custom() ?? this.rows()) : this.rows(),
      bars = this.bars();
    const query = this.search().toLowerCase().replace(/\s/g, '');
    const only = this.onlySelected();
    const order = this.order();
    const attention = this.attention() && this.activeLens() !== 'Schedule';
    if (!attention && !only && !query && (order === 'default' || this.manual()))
      return { rows, bars };
    const ids = only ? this.chosen() : null;
    const priority =
      order === 'selected'
        ? new Set(bars.filter((b) => this.chosen().has(b.id)).map((b) => b.row))
        : null;
    return projectTimeline(rows, bars, {
      includeBar: (bar, row) => {
        if (bar.id === this.extra()) return true;
        if (ids) return ids.has(bar.id);
        if (attention) {
          if (bar.kind !== 'leg') return false;
          const tone = status(this.lens(), this.info(bar)).tone;
          if (tone !== 'alert' && tone !== 'late') return false;
        }
        return !query || matchesSegment(bar, row, query);
      },
      hideEmpty: attention || only || !!query,
      compareRows: priority
        ? (a, b) => Number(priority.has(b.id)) - Number(priority.has(a.id))
        : order === 'default' || this.manual()
          ? undefined
          : order === 'reverse'
            ? (a, b) => b.label.localeCompare(a.label)
            : (a, b) => a.detail.localeCompare(b.detail),
    });
  });
  /** Selected only temporarily opens all matches. Restore the folded groups on exit. */
  protected readonly view = computed(() => {
    const { rows, bars } = this.filtered();
    if (!this.grouped()) return { rows, bars, groups: [] };
    return groupTimeline(
      rows,
      bars,
      (row) => row.group,
      this.onlySelected() ? undefined : this.collapsed(),
    );
  });
  protected readonly pickedByGroup = computed(() => {
    const counts = new Map<string, number>();
    if (this.count())
      for (const bar of this.filtered().bars) {
        if (!this.chosen().has(bar.id)) continue;
        const key = this.groupIds().get(bar.row)!;
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    return counts;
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
    this.extra.set(null);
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
  /** Keep the dispatch index stable until panning crosses a day boundary. */
  private readonly boardDay = computed(() => Math.floor(this.boardStart() / DAY));
  private readonly boardDays = computed(() => Math.ceil(this.boardSpan() / DAY));
  /** Pin the days needed by ongoing edits, search and both views. */
  private readonly days = computed(() => {
    const days = new Set<number>();
    for (let d = this.firstDay() - 1; d <= this.lastDay() + 1; d++) days.add(d);
    if (this.assignments()) {
      const from = this.boardDay();
      for (let d = from - 1; d <= from + this.boardDays() + 1; d++) days.add(d);
    }
    const target = this.extra();
    if (target && !this.video()) days.add(sourceDay(target));
    const drag = this.draggingDay();
    if (drag !== null) days.add(drag);
    for (const id of this.selection() ?? []) days.add(sourceDay(id));
    if (!this.video())
      for (const edit of this.changes().values()) {
        days.add(sourceDay(edit.id));
        days.add(Math.floor(edit.start / DAY));
        days.add(Math.floor(edit.end / DAY));
      }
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
  private readonly flightEdits = signal(new Map<string, Segment>());
  private readonly videoEdits = signal(new Map<string, Segment>());
  private readonly changes = computed(() =>
    this.video() ? this.videoEdits() : this.flightEdits(),
  );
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
  private readonly flightHistory = signal<Segment[][]>([]);
  private readonly videoHistory = signal<Segment[][]>([]);
  private get history() {
    return this.video() ? this.videoHistory : this.flightHistory;
  }
  protected readonly canUndo = computed(() => !!this.history().length);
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
        filtered:
          this.grouped() && this.collapsed().size
            ? 'hidden · choose Selected only'
            : 'hidden by filter · show selected first',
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
  protected readonly viewState = computed<ViewState>(() => ({
    search: this.search(),
    order: this.order(),
    rows: (this.custom() ?? []).map((row) => row.id),
    collapsed: [...this.collapsed()],
    start: this.start(),
    period: this.period(),
    zoom: this.zoom(),
    lens: this.activeLens(),
    shape: this.shape(),
    attention: this.attention(),
  }));
  protected restoreView(state: ViewState) {
    this.filter(state.search);
    this.order.set(state.order);
    const rank = new Map(state.rows.map((id, i) => [id, i]));
    const position = (row: Track) => rank.get(row.id) ?? state.rows.length;
    this.custom.set(rank.size ? [...this.rows()].sort((a, b) => position(a) - position(b)) : null);
    this.collapsed.set(new Set(state.collapsed));
    this.period.set(state.period);
    this.zoom.set(state.zoom);
    this.start.set(state.start);
    this.lens.set(state.lens);
    this.shape.set(state.shape);
    this.attention.set(state.attention && state.lens !== 'Schedule');
  }
  protected updateReport(value: boolean) {
    this.revised.set(value);
    this.notice.set('DX 105 · Mock ETA ' + (value ? '10:20' : '11:00') + ' UTC');
    if (this.compact() && !this.overview()) this.reveal('DX 105');
  }
  private readonly url = new ViewUrl();
  protected readonly crewing = signal(this.url.mode === 'crew');
  protected readonly assignments = signal(this.url.mode === 'assignments');
  protected readonly boardStart = signal(
    this.assignments() ? this.url.number('t', MORNING) : MORNING,
  );
  protected readonly boardSpan = signal(DAY);
  protected readonly editingCrew = signal(false);
  protected openAssignments(start?: number) {
    this.changeExample(false);
    this.boardStart.set(start ?? this.start());
    this.assignments.set(true);
    this.notice.set('');
  }
  protected saveCrew(leg: Segment, pair: Pair) {
    if (this.dispatch().check(leg, pair).length) return;
    this.history.update((list) => [...list, [leg]]);
    this.replace([{ ...leg, crew: pair }]);
    this.notice.set(leg.code + ' · ' + pair.Captain + ' / ' + pair['First officer'] + ' assigned');
    this.dialog().nativeElement.close();
  }
  constructor() {
    const url = this.url;
    const video = url.mode === 'video';
    this.light.set(url.query.get('theme') === 'light');
    if (!this.crewing() && !this.assignments()) {
      this.video.set(video);
      const groups = new Set(this.rows().map((row) => row.group));
      this.restoreView({
        search: url.search,
        start: url.number('t', video ? 0 : MORNING),
        zoom: url.number('z', INITIAL, this.max, 0),
        period: video
          ? 'hours'
          : url.choice('period', ['hours', 'day', 'week', 'month'] as const, 'hours'),
        lens: video ? 'Schedule' : url.choice('lens', LENSES, 'Schedule'),
        shape: url.choice('shape', STYLES, 'Bracket'),
        attention: url.query.get('issues') === '1',
        order: url.choice(
          'order',
          ['default', 'manual', 'grouped', 'reverse', 'detail'] as const,
          'default',
        ),
        rows: (url.query.get('rows') ?? '')
          .split(',')
          .filter((id) => this.rows().some((row) => row.id === id)),
        collapsed: (url.query.get('fold') ?? '').split(',').filter((id) => groups.has(id)),
      });
      this.cursor.set(url.query.get('focus'));
      this.pendingRow = url.row;
    }
    url.sync(() => {
      if (this.crewing() || this.assignments()) return null;
      const view = this.current();
      if (!view) return null;
      const state = this.viewState();
      return {
        view: this.video() ? 'video' : undefined,
        t: Math.round(state.start),
        z: state.zoom,
        row: this.view().rows[view.firstRow]?.id,
        q: state.search,
        focus: this.cursor() ?? undefined,
        order: state.order === 'selected' || state.order === 'default' ? undefined : state.order,
        rows: this.manual() ? state.rows.join(',') : undefined,
        fold: this.grouped() ? state.collapsed.join(',') : undefined,
        lens: state.lens === 'Schedule' ? undefined : state.lens,
        shape: this.tracking() ? state.shape : undefined,
        issues: state.attention ? 1 : undefined,
        period: state.period === 'hours' ? undefined : state.period,
        theme: this.light() ? 'light' : undefined,
      };
    });
  }
  /** A newly mounted fleet chart has no measurable viewport until its first window. */
  private pendingFlight: string | null = null;
  private pendingRow: string | null = null;
  protected windowChanged(view: TimelineWindow) {
    this.current.set(view);
    if (this.pendingFlight) {
      const id = this.pendingFlight;
      this.pendingFlight = null;
      afterNextRender(
        () => {
          this.chart().reveal(id);
          this.extra.set(null);
        },
        { injector: this.injector },
      );
    } else if (this.pendingRow) {
      const row = this.pendingRow;
      this.pendingRow = null;
      afterNextRender(() => this.chart()?.revealRow(row, 'start'), { injector: this.injector });
    }
  }
  /** Find actual displayed bookings on this UTC date, independent of selection. */
  protected find(direction: number) {
    const day = Math.floor(this.start() / DAY);
    const results = this.view()
      .bars.filter((b) => this.video() || Math.floor(b.start / DAY) === day)
      .sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));
    if (!results.length) {
      this.notice.set('No matches on this date');
      return;
    }
    const index = results.findIndex((b) => b.id === this.cursor());
    const target =
      index < 0
        ? direction > 0
          ? 0
          : results.length - 1
        : (index + results.length + direction) % results.length;
    const hit = results[target];
    if (this.period() !== 'hours') {
      this.period.set('hours');
      this.zoom.set(INITIAL);
    }
    this.cursor.set(hit.id);
    this.notice.set(target + 1 + ' / ' + results.length + ' · ' + hit.code);
    if (!this.pendingFlight) this.reveal(hit.id);
  }
  protected endFind() {
    if (this.extra() && this.cursor() === this.extra()) this.cursor.set(null);
    this.extra.set(null);
  }
  protected goToCrew() {
    this.finder()?.close();
    this.assignments.set(false);
    this.crewing.set(true);
  }
  protected changeExample(video: boolean) {
    this.finder()?.close();
    this.endFind();
    this.assignments.set(false);
    this.crewing.set(false);
    if (this.video() === video) return;
    this.clearGroup();
    this.filter('');
    this.order.set('default');
    this.resetRows();
    this.chooseLens('Schedule');
    this.video.set(video);
    this.notice.set('');
    this.resetView();
  }
  protected resetView() {
    const first = this.view().rows[0];
    if (first)
      afterNextRender(() => !this.assignments() && this.chart()?.revealRow(first.id, 'start'), {
        injector: this.injector,
      });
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
  protected showFlight(bar: Segment) {
    this.dialog().nativeElement.close();
    this.assignments.set(false);
    this.chooseLens('Crew');
    this.filter('');
    this.attention.set(false);
    this.pendingFlight = bar.id;
    this.jump({ ...bar, cursor: bar.id });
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
    this.editingCrew.set(false);
    this.selected.set(bar);
    this.dialog().nativeElement.showModal();
  }
  /** Install one immutable snapshot for a drop, keyboard edit or undo. */
  private replace(bars: Segment[]) {
    (this.video() ? this.videoEdits : this.flightEdits).update((items) => {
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
