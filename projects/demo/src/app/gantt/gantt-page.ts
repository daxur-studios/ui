import { Rotations, type Gap } from './rotations';
import { FerryPreview } from './ferry-preview';
import { handoffs } from './handoffs';
import { FleetCalendar } from './fleet-calendar';
import { validRange, rangeLabel } from './planning-range';
import type { TimelineInterval } from '@daxur-studios/ui';
import { AssignmentBoard } from './assignment-board';
import { FlightGrid, GRID_COLUMNS, type GridOrder } from './flight-grid';
import { MoveReview } from './move-review';
import { findSchedules, type ScheduleOption } from './schedule-options';
import {
  assess,
  addFerry,
  draftFor,
  projectDraft,
  refreshDraft,
  interval,
  occupiesAircraft,
  type Draft,
} from './proposal';
import { FlightStore, competingHold, type ReviewState, type Simulation } from './flight-store';
import { CrewEditor } from './crew-editor';
import { Dispatch, assigned, type Pair } from './dispatch';
import { TimelineFind } from './timeline-find';
import { matchesSegment, seekSegment } from './find-segment';
import type { TimelineLookup, TimelineHit } from '@daxur-studios/ui';
import { TimelineFilters } from './timeline-filters';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  DestroyRef,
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
  timelineCapacity,
  TimelineAvailability,
  TimelineConnections,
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
/** Make the two simulated network stages observable without delaying local preview checks. */
const RESPONSE_MS = 350;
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
    FlightGrid,
    FleetCalendar,
    MoveReview,
    CrewEditor,
    TimelineFilters,
    TimelineFind,
    LegShell,
    FlightBar,
    Estimate,
    LensPanel,
    FlightDetails,
    FerryPreview,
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
  private readonly detector = inject(ChangeDetectorRef);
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
    const rotations = this.scheduleRotations();
    if (rotations) return (bar: Segment) => rotations.gaps.get(bar.id)?.slot;
    if (!this.tracking()) return undefined;
    const revised = this.revised(),
      shape = this.shape();
    return (bar: Segment) => comparison(bar, operations(bar, revised), shape);
  });
  protected readonly locations = signal(false);
  protected readonly dispatch = computed(
    () => new Dispatch(this.bars(), undefined, this.locations()),
  );
  protected readonly assigned = assigned;
  protected readonly info = (bar: Segment) =>
    operations(bar, this.revised(), this.dispatch().issues.get(bar.id));
  protected readonly describeBar = (bar: Segment) => {
    if (this.overview() || this.video()) return '';
    const context =
      bar.code +
      ' · ' +
      bar.row +
      ' · ' +
      dateLabel(bar.start) +
      ' UTC' +
      (bar.movable ? '' : ' · Locked');
    if (bar.kind !== 'leg') return context;
    const type = bar.positioning ? 'Positioning' : 'Customer';
    if (!this.operational()) {
      const flags = this.handoffReview()?.issues.get(bar.id) ?? [];
      const gap = this.scheduleRotations()?.gaps.get(bar.id);
      const note = gap
        ? [
            'Aircraft gap · ' +
              gap.route +
              ' · ' +
              (gap.slot ? 'Ferry suggested, unbooked' : 'No ferry suggested'),
          ]
        : [];
      return [context, type, ...note, ...flags.map((item) => item.flag + ' · ' + item.reason)].join(
        ' · ',
      );
    }
    const info = this.info(bar);
    const state = status(this.lens(), info);
    const estimate = this.tracking() && info.estimate;
    return (
      context +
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
    // A second keydown can arrive before the next animation frame. Publish the new row index now.
    this.detector.detectChanges();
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
  protected readonly extra = signal<string | null>(null);
  protected readonly lookup: TimelineLookup = async (q) =>
    seekSegment(q, this.video(), this.changes(), this.assignments());
  /** Include the single result even when hidden by the current filter. */
  protected jump(hit: TimelineHit, focus = false) {
    this.period.set('hours');
    this.zoom.set(INITIAL);
    const range = this.planning();
    if (this.grid() && range && (hit.start >= range.end || hit.end <= range.start))
      this.grid.set(false);
    this.extra.set(hit.id);
    const group = this.groupIds().get(hit.row);
    if (group && this.collapsed().has(group)) this.toggleGroup(group);
    this.cursor.set(hit.id);
    this.start.set(hit.start);
    if (focus)
      this.notice.set(
        this.grid() ? 'Enter for details' : '↑ ↓ Browse · Ctrl + Space Select · Enter Details',
      );
    if (!this.pendingFlight) this.reveal(hit.id, focus);
  }
  protected readonly cursorIndex = computed(
    () => this.selection()?.indexOf(this.cursor() ?? '') ?? -1,
  );
  protected readonly planning = signal<TimelineInterval | null>(null);
  protected readonly pinnedGrid = computed(
    () => this.grid() && !!this.planning() && !this.onlySelected(),
  );
  protected readonly criteria = computed(() => {
    const parts = this.onlySelected()
      ? ['Selected only · ' + this.count()]
      : [
          this.search().trim(),
          this.attention() ? this.lens() + ' issues' : '',
          this.extra() ? 'Including ' + this.extra() : '',
        ];
    if (this.grouped() && !this.onlySelected() && this.collapsed().size)
      parts.push('Expanded groups only');
    return parts.filter(Boolean).join(' · ') || 'All aircraft';
  });
  protected pinRange(range: TimelineInterval | null) {
    this.planning.set(range);
    this.notice.set('');
    if (!range) return;
    const span = range.end - range.start;
    this.period.set(span > WEEK ? 'month' : span > DAY ? 'week' : span === DAY ? 'day' : 'hours');
    this.zoom.set(INITIAL);
    this.start.set(range.start);
    this.notice.set('Range selected · Review moves on');
  }
  protected inspectCapacity({
    row,
    start,
    range,
  }: {
    row: string;
    start: number;
    range: TimelineInterval;
  }) {
    this.grid.set(false);
    this.pinRange(range);
    this.period.set('hours');
    this.start.set(start);
    this.notice.set(row + ' · ' + clock(start) + ' UTC · Review moves on');
    afterNextRender(() => this.chart().revealRow(row, 'start'), { injector: this.injector });
  }
  protected readonly period = signal<Period>('hours');
  protected readonly overview = computed(
    () => !this.grid() && (this.period() === 'week' || this.period() === 'month'),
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
  protected readonly chosen = computed(() => new Set(this.selection()));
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
    if (!this.count()) return 0;
    const bars = this.grid() ? this.gridBars() : this.view().bars;
    if (bars === this.bars()) return 0;
    const chosen = this.chosen();
    let hidden = chosen.size;
    for (const b of bars) if (chosen.has(b.id)) hidden--;
    return hidden;
  });
  /** Include matches in the entire time window, even below the fold. */
  private readonly windowBars = computed(() => {
    const window = this.planning() ?? this.current();
    if (!window) return [];
    return this.view().bars.filter(
      (b) =>
        b.start < window.end &&
        (b.start === b.end ? b.start >= window.start : b.end > window.start),
    );
  });
  protected readonly matches = computed(() =>
    this.windowBars().filter((b) => !this.chosen().has(b.id)),
  );
  protected readonly gridBars = computed(() =>
    this.onlySelected() ? this.view().bars : this.windowBars(),
  );
  protected readonly gridRange = computed(() => {
    if (this.onlySelected()) return 'Selected across dates';
    const pinned = this.planning();
    if (pinned) return rangeLabel(pinned);
    const w = this.current();
    if (!w) return '';
    const label = (t: number) => dateLabel(Math.round(t));
    return (
      label(w.start) +
      ' · ' +
      clock(w.start) +
      ' – ' +
      (label(w.start) === label(w.end) ? '' : label(w.end) + ' · ') +
      clock(w.end)
    );
  });
  private readonly table = viewChild(FlightGrid);
  protected switchGrid(grid: boolean) {
    if (this.grid() === grid) return;
    this.grid.set(grid);
    this.notice.set('');
    const id = this.cursor() ?? this.selection()?.at(-1);
    if (grid && id) afterNextRender(() => this.table()?.reveal(id), { injector: this.injector });
  }
  protected locate(bar: Segment) {
    this.dialog().nativeElement.close();
    this.grid.set(false);
    this.period.set('hours');
    this.cursor.set(bar.id);
    this.notice.set(bar.code + ' · ' + dateLabel(bar.start) + ' · ' + clock(bar.start) + ' UTC');
    afterNextRender(
      () => {
        this.chart().reveal(bar.id);
        this.chart().focusBar(bar.id);
      },
      { injector: this.injector },
    );
  }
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
  private reveal(id: string, focus = false) {
    afterNextRender(
      () => {
        this.chart()?.reveal(id);
        if (this.grid())
          afterNextRender(() => this.table()?.reveal(id, focus), { injector: this.injector });
        else if (focus) this.chart()?.focusBar(id);
      },
      { injector: this.injector },
    );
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
    // A wrapped toolbar can put the last virtual row below the phone's page fold.
    this.reveal(id, this.compact() && !this.grid());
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
    const id = (this.draft()?.request ?? this.preview())?.before.id;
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
      const target = this.cover();
      if (target) {
        days.add(sourceDay(target.id));
        const day = Math.floor(target.start / DAY);
        for (let d = day - 1; d <= day + 1; d++) days.add(d);
      }
      const from = this.boardDay();
      for (let d = from - 1; d <= from + this.boardDays() + 1; d++) days.add(d);
    }
    const range = this.planning();
    if (range && !this.video())
      for (let day = Math.floor(range.start / DAY); day <= Math.floor((range.end - 1) / DAY); day++)
        days.add(day);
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
    if (this.continuity() && !this.video())
      for (const d of [...days]) {
        days.add(d - 1);
        days.add(d + 1);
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
  private readonly store = new FlightStore();
  protected readonly snapshot = signal(this.store.snapshot);
  private readonly videoEdits = signal(new Map<string, Segment>());
  private readonly changes = computed(() =>
    this.video() ? this.videoEdits() : this.snapshot().edits,
  );
  protected readonly bars = computed(() => {
    const source = this.video() ? clips : this.pages().flatMap((page) => page.bars);
    const edits = this.changes();
    const bars = source.map((b) => edits.get(b.id) ?? b);
    for (const edit of edits.values()) if (edit.inserted) bars.push(edit);
    return bars;
  });
  private readonly labels = computed(() => new Map(this.bars().map((b) => [b.id, b.label])));
  protected readonly links = computed(() =>
    this.video() ? (this.ripple() ? cuts : []) : this.pages().flatMap((page) => page.links),
  );
  protected readonly continuity = signal(false);
  protected readonly rotations = computed(() =>
    this.continuity() && !this.video() && !this.assignments()
      ? new Rotations(this.bars(), this.reservations(), timelineCapacity, this.days())
      : undefined,
  );
  protected readonly scheduleRotations = computed(() =>
    !this.operational() && !this.overview() && !this.grid() ? this.rotations() : undefined,
  );
  protected readonly chartLinks = computed(() => {
    const links = this.handoffReview()?.marked ?? this.links();
    return this.scheduleRotations()?.mark(links) ?? links;
  });
  protected readonly handling = signal(false);
  protected handlingFor(id: string) {
    return this.handoffReview()?.issues.get(id);
  }
  protected readonly handoffReview = computed(() =>
    this.handling() && !this.video() && !this.operational() && !this.grid() && !this.overview()
      ? handoffs(this.bars(), this.links())
      : null,
  );
  protected readonly checkSlots = signal(false);
  protected readonly reviewEnabled = signal(false);
  protected readonly reviewing = computed(
    () =>
      !this.video() &&
      (this.grid() ||
        !!this.planning() ||
        this.locations() ||
        this.continuity() ||
        this.reviewEnabled() ||
        !!this.draft()),
  );
  protected readonly draft = signal<Draft | null>(null);
  /** The two immutable branches share one revision and only the active one can be submitted. */
  private readonly otherDraft = signal<Draft | null>(null);
  protected readonly alternate = computed(() => {
    const other = this.otherDraft();
    return other ? this.checkDraft(other) : null;
  });
  protected readonly branch = signal<'A' | 'B'>('A');
  /** Results belong to an exact proposal, including unsaved choices and the baseline revision. */
  private readonly optionSearch = signal<{
    source: Draft;
    options: ScheduleOption[] | null;
  } | null>(null);
  protected readonly shortlist = computed(() => {
    const search = this.optionSearch();
    if (!search || !['editing', 'rejected'].includes(this.reviewState())) return;
    if (!this.otherDraft() && search.source === this.draft()) return search.options;
    return;
  });
  protected readonly canReturn = computed(() => {
    const search = this.optionSearch();
    return (
      !!search &&
      this.branch() === 'B' &&
      search.source === this.otherDraft() &&
      !!search.options?.some((o) => o.draft === this.draft())
    );
  });
  protected async suggest() {
    const source = this.draft();
    const base = this.assessment();
    if (
      !source ||
      !base ||
      this.otherDraft() ||
      !['editing', 'rejected'].includes(this.reviewState())
    )
      return;
    const request = { source, options: null };
    this.optionSearch.set(request);
    const current = () =>
      !this.destroy.destroyed && this.optionSearch() === request && this.shortlist() === null;
    const options = await findSchedules(source, base, (draft) => this.checkDraft(draft), current);
    if (current()) this.optionSearch.set({ source, options });
  }
  protected closeSearch() {
    this.optionSearch.set(null);
  }
  protected previewOption(option: ScheduleOption) {
    if (!this.shortlist()?.includes(option) || option.draft.version !== this.snapshot().version)
      return;
    this.switchPlan();
    this.draft.set(option.draft);
  }
  protected returnToOptions() {
    if (!this.canReturn() || !['editing', 'rejected'].includes(this.reviewState())) return;
    this.switchPlan();
    this.otherDraft.set(null);
  }
  protected switchPlan() {
    const active = this.draft();
    if (!active || !['editing', 'rejected'].includes(this.reviewState())) return;
    this.draft.set(this.otherDraft() ?? active);
    this.otherDraft.set(active);
    this.branch.update((name) => (name === 'A' ? 'B' : 'A'));
    this.reviewState.set('editing');
  }
  protected readonly reviewState = signal<ReviewState>('editing');
  protected readonly updateOnDrag = signal(false);
  protected readonly updateMessage = signal('');
  protected readonly availableHold = computed(() => {
    const plan = this.draft() && this.assessment();
    return plan && competingHold(plan, this.snapshot().version);
  });
  private readonly destroy = inject(DestroyRef);
  private operation = 0;
  protected readonly slotsActive = computed(() => this.reviewing() || this.checkSlots());
  protected readonly collision = computed(() =>
    !this.video() && this.slotsActive() ? occupiesAircraft : ('allow' as const),
  );
  protected readonly reservations = computed(() => [
    ...this.pages().flatMap((page) => page.closures),
    ...this.snapshot().holds,
  ]);
  protected readonly closures = computed(() =>
    this.video() || !this.slotsActive() ? [] : this.reservations(),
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
      : this.planning()
        ? [
            { start: this.planning()!.start, label: 'Range start' },
            { start: this.planning()!.end, label: 'Range end' },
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
  private readonly videoHistory = signal<Segment[][]>([]);
  protected readonly canUndo = computed(() =>
    this.video() ? !!this.videoHistory().length : this.snapshot().canUndo,
  );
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
    range: this.planning() ?? undefined,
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
    this.planning.set(state.range ?? null);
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
  protected readonly grid = signal(this.url.mode === 'grid');
  protected readonly gridOrder = signal<GridOrder>({
    column: this.url.choice('sort', GRID_COLUMNS, 'start'),
    descending: this.url.query.get('desc') === '1',
  });
  protected readonly crewing = signal(this.url.mode === 'crew');
  protected readonly assignments = signal(this.url.mode === 'assignments');
  protected readonly boardStart = signal(
    this.assignments() ? this.url.number('t', MORNING) : MORNING,
  );
  protected readonly cover = signal<Segment | null>(null);
  private readonly assignmentBoard = viewChild(AssignmentBoard);
  protected findCover(leg: Segment) {
    this.dialog().nativeElement.close();
    this.assignmentBoard()?.review(leg);
  }
  protected readonly boardSpan = signal(DAY);
  protected readonly editingCrew = signal(false);
  protected openAssignments(start?: number) {
    this.changeExample(false);
    this.grid.set(false);
    this.boardStart.set(start ?? this.start());
    this.assignments.set(true);
    this.notice.set('');
  }
  protected saveCrew(leg: Segment, pair: Pair) {
    if (!this.bars().includes(leg) || this.dispatch().check(leg, pair).length) {
      this.notice.set('Assignment not saved · Review the latest flight and crew');
      return;
    }
    this.snapshot.set(this.store.save([{ ...leg, crew: pair }]));
    this.notice.set(leg.code + ' · ' + pair.Captain + ' / ' + pair['First officer'] + ' assigned');
    if (this.dialog().nativeElement.open) this.dialog().nativeElement.close();
  }
  constructor() {
    const url = this.url;
    const video = url.mode === 'video';
    this.locations.set(url.query.get('locations') === '1');
    this.continuity.set(url.query.get('continuity') === '1');
    this.handling.set(url.query.get('handling') === '1');
    this.reviewEnabled.set(url.query.get('review') === '1');
    this.light.set(url.query.get('theme') === 'light');
    if (!this.crewing() && !this.assignments()) {
      this.video.set(video);
      const groups = new Set(this.rows().map((row) => row.group));
      const range = { start: url.number('from', NaN), end: url.number('until', NaN) };
      this.restoreView({
        range: !video && validRange(range) ? range : undefined,
        search: url.search,
        start: url.number('t', video ? 0 : validRange(range) ? range.start : MORNING),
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
        view: this.video() ? 'video' : this.grid() ? 'grid' : undefined,
        from: state.range?.start,
        until: state.range?.end,
        sort: this.grid() ? this.gridOrder().column : undefined,
        desc: this.grid() && this.gridOrder().descending ? 1 : undefined,
        locations: this.locations() && !this.video() ? 1 : undefined,
        continuity: this.continuity() && !this.video() ? 1 : undefined,
        handling: this.handling() && !this.video() ? 1 : undefined,
        review: this.reviewEnabled() && !this.video() ? 1 : undefined,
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
      .bars.filter((b) =>
        this.pinnedGrid()
          ? b.start < this.planning()!.end && b.end > this.planning()!.start
          : this.video() || Math.floor(b.start / DAY) === day,
      )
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
    this.grid.set(false);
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
    this.grid.set(false);
    this.clearGroup();
    this.filter('');
    this.order.set('default');
    this.resetRows();
    this.chooseLens('Schedule');
    this.planning.set(null);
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
  private replaceVideo(bars: Segment[]) {
    this.videoEdits.update((items) => {
      const next = new Map(items);
      for (const bar of bars) next.set(bar.id, bar);
      return next;
    });
  }
  protected toggleReview() {
    this.updateOnDrag.set(false);
    this.reviewEnabled.update((on) => !on);
    this.notice.set(
      this.reviewing()
        ? 'Review before applying · Slot and crew checks on'
        : 'Quick edits · Apply on release',
    );
  }
  /** A slot conflict can be repaired in the sheet. A partial or locked selection cannot. */
  private reviewable(proposal: TimelineProposal<Segment>) {
    const reason = proposal.conflict?.reason;
    return !reason || reason === 'collision' || reason === 'unavailable';
  }
  protected readonly assessment = computed(() => {
    if (!this.reviewing()) return null;
    const draft = this.draft();
    const request = draft?.request ?? this.preview();
    if (!request || !this.reviewable(request)) return null;
    return this.checkDraft(draft ?? draftFor(request));
  });
  private readonly slotIndex = computed(
    () => new TimelineAvailability(this.bars(), this.closures(), occupiesAircraft),
  );
  /** A long group drag may target dates outside both the viewport and the source pages. */
  private checkDraft(draft: Draft) {
    const proposal = projectDraft(draft);
    const extra = new Map<number, ReturnType<typeof flightPage>>();
    for (const { before, after } of [proposal, ...proposal.related]) {
      const times = this.continuity()
        ? [before.start, before.end, after.start, after.end]
        : [after.start, after.end];
      const margin = this.continuity() ? 1 : 0;
      for (const time of times) {
        const target = Math.floor(time / DAY);
        for (let day = target - margin; day <= target + margin; day++)
          if (!this.cache().has(day) && !extra.has(day)) extra.set(day, flightPage(day));
      }
    }
    const pages = [...extra.values()];
    const bars = pages.length
      ? this.bars().concat(pages.flatMap((page) => page.bars))
      : this.bars();
    const closures = [...this.closures(), ...pages.flatMap((page) => page.closures)];
    const slots = pages.length
      ? new TimelineAvailability(bars, closures, occupiesAircraft)
      : this.slotIndex();
    return assess(
      proposal,
      bars,
      this.links(),
      this.dispatch(),
      draft.anchorOnly ? [] : [...slots.conflicts(proposal)],
      closures,
      pages.length && this.continuity()
        ? new Rotations(
            bars,
            closures,
            timelineCapacity,
            new Set([...this.days(), ...extra.keys()]),
          )
        : this.rotations(),
      draft,
    );
  }
  /** Repair an existing connection even when the receiving flight itself is locked. */
  protected planFerry(gap: Gap) {
    if (!gap.slot) return;
    this.dialog().nativeElement.close();
    const anchor = gap.next;
    const base = draftFor(
      { before: anchor, after: anchor, action: 'move', related: [] },
      [],
      this.snapshot().version,
    );
    this.draft.set(addFerry({ ...base, anchorOnly: true }, gap));
    this.notice.set('Ferry draft · Current schedule unchanged');
  }
  protected startReview(id: string) {
    this.dialog().nativeElement.close();
    if (this.grid() && this.chosen().has(id) && this.hidden()) {
      this.notice.set('Blocked · Choose Selected only to review the whole group');
      return;
    }
    const proposal = this.chart().proposeMove(id);
    if (!proposal) this.notice.set('Blocked · Choose a visible, movable item');
    else if (!this.reviewable(proposal)) this.notice.set(this.describe(proposal));
    else this.beginReview(proposal);
  }
  protected receive(proposal: TimelineProposal<Segment>) {
    if (this.draft()) return;
    if (!this.reviewing() || !this.reviewable(proposal)) {
      if (proposal.conflict) this.notice.set(this.describe(proposal));
      else this.apply(proposal);
      return;
    }
    this.beginReview(proposal);
  }
  private beginReview(proposal: TimelineProposal<Segment>) {
    const ids = new Set([proposal.before.id, ...proposal.related.map((e) => e.before.id)]);
    const linked = new TimelineConnections(this.links()).downstream([...ids]).visited;
    const followers =
      proposal.action === 'start'
        ? []
        : this.bars().filter((b) => linked.has(b.id) && !ids.has(b.id));
    this.draft.set(draftFor(proposal, followers, this.snapshot().version));
    this.reviewState.set('editing');
    this.publishRefresh();
    this.notice.set('Draft · Current schedule unchanged');
  }

  /** Keep pointer geometry stable until release, even if the server has already advanced. */
  protected previewMove(proposal: TimelineProposal<Segment> | null) {
    this.preview.set(proposal);
    if (!proposal) {
      this.publishRefresh();
    } else if (this.reviewing() && this.updateOnDrag() && this.reviewable(proposal)) {
      this.updateOnDrag.set(false);
      this.changeBooking(proposal.before);
    }
  }
  protected readonly refreshPending = computed(
    () => !!this.preview() && this.updateMessage() !== '',
  );

  private changeBooking(bar: Segment) {
    const updated = { ...bar, start: bar.start + STEP, end: bar.end + STEP };
    this.store.refresh(updated);
    this.updateMessage.set(bar.code + ' moved to ' + interval(updated) + ' on ' + updated.row);
  }

  protected simulateUpdate(kind: 'booking' | 'hold') {
    const draft = this.draft();
    if (!draft || this.reviewState() === 'unknown' || this.reviewState() === 'stale') return;
    if (kind === 'booking') this.changeBooking(draft.request.before);
    else {
      const hold = this.availableHold();
      if (!hold) return;
      this.store.refresh(hold);
      this.updateMessage.set(hold.row + ' reserved · ' + interval(hold));
    }
    this.publishRefresh();
  }
  private publishRefresh() {
    if (this.store.snapshot.version === this.snapshot().version || this.reviewState() === 'unknown')
      return;
    this.snapshot.set(this.store.snapshot);
    if (this.draft()) this.reviewState.set('stale');
    else {
      this.notice.set('Schedule updated · ' + this.updateMessage());
      this.updateMessage.set('');
    }
  }
  protected reviewLatest() {
    const draft = this.draft();
    if (!draft || this.reviewState() !== 'stale') return;
    const refreshed = refreshDraft(draft, this.bars(), this.snapshot().version);
    if (!refreshed) return;
    const other = this.otherDraft();
    if (other) {
      const refreshedOther = refreshDraft(other, this.bars(), this.snapshot().version);
      if (!refreshedOther) return;
      this.otherDraft.set(refreshedOther);
    }
    this.draft.set(refreshed);
    this.reviewState.set('editing');
    this.updateMessage.set('');
  }

  /** A delayed response belongs only to the submitted draft, never to a replacement review. */
  protected async submit(simulation: Simulation) {
    const draft = this.draft();
    if (!draft || !['editing', 'rejected'].includes(this.reviewState())) return;
    const id = ++this.operation;
    const pending = () =>
      !this.destroy.destroyed && id === this.operation && this.draft() === draft;
    this.reviewState.set('checking');
    await new Promise((resolve) => setTimeout(resolve, RESPONSE_MS));
    if (!pending()) return;
    if (simulation === 'checking') this.simulateUpdate('booking');
    if (draft.version !== this.snapshot().version) return;
    const check = this.checkDraft(draft);
    if (check.count || !check.changed) {
      this.reviewState.set('editing');
      return;
    }
    this.reviewState.set('saving');
    await new Promise((resolve) => setTimeout(resolve, RESPONSE_MS));
    if (!pending()) return;
    if (simulation === 'saving') this.simulateUpdate('booking');
    const result = this.store.commit(id, draft.version, simulation !== 'reject', () =>
      this.checkDraft(draft),
    );
    if (result === 'stale') this.reviewState.set('stale');
    else if (result === 'rejected') this.reviewState.set('rejected');
    else if (simulation === 'lost') this.reviewState.set('unknown');
    else this.checkReceipt();
  }
  protected checkReceipt() {
    if (this.store.receipt(this.operation) !== 'confirmed') return;
    this.snapshot.set(this.store.snapshot);
    this.finishReview(true);
  }
  protected finishReview(accept: boolean) {
    const draft = this.draft();
    if (!draft || (!accept && ['saving', 'unknown'].includes(this.reviewState()))) return;
    if (accept) {
      const proposal = projectDraft(draft);
      this.notice.set(
        'Confirmed locally · ' +
          [
            ...(draft.anchorOnly ? [] : [proposal, ...proposal.related].map((e) => e.after.code)),
            ...draft.ferries.map((f) => f.leg.code),
          ].join(', ') +
          ' · ' +
          proposal.after.row +
          ' · ' +
          interval(draft.anchorOnly ? draft.ferries[0].leg : proposal.after) +
          ' UTC · Undo available',
      );
    } else this.notice.set('Draft cancelled · No changes applied by you');
    this.draft.set(null);
    this.closeSearch();
    this.otherDraft.set(null);
    this.branch.set('A');
    this.updateMessage.set('');
    this.reviewState.set('editing');
    const id = draft.request.before.id;
    const current = this.bars().find((b) => b.id === id);
    const group = current && this.groupIds().get(current.row);
    if (group && this.grouped() && this.collapsed().has(group)) {
      const expanded = new Set(this.collapsed());
      expanded.delete(group);
      this.collapsed.set(expanded);
    }
    if (!this.view().bars.some((b) => b.id === id)) this.extra.set(id);
    if (this.pinnedGrid() && !this.gridBars().some((b) => b.id === id)) {
      this.grid.set(false);
      this.period.set('hours');
      this.notice.update((message) => message + ' · Outside grid range · Showing timeline');
    }
    if (this.grid()) {
      this.cursor.set(id);
      afterNextRender(
        () => {
          if (this.table()?.reveal(id, true)) return;
          this.chart().reveal(id);
          afterNextRender(() => this.table()?.reveal(id, true), { injector: this.injector });
        },
        { injector: this.injector },
      );
    } else afterNextRender(() => this.chart().focusBar(id), { injector: this.injector });
  }
  private apply(proposal: TimelineProposal<Segment>) {
    const edits = [proposal, ...proposal.related];
    const bars = edits.map((edit) => edit.after);
    if (this.video()) {
      this.videoHistory.update((list) => [...list, edits.map((edit) => edit.before)]);
      this.replaceVideo(bars);
    } else this.snapshot.set(this.store.save(bars));
    this.notice.set(this.describe(proposal));
  }
  protected undo() {
    if (this.video()) {
      const last = this.videoHistory().at(-1);
      if (!last) return;
      this.replaceVideo(last);
      this.videoHistory.update((list) => list.slice(0, -1));
    } else {
      const result = this.store.undo(this.snapshot().version);
      if (!result) return;
      const removed = new Set(
        [...this.changes().values()]
          .filter((b) => b.inserted && !result.edits.has(b.id))
          .map((b) => b.id),
      );
      if (removed.size) {
        const ids = this.selection();
        if (ids?.some((id) => removed.has(id)))
          this.setSelection(ids.filter((id) => !removed.has(id)));
        if (removed.has(this.cursor() ?? '')) this.cursor.set(null);
        if (removed.has(this.extra() ?? '')) this.extra.set(null);
      }
      this.snapshot.set(result);
    }
    this.notice.set('Last edit undone');
  }
}
