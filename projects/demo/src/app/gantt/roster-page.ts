import {
  ChangeDetectionStrategy,
  Component,
  computed,
  signal,
  viewChild,
  afterNextRender,
  Injector,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  ElementRef,
} from '@angular/core';
import { BreakpointObserver } from '@angular/cdk/layout';
import { toSignal } from '@angular/core/rxjs-interop';
import { TimelineFind } from './timeline-find';
import { rosterSource, SPARE_TILES, tiles } from './roster-source';
import {
  TimelinePages,
  type TimelineHit,
  UiGantt,
  utcTimelineAxis,
  type TimelineWindow,
} from '@daxur-studios/ui';
import { calendarDate, onDate, clock, dateLabel, DAY, HOUR, EPOCH, MINUTE_MS } from './time';
import { crewWindow, makeRoster, findCrew, type Activity } from './roster';
import { ViewUrl } from './view-url';

/** Daily overview, condensed shifts, normal and detailed activities. */
const SCALES = [156 / DAY, 0.95, 1.85, 3.6];
/** Show the early report times in the first rotation. */
const START = 5 * HOUR;
/** Activity resolution for the opening view. */
const INITIAL = 2;
/** One clock tick per legible interval. */
const TICKS = [DAY, HOUR * 2, HOUR, HOUR / 2];
/** Show enough lead-in for short activities when jumping to a duty. */
const LEAD = 15;
/** A paged example. Row identities are stable while activity pages come and go. */
@Component({
  selector: 'demo-roster',
  imports: [UiGantt, TimelineFind],
  templateUrl: './roster-page.html',
  styleUrl: './roster-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RosterPage {
  readonly assignments = output<number>();
  readonly light = input(false);
  private readonly url = new ViewUrl();
  private readonly linked = this.url.mode === 'crew';
  private readonly chart = viewChild.required<UiGantt<Activity>>(UiGantt);
  private readonly injector = inject(Injector);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('details');
  protected readonly compact = toSignal(inject(BreakpointObserver).observe('(max-width:680px)'));
  protected readonly selected = signal<Activity | null>(null);
  protected readonly rows = makeRoster();
  protected readonly max = SCALES.length - 1;
  protected readonly zoom = signal(
    this.linked ? this.url.number('z', INITIAL, this.max, 0) : INITIAL,
  );
  protected readonly overview = computed(() => this.zoom() === 0);
  protected readonly scale = computed(() => SCALES[this.zoom()]);
  protected readonly tick = computed(() => TICKS[this.zoom()]);
  protected readonly axis = utcTimelineAxis('week', { epochMs: EPOCH, unitMs: MINUTE_MS });
  protected readonly calendarDate = calendarDate;
  protected readonly onDate = onDate;
  protected readonly start = signal(this.linked ? this.url.number('t', START) : START);
  protected readonly date = dateLabel;
  protected readonly time = clock;
  protected readonly current = signal<TimelineWindow | null>(null);
  protected readonly day = computed(() => Math.floor(this.start() / DAY));
  protected readonly query = signal(this.linked ? this.url.search : '');
  protected readonly found = computed(() => findCrew(this.rows, this.query(), this.day()));
  protected readonly focus = signal(this.linked ? this.url.query.get('focus') : null);
  protected readonly index = computed(() =>
    this.found().findIndex((x) => x.person.id === this.focus()),
  );
  private readonly bounds = computed(
    () =>
      crewWindow(
        this.current() ?? { firstRow: 0, lastRow: 0, start: this.start(), end: this.start() },
      ),
    {
      equal: (a, b) =>
        a.first === b.first && a.last === b.last && a.from === b.from && a.to === b.to,
    },
  );
  protected readonly remote = this.url.query.get('source') === 'http';
  protected readonly provider = rosterSource(this.rows, this.remote);
  protected readonly pages = new TimelinePages(this.provider.source, SPARE_TILES);
  protected readonly bars = this.pages.bars;
  protected readonly match = signal<string | null>(null);
  protected readonly ready = computed(() => {
    const id = this.match();
    return !!id && this.bars().some((activity) => activity.id === id);
  });
  protected focusResult(hit: TimelineHit) {
    afterNextRender(() => this.chart().focusBar(hit.id), { injector: this.injector });
  }
  protected jump(hit: TimelineHit) {
    this.match.set(hit.id);
    this.focus.set(hit.row);
    this.zoom.set(INITIAL);
    this.start.set(hit.start - (hit.start % DAY === 0 ? 0 : LEAD));
    this.locate(hit.row);
  }
  protected readonly bracket = (bar: Activity) => (bar.kind === 'taxi' ? bar.duty : undefined);
  protected readonly describeDuty = (bar: Activity) =>
    bar.kind === 'standby'
      ? dateLabel(bar.start) + ' – ' + dateLabel(bar.end - DAY)
      : 'Duty ' + clock(bar.duty.start) + ' – ' + clock(bar.duty.end);
  protected readonly describe = (bar: Activity) =>
    bar.person.label +
    ' · ' +
    bar.row +
    ' · ' +
    (bar.kind === 'position' ? 'Positioning · ' : bar.kind === 'flight' ? 'Customer · ' : '') +
    this.describeDuty(bar);
  constructor() {
    effect(() => this.pages.show(tiles(this.bounds(), this.overview(), this.rows.length)));
    inject(DestroyRef).onDestroy(() => this.pages.clear());
    this.url.sync(() => {
      const view = this.current();
      return view
        ? {
            view: 'crew',
            t: Math.round(this.start()),
            z: this.zoom(),
            row: this.rows[view.firstRow]?.id,
            q: this.query(),
            focus: this.focus() ?? undefined,
            theme: this.light() ? 'light' : undefined,
          }
        : null;
    });
  }
  protected windowChanged(view: TimelineWindow) {
    if (!this.current() && this.linked && this.url.row) this.locate(this.url.row, 'start');
    this.current.set(view);
  }
  private locate(id: string, align: 'start' | 'center' = 'center') {
    afterNextRender(() => this.chart().revealRow(id, align), { injector: this.injector });
  }
  protected find(step: number) {
    const matches = this.found();
    if (!matches.length) return;
    const pos = this.index();
    const next =
      pos < 0
        ? step > 0
          ? 0
          : matches.length - 1
        : (pos + step + matches.length) % matches.length;
    const hit = matches[next];
    this.match.set(null);
    this.focus.set(hit.person.id);
    const scale = this.scale();
    if (this.overview()) this.zoom.set(INITIAL);
    const view = this.current();
    const span = view ? ((view.end - view.start) * scale) / this.scale() : 0;
    this.start.set(
      Math.max(this.day() * DAY, hit.start - Math.max(LEAD, (span - (hit.end - hit.start)) / 2)),
    );
    this.locate(hit.person.id);
  }
  protected reset() {
    this.match.set(null);
    this.query.set('');
    this.focus.set(null);
    this.start.set(START);
    this.zoom.set(INITIAL);
    this.locate(this.rows[0].id, 'start');
  }
  protected move(step: number) {
    this.start.update((t) => t + step * DAY);
  }
  protected resize(level: number) {
    const view = this.current();
    const width = view ? (view.end - view.start) * this.scale() : 0;
    const old = this.overview();
    this.zoom.set(level);
    if (this.overview()) this.start.set(this.day() * DAY);
    else if (old) this.start.set(this.day() * DAY + START);
    else if (view) this.start.set((view.start + view.end - width / this.scale()) / 2);
  }
  protected open(bar: Activity) {
    if (bar.kind === 'duty') {
      this.zoom.set(INITIAL);
      this.start.set(bar.start - LEAD);
      this.locate(bar.row);
      return;
    }
    this.selected.set(bar);
    this.dialog().nativeElement.showModal();
  }
  protected showDuty(bar: Activity) {
    this.dialog().nativeElement.close();
    this.zoom.set(bar.kind === 'standby' ? 0 : INITIAL);
    this.start.set(bar.kind === 'standby' ? bar.start : bar.duty.start - LEAD);
    this.locate(bar.row);
  }
}
