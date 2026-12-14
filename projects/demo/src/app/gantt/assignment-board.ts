import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  UiGantt,
  utcTimelineAxis,
  type TimelineWindow,
  type TimelineLookup,
  type TimelineHit,
} from '@daxur-studios/ui';
import {
  team,
  assigned,
  dutyWindow,
  seats,
  type Seat,
  type Pair,
  type Dispatch,
  type Booking,
  type Member,
} from './dispatch';
import {
  crewCells,
  fittingFlights,
  period,
  type CrewBar,
  type CrewCell,
} from './crew-availability';
import { explain, transfer } from './positioning';
import type { Segment } from './data';
import { TimelineFind } from './timeline-find';
import { ViewUrl } from './view-url';
import { clock, DAY, HOUR, calendarDate, onDate, dateLabel, EPOCH, MINUTE_MS } from './time';

/** Keep enough detail to read short flights on small screens. */
const SCALES = [0.75, 1.6, 3.2];
/** Default scale shows the morning rotation on desktop. */
const INITIAL = 1;

/** Keep one day wide enough for a leg count and free time. */
const DAY_WIDTH = 142;
/** Start the detailed view near the morning rotation. */
const MORNING = 6 * HOUR;
/** Show the earlier arrival and a typical transfer on the desktop board. */
const CONNECTION_CONTEXT = 2 * HOUR;
/** Direct fits first, then travel, missed connections and unrelated failures. */
const PRIORITY = { direct: 0, travel: 1, connection: 2, other: 3 } as const;
/** Leave context before a flight when bringing it into view. */
const LEAD = 20;
/** Fit the chosen leg on small screens with breathing space. */
const PREVIEW_PADDING = 2 * LEAD;
/** Plot width after the phone sidebar. */
const PHONE_WIDTH = 200;

/** Show the same occurrences on both seat rows, independently of the fleet filter. */
@Component({
  selector: 'demo-assignment-board',
  host: { '(keydown.escape)': 'reviewLeg() && finish(false)' },
  imports: [UiGantt, TimelineFind],
  templateUrl: './assignment-board.html',
  styleUrls: ['./roster-page.scss', './assignment-board.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AssignmentBoard {
  readonly dispatch = input.required<Dispatch>();
  readonly lookup = input.required<TimelineLookup>();
  readonly start = model.required<number>();
  readonly light = input(false);
  readonly compact = input(false);
  readonly canUndo = input(false);
  readonly message = input('');
  readonly undo = output<void>();
  readonly save = output<{ leg: Segment; pair: Pair }>();
  readonly locations = model(false);
  protected readonly trip = signal<CrewCell | null>(null);
  private readonly travelDialog = viewChild.required<ElementRef<HTMLDialogElement>>('travelDialog');
  protected readonly explain = explain;
  protected readonly selectedRoute = computed(() => {
    const leg = this.reviewLeg(),
      id = this.draft()?.[this.role()];
    return leg && id ? this.dispatch().journey(leg, id) : undefined;
  });
  protected readonly notes = computed(() => {
    const leg = this.reviewLeg(),
      pair = this.draft();
    return leg && pair ? this.dispatch().travelNotes(leg, pair) : [];
  });
  readonly reviewLeg = model<Segment | null>(null);
  readonly roster = output<void>();
  readonly inspect = output<Segment>();
  readonly windowChange = output<TimelineWindow>();
  private readonly url = new ViewUrl();
  private readonly linked = this.url.mode === 'assignments';
  private readonly injector = inject(Injector);
  private readonly chart = viewChild.required<UiGantt<CrewBar>>(UiGantt);
  private readonly picker = viewChild.required<ElementRef<HTMLDialogElement>>('picker');
  private readonly reviewPanel = viewChild<ElementRef<HTMLElement>>('reviewPanel');
  private origin: { start: number; zoom: number; id?: string } | null = null;
  protected readonly gap = signal<CrewCell | null>(null);
  protected readonly choices = computed(() => {
    const gap = this.gap();
    return gap ? fittingFlights(this.dispatch(), gap) : [];
  });
  protected readonly week = signal(this.linked && this.url.query.get('period') === 'week');
  protected readonly standby = signal(this.linked && this.url.query.get('standby') === '1');
  protected readonly axis = utcTimelineAxis('week', { epochMs: EPOCH, unitMs: MINUTE_MS });
  protected readonly seats = seats;
  protected readonly role = signal<Seat>('First officer');
  protected readonly draft = signal<Pair | null>(null);
  protected readonly assigned = assigned;
  protected readonly date = dateLabel;
  protected readonly period = period;
  protected readonly problems = computed(() => {
    const leg = this.reviewLeg(),
      pair = this.draft();
    return leg && pair ? this.dispatch().check(leg, pair) : [];
  });
  protected readonly changed = computed(() => {
    const leg = this.reviewLeg(),
      pair = this.draft();
    return leg && pair && seats.some((seat) => pair[seat] !== assigned(leg)[seat]);
  });
  protected readonly guides = computed(() => {
    const leg = this.reviewLeg();
    return leg ? [{ start: leg.start, end: leg.end, label: '' }] : [];
  });
  protected readonly hint = signal('');
  protected readonly available = computed(
    () => [...this.candidates().values()].filter((option) => !option.reason).length,
  );
  protected readonly candidates = computed(() => {
    const leg = this.reviewLeg(),
      pair = this.draft(),
      role = this.role();
    const options = new Map<string, { reason?: string; summary?: string; rank: number }>();
    if (leg && pair)
      for (const person of team) {
        if (person.role === role) {
          const problem = this.dispatch().problem(leg, { ...pair, [role]: person.id }, role);
          const route = problem ? undefined : this.dispatch().journey(leg, person.id);
          const rank = problem
            ? problem.kind === 'location'
              ? PRIORITY.connection
              : PRIORITY.other
            : route?.minutes
              ? PRIORITY.travel
              : PRIORITY.direct;
          options.set(person.id, {
            reason: problem?.text,
            summary: problem?.summary ?? problem?.text ?? route?.summary,
            rank,
          });
        }
      }
    return options;
  });
  private readonly current = signal<TimelineWindow | null>(null);
  protected readonly filter = signal(this.linked ? this.url.search : '');
  protected readonly flags = signal(this.linked && this.url.query.get('issues') === '1');
  protected readonly match = signal<TimelineHit | null>(null);
  protected readonly max = SCALES.length - 1;
  protected readonly zoom = signal(
    this.linked ? this.url.number('z', INITIAL, this.max, 0) : INITIAL,
  );
  protected readonly scale = computed(() => (this.week() ? DAY_WIDTH / DAY : SCALES[this.zoom()]));
  protected readonly tick = computed(() => (this.zoom() === 0 ? HOUR * 2 : HOUR));
  protected readonly calendarDate = calendarDate;
  protected readonly onDate = onDate;
  protected readonly day = DAY;
  protected shift(person: Member) {
    const shift = dutyWindow(person, this.midnight());
    return this.week()
      ? person.standby
        ? 'Reserve'
        : 'Line'
      : !shift
        ? 'Off duty'
        : shift.end - shift.start === DAY
          ? 'All day'
          : period(shift.start, shift.end);
  }
  protected readonly time = clock;
  private readonly midnight = computed(() => Math.floor(this.start() / DAY) * DAY);
  private readonly span = computed(() => {
    const view = this.current();
    return view ? Math.ceil((view.end - view.start) / DAY) * DAY : DAY;
  });
  protected readonly rows = computed(() => {
    if (this.reviewLeg()) {
      const options = this.candidates();
      return team
        .filter((person) => options.has(person.id))
        .sort((a, b) => options.get(a.id)!.rank - options.get(b.id)!.rank);
    }
    const flagged = this.flags()
      ? new Set(
          this.dispatch()
            .bookings.filter((b) => this.warning(b))
            .map((b) => b.row),
        )
      : null;
    const hit = this.match();
    return team.filter(
      (m) => m.id === hit?.row || ((!flagged || flagged.has(m.id)) && this.matches(m)),
    );
  });
  protected readonly bars = computed<CrewBar[]>(() => {
    const week = this.week();
    const dispatch = this.dispatch();
    const from = this.midnight();
    const leg = this.reviewLeg(),
      role = this.role(),
      chosen = this.draft()?.[role];
    const preview = leg && chosen !== assigned(leg)[role] ? { ...leg, label: leg.code } : undefined;
    const cells = this.rows().flatMap((person) =>
      crewCells(
        dispatch,
        person,
        from,
        from + this.span() + DAY,
        week,
        person.id === chosen ? preview : undefined,
      ),
    );
    if (week) return this.flags() ? cells.filter((c) => c.flagged) : cells;
    return this.flags() && !leg ? this.bookings() : [...this.bookings(), ...cells];
  });
  protected readonly bookings = computed(() => {
    const rows = new Set(this.rows().map((r) => r.id));
    const hit = this.match();
    return this.dispatch().bookings.filter(
      (b) =>
        rows.has(b.row) &&
        (this.reviewLeg() ||
          !this.flags() ||
          this.warning(b) ||
          (b.leg.id === hit?.id && b.row === hit.row)),
    );
  });
  /** Pairing applies to both rows. A missing rating or clash belongs to one seat. */
  protected readonly warning = (b: Booking) =>
    this.dispatch()
      .issues.get(b.leg.id)
      ?.find((issue) => !issue.role || issue.role === b.role)?.text;
  protected readonly describe = (b: CrewBar) => {
    const target = this.reviewLeg();
    if ('person' in b && b.kind === 'transfer')
      return [b.row, b.detail, 'View estimate'].join(' · ');
    const status = target
      ? (this.candidates().get(b.row)?.reason ??
        ('person' in b && b.start <= target.start && b.end >= target.end
          ? 'Choose ' + b.row
          : 'View times'))
      : '';
    if ('person' in b)
      return [
        b.row,
        b.person.role,
        dateLabel(b.start),
        b.detail,
        b.flagged ? 'Needs review' : '',
        status || (b.kind === 'day' ? 'Show hours' : 'Find flights'),
      ]
        .filter(Boolean)
        .join(' · ');
    const issues = this.dispatch().issues.get(b.leg.id) ?? [];
    const detail = issues.map((i) => [i.role, i.text].filter(Boolean).join(' · ')).join(', ');
    return [
      b.row,
      b.role,
      b.leg.row,
      b.leg.positioning ? 'Positioning' : 'Customer',
      detail || 'Cleared',
      status,
    ]
      .filter(Boolean)
      .join(' · ');
  };
  constructor() {
    this.url.sync(() => {
      const current = this.current();
      return current && !this.reviewLeg()
        ? {
            view: 'assignments',
            t: Math.round(this.start()),
            z: this.zoom(),
            period: this.week() ? 'week' : undefined,
            locations: this.locations() ? 1 : undefined,
            standby: this.standby() ? 1 : undefined,
            q: this.filter(),
            row: this.rows()[current.firstRow]?.id,
            issues: this.flags() ? 1 : undefined,
            theme: this.light() ? 'light' : undefined,
          }
        : null;
    });
  }
  protected windowChanged(view: TimelineWindow) {
    const row = this.url.row;
    if (!this.current() && this.linked && row)
      afterNextRender(() => this.chart().revealRow(row, 'start'), { injector: this.injector });
    this.current.set(view);
    this.windowChange.emit(view);
  }
  /** Resolve the matching seat as well as the leg before transferring focus. */
  protected readonly matchId = computed(() => {
    const hit = this.match();
    return hit && this.bookings().find((b) => b.leg.id === hit.id && b.row === hit.row)?.id;
  });
  protected jump(hit: TimelineHit, focus = false) {
    this.week.set(false);
    this.match.set(hit);
    this.start.set(hit.start);
    afterNextRender(
      () => {
        const id = this.matchId();
        if (!id) return;
        if (focus) this.chart().focusBar(id);
        else this.chart().reveal(id);
      },
      { injector: this.injector },
    );
  }
  protected showWeek() {
    this.match.set(null);
    this.week.update((on) => !on);
    this.start.set(this.midnight() + (this.week() ? 0 : MORNING));
  }

  protected open(bar: CrewBar) {
    if ('person' in bar && bar.kind === 'transfer') {
      this.trip.set(bar);
      this.travelDialog().nativeElement.showModal();
      return;
    }
    const target = this.reviewLeg();
    if (target) {
      const reason = this.candidates().get(bar.row)?.reason;
      if (reason) this.hint.set(bar.row + ' · ' + reason);
      else if ('person' in bar && bar.start <= target.start && bar.end >= target.end)
        this.pick(bar.row);
      else
        this.hint.set(
          bar.row +
            ' · ' +
            bar.label +
            ' · ' +
            period(bar.start, bar.end) +
            ' UTC · Choose a name to change the draft',
        );
      return;
    }
    if (!('person' in bar)) {
      this.inspect.emit(bar.leg);
      return;
    }
    if (bar.kind === 'day') {
      this.week.set(false);
      this.start.set(
        bar.first === undefined ? bar.start + MORNING : Math.max(bar.start, bar.first - LEAD),
      );
      afterNextRender(() => this.chart().revealRow(bar.row), { injector: this.injector });
      return;
    }
    this.gap.set(bar);
    this.picker().nativeElement.showModal();
  }

  protected replan(item: CrewCell) {
    this.travelDialog().nativeElement.close();
    this.gap.set({ ...item, label: 'Estimated transfer', detail: period(item.start, item.end) });
    this.picker().nativeElement.showModal();
  }

  /** Pin the occurrence while comparing candidates, even when the board scrolls off that date. */
  review(leg: Segment, role?: Seat, pair = assigned(leg)) {
    this.origin = { start: this.start(), zoom: this.zoom(), id: this.gap()?.id };
    this.picker().nativeElement.close();
    this.match.set(null);
    this.reviewLeg.set(leg);
    this.draft.set(pair);
    this.role.set(role ?? this.dispatch().issues.get(leg.id)?.[0]?.role ?? 'First officer');
    this.zoom.set(
      this.compact() && (leg.end - leg.start + PREVIEW_PADDING) * SCALES[INITIAL] > PHONE_WIDTH
        ? 0
        : INITIAL,
    );
    this.showCandidates();
  }
  protected showCandidates() {
    const leg = this.reviewLeg();
    if (!leg) return;
    this.hint.set('');
    this.alignPreview();
    afterNextRender(
      () => {
        const person = this.draft()?.[this.role()];
        const row = this.rows()[0];
        if (person && assigned(leg)[this.role()] !== person) this.chart().revealRow(person);
        else if (row) this.chart().revealRow(row.id, 'start');
        this.reviewPanel()?.nativeElement.focus();
      },
      { injector: this.injector },
    );
  }
  protected pick(id: string) {
    const draft = this.draft();
    if (!draft || this.candidates().get(id)?.reason || !this.candidates().has(id)) return;
    this.hint.set('');
    this.draft.set({ ...draft, [this.role()]: id });
    this.alignPreview();
  }
  /** Show the estimated inbound transfer next to the draft without losing the flight on a phone. */
  private alignPreview() {
    const leg = this.reviewLeg()!;
    const route = this.selectedRoute();
    const trip = route && transfer(route.inbound);
    const first =
      !this.compact() && this.locations()
        ? Math.min(trip?.start ?? leg.start, leg.start - CONNECTION_CONTEXT)
        : (trip?.start ?? leg.start);
    if (
      this.locations() &&
      this.compact() &&
      (leg.end - first + PREVIEW_PADDING) * SCALES[INITIAL] > PHONE_WIDTH
    )
      this.zoom.set(0);
    this.start.set(
      Math.max(
        first - LEAD,
        this.compact() ? leg.end + LEAD - PHONE_WIDTH / this.scale() : first - LEAD,
      ),
    );
  }
  protected finish(apply: boolean) {
    const leg = this.reviewLeg(),
      pair = this.draft();
    if (!leg || !pair) return;
    const role = this.role();
    if (apply) {
      if (!this.changed() || this.problems().length) return;
      this.save.emit({ leg, pair });
      this.flags.set(false);
      if (!this.rowsMatch(pair[role])) {
        this.filter.set('');
        this.standby.set(false);
      }
    }
    this.reviewLeg.set(null);
    this.draft.set(null);
    const origin = this.origin;
    this.origin = null;
    if (!apply && origin) this.zoom.set(origin.zoom);
    const lead = this.locations() && !this.compact() ? CONNECTION_CONTEXT + LEAD : LEAD;
    this.start.set(!apply && origin ? origin.start : leg.start - lead);
    afterNextRender(
      () => {
        if (!apply && origin?.id) {
          this.chart().focusBar(origin.id);
          return;
        }
        const booking =
          this.bookings().find((b) => b.leg.id === leg.id && b.role === role) ??
          this.bookings().find((b) => b.leg.id === leg.id);
        if (booking) this.chart().focusBar(booking.id);
      },
      { injector: this.injector },
    );
  }
  private rowsMatch(id: string) {
    const person = team.find((m) => m.id === id);
    return person && this.matches(person);
  }
  private matches(m: Member) {
    return (
      (!this.standby() || m.standby) &&
      (m.label + ' ' + m.role).toLowerCase().includes(this.filter().trim().toLowerCase())
    );
  }
  protected resize(zoom: number) {
    const view = this.current();
    if (view)
      this.start.update(
        (t) => t + ((view.end - view.start) * (1 - this.scale() / SCALES[zoom])) / 2,
      );
    this.zoom.set(zoom);
  }
}
