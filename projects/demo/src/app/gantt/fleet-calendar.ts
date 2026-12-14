import {
  afterNextRender,
  inject,
  Injector,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { timelineCapacity, type TimelineInterval, type TimelineClosure } from '@daxur-studios/ui';
import type { Segment, Track } from './data';
import { calendarDate, clock, DAY, dateLabel } from './time';
import { duration, MAX_DAYS, rangeLabel, readRange } from './planning-range';
import { reservesAircraft } from './proposal';

/** Compare one calendar week without changing the schedule. */
const WEEK = 7 * DAY;
/** The report's stamped generation time is independent of the fictional flight dates. */
const timestamp = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeStyle: 'medium',
  timeZone: 'UTC',
});

/** Keep navigation drafts and read-only snapshots separate from the fleet editor. */
@Component({
  selector: 'demo-fleet-calendar',
  templateUrl: './fleet-calendar.html',
  styleUrl: './fleet-calendar.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FleetCalendar {
  readonly start = input.required<number>();
  readonly range = input.required<TimelineInterval | null>();
  readonly version = input.required<number>();
  readonly rows = input.required<readonly Track[]>();
  readonly bookings = input.required<readonly Segment[]>();
  readonly matches = input.required<readonly Segment[]>();
  readonly closures = input.required<readonly TimelineClosure[]>();
  readonly criteria = input.required<string>();
  readonly pin = output<TimelineInterval | null>();
  readonly inspect = output<{ row: string; start: number; range: TimelineInterval }>();
  private readonly injector = inject(Injector);
  protected readonly calendarOpen = signal(false);
  protected readonly reportOpen = signal(false);
  private readonly calendar = viewChild.required<ElementRef<HTMLDialogElement>>('calendar');
  private readonly report = viewChild.required<ElementRef<HTMLDialogElement>>('report');
  protected readonly duration = duration;
  protected readonly rangeLabel = rangeLabel;
  protected readonly max = MAX_DAYS;
  protected readonly first = signal('');
  protected readonly last = signal('');
  protected readonly from = signal('');
  protected readonly until = signal('');
  protected readonly allDay = signal(true);
  protected readonly draft = computed(() => {
    if (this.allDay()) return readRange(this.first(), this.last());
    return this.from() && this.until()
      ? readRange(this.first(), this.last(), this.from(), this.until())
      : null;
  });
  private readonly window = computed(() => {
    const start = Math.floor(this.start() / DAY) * DAY;
    return this.range() ?? { start, end: start + DAY };
  });
  protected openCalendar() {
    this.fill(this.window());
    this.calendarOpen.set(true);
    afterNextRender(() => this.calendar().nativeElement.showModal(), { injector: this.injector });
  }
  private fill({ start, end }: TimelineInterval) {
    const full = start % DAY === 0 && end % DAY === 0;
    this.first.set(calendarDate(start));
    this.last.set(calendarDate(full ? end - 1 : end));
    this.allDay.set(full);
    this.from.set(full ? '08:00' : clock(start));
    this.until.set(full ? '10:00' : clock(end));
  }
  protected preset(mode: 'day' | 'week' | 'morning') {
    const start =
      readRange(this.first(), this.first())?.start ?? Math.floor(this.window().start / DAY) * DAY;
    this.fill({ start, end: start + (mode === 'week' ? WEEK : DAY) });
    if (mode === 'morning') this.allDay.set(false);
  }
  protected apply() {
    const draft = this.draft();
    if (!draft) return;
    this.calendar().nativeElement.close();
    this.pin.emit(draft);
  }
  protected slot(span: TimelineInterval, range: TimelineInterval) {
    const label = (time: number) =>
      (calendarDate(range.start) !== calendarDate(range.end - 1) ||
      calendarDate(span.start) !== calendarDate(span.end)
        ? dateLabel(time) + ' · '
        : '') + clock(time);
    return label(span.start) + '–' + label(span.end);
  }
  /** IDs distinguish replacement selections of equal size and different folded groups. */
  private scopeKey() {
    const range = this.window();
    return JSON.stringify([
      this.criteria(),
      this.rows().map((r) => r.id),
      this.matches()
        .filter((b) => b.start < range.end && b.end > range.start)
        .map((b) => b.id)
        .sort(),
    ]);
  }
  private capture() {
    const range = this.window();
    const within = (b: TimelineInterval) => b.start < range.end && b.end > range.start;
    const matches = new Set(
      this.matches()
        .filter(within)
        .map((b) => b.id),
    );
    const bookings = this.bookings().filter(within);
    const closures = this.closures().filter(within);
    const span = range.end - range.start;
    const rows = this.rows()
      .map(({ id }) => {
        const items = bookings.filter((b) => b.row === id);
        const blocks = closures.filter((c) => !c.row || c.row === id);
        const result = timelineCapacity(range, items.filter(reservesAircraft), blocks);
        const longest = result.longest;
        return {
          id,
          ...result,
          count: items.filter((b) => matches.has(b.id)).length,
          gap: longest ? longest.end - longest.start : 0,
          used: Math.round(((span - result.free) / span) * 100),
          blocks: blocks.map((c) => ({
            label: c.label,
            start: Math.max(c.start, range.start),
            end: Math.min(c.end, range.end),
          })),
        };
      })
      .sort((a, b) => b.gap - a.gap || a.id.localeCompare(b.id));
    return {
      range,
      span,
      rows,
      key: this.scopeKey(),
      criteria: this.criteria(),
      version: this.version(),
      stamp: timestamp.format(new Date()),
      free: rows.reduce((n, r) => n + r.free, 0),
      count: rows.reduce((n, r) => n + r.count, 0),
    };
  }
  protected readonly snapshot = signal<ReturnType<FleetCalendar['capture']> | null>(null);
  protected readonly stale = computed(
    () => !!this.snapshot() && this.snapshot()!.version !== this.version(),
  );
  protected refresh() {
    this.snapshot.set(this.capture());
  }
  protected openReport() {
    const last = this.snapshot(),
      range = this.window();
    if (
      !last ||
      last.range.start !== range.start ||
      last.range.end !== range.end ||
      last.criteria !== this.criteria() ||
      (last.version === this.version() && last.key !== this.scopeKey())
    )
      this.refresh();
    this.reportOpen.set(true);
    afterNextRender(() => this.report().nativeElement.showModal(), { injector: this.injector });
  }
  protected show(row: string, gap: TimelineInterval | null) {
    const snapshot = this.snapshot();
    if (!snapshot || this.stale()) return;
    this.report().nativeElement.close();
    this.inspect.emit({ row, start: gap?.start ?? snapshot.range.start, range: snapshot.range });
  }
}
