import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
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
  type TimelineWindow,
  type TimelineLookup,
  type TimelineHit,
} from '@daxur-studios/ui';
import { team, type Dispatch, type Booking, assigned } from './dispatch';
import type { Segment } from './data';
import { TimelineFind } from './timeline-find';
import { ViewUrl } from './view-url';
import { clock, DAY, HOUR, calendarDate, onDate } from './time';

/** Keep enough detail to read short flights on small screens. */
const SCALES = [0.75, 1.6, 3.2];
/** Default scale shows the morning rotation on desktop. */
const INITIAL = 1;

/** Show the same occurrences on both seat rows, independently of the fleet filter. */
@Component({
  selector: 'demo-assignment-board',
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
  readonly roster = output<void>();
  readonly inspect = output<Segment>();
  readonly windowChange = output<TimelineWindow>();
  private readonly url = new ViewUrl();
  private readonly linked = this.url.mode === 'assignments';
  private readonly injector = inject(Injector);
  private readonly chart = viewChild.required<UiGantt<Booking>>(UiGantt);
  private readonly current = signal<TimelineWindow | null>(null);
  protected readonly filter = signal(this.linked ? this.url.search : '');
  protected readonly flags = signal(this.linked && this.url.query.get('issues') === '1');
  protected readonly match = signal<TimelineHit | null>(null);
  protected readonly max = SCALES.length - 1;
  protected readonly zoom = signal(
    this.linked ? this.url.number('z', INITIAL, this.max, 0) : INITIAL,
  );
  protected readonly scale = computed(() => SCALES[this.zoom()]);
  protected readonly tick = computed(() => (this.zoom() === 0 ? HOUR * 2 : HOUR));
  protected readonly calendarDate = calendarDate;
  protected readonly onDate = onDate;
  protected readonly day = DAY;
  protected readonly time = clock;
  protected readonly rows = computed(() => {
    const q = this.filter().trim().toLowerCase();
    const flagged = this.flags()
      ? new Set(
          this.dispatch()
            .bookings.filter((b) => this.warning(b))
            .map((b) => b.row),
        )
      : null;
    const hit = this.match();
    return team.filter(
      (m) =>
        m.id === hit?.row ||
        ((!flagged || flagged.has(m.id)) && (m.label + ' ' + m.role).toLowerCase().includes(q)),
    );
  });
  protected readonly bookings = computed(() => {
    const rows = new Set(this.rows().map((r) => r.id));
    const hit = this.match();
    return this.dispatch().bookings.filter(
      (b) =>
        rows.has(b.row) &&
        (!this.flags() || this.warning(b) || (b.leg.id === hit?.id && b.row === hit.row)),
    );
  });
  /** Pairing applies to both rows. A missing rating or clash belongs to one seat. */
  protected readonly warning = (b: Booking) =>
    this.dispatch()
      .issues.get(b.leg.id)
      ?.find((issue) => !issue.role || issue.role === b.role)?.text;
  protected readonly describe = (b: Booking) => {
    const issues = this.dispatch().issues.get(b.leg.id) ?? [];
    const detail = issues.map((i) => [i.role, i.text].filter(Boolean).join(' · ')).join(', ');
    return [
      b.row,
      b.role,
      b.leg.row,
      b.leg.positioning ? 'Positioning' : 'Customer',
      detail || 'Cleared',
    ].join(' · ');
  };
  constructor() {
    this.url.sync(() => {
      const current = this.current();
      return current
        ? {
            view: 'assignments',
            t: Math.round(this.start()),
            z: this.zoom(),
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
  protected jump(hit: TimelineHit) {
    this.match.set(hit);
    this.start.set(hit.start);
    afterNextRender(
      () => {
        const leg = this.dispatch().bookings.find((b) => b.leg.id === hit.id)?.leg;
        if (!leg) return;
        const role = hit.row === assigned(leg)['First officer'] ? 'First officer' : 'Captain';
        this.chart().reveal(role + '/' + leg.id);
      },
      { injector: this.injector },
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
