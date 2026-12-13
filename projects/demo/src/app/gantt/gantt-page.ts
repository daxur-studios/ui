import {
  ChangeDetectionStrategy,
  Component,
  computed,
  signal,
  inject,
  viewChild,
  ElementRef,
} from '@angular/core';
import { BreakpointObserver } from '@angular/cdk/layout';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { UiGantt, type TimelineProposal, type TimelineWindow } from '@daxur-studios/ui';
import { clips, connections, cuts, fleet, flights, tracks, type Segment } from './data';

/** Time formats stay in the application so the library can handle media frames too. */
const HOUR = 60;
/** Repeat the clock on either side of midnight. */
const DAY = 24 * HOUR;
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
    this.selection.set([]);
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
  protected readonly scale = computed(() => SCALES[this.zoom()]);
  protected readonly max = SCALES.length - 1;
  protected readonly rows = computed(() => (this.video() ? tracks : fleet));
  /** Load the visible days and a day of margin on each side. Only edits outlive a page. */
  private readonly firstDay = computed(() => Math.floor((this.current()?.start ?? MORNING) / DAY));
  private readonly lastDay = computed(() => Math.floor((this.current()?.end ?? MORNING) / DAY));
  private readonly pages = computed(() =>
    Array.from({ length: this.lastDay() - this.firstDay() + 3 }, (_, i) => {
      const day = this.firstDay() + i - 1;
      const key = (id: string) => (day === 0 ? id : day + '/' + id);
      return {
        bars: flights.map((b) => ({
          ...b,
          id: key(b.id),
          start: b.start + day * DAY,
          end: b.end + day * DAY,
        })),
        links: connections.map((link) => ({ from: key(link.from), to: key(link.to) })),
      };
    }),
  );
  private readonly changes = signal(new Map<string, Segment>());
  protected readonly bars = computed(() => {
    const source = this.video() ? clips : this.pages().flatMap((page) => page.bars);
    const edits = this.changes();
    return source.map((b) => edits.get(b.id) ?? b);
  });
  protected readonly links = computed(() =>
    this.video() ? (this.ripple() ? cuts : []) : this.pages().flatMap((page) => page.links),
  );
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
  protected readonly date = computed(() => {
    const day = Math.floor(this.start() / DAY);
    return new Date(Date.UTC(2026, 11, 13 + day)).toLocaleDateString('en-GB', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    });
  });
  protected toggleRipple() {
    this.ripple.update((on) => !on);
    this.notice.set(
      this.ripple() ? 'Linked bars follow the end time' : 'Linked bars stay in place',
    );
  }
  /** Include offscreen dependents in the count, even when no preview will fit. */
  protected describe({ after, related, conflict, groupSize, snapTime }: TimelineProposal<Segment>) {
    if (conflict) {
      const reason = {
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
    this.video.set(video);
    this.history.set([]);
    this.notice.set('');
    this.resetView();
  }
  protected resetView() {
    this.start.set(this.video() ? 0 : MORNING);
    this.zoom.set(INITIAL);
  }
  protected pan(direction: number) {
    this.start.update((t) => t + direction * this.tick());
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
