import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { assigned, Dispatch, dutyWindow, seats, team, type Pair, type Seat } from './dispatch';
import type { Segment } from './data';
import { HOUR, dateLabel, clock } from './time';

/** Enough context on each side to see adjacent legs without losing the target interval. */
const CONTEXT = HOUR;
/** Normalised horizontal units for the candidate strips. */
const WIDTH = 100;

/** Stage replacements locally so Escape never changes the published pair. */
@Component({
  selector: 'demo-crew-editor',
  templateUrl: './crew-editor.html',
  styleUrl: './crew-editor.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CrewEditor {
  readonly leg = input.required<Segment>();
  readonly dispatch = input.required<Dispatch>();
  readonly save = output<Pair>();
  protected readonly seats = seats;
  protected readonly date = dateLabel;
  protected readonly time = clock;
  protected readonly original = computed(() => assigned(this.leg()));
  protected readonly pair = linkedSignal(() => this.original());
  protected readonly role = linkedSignal<Seat>(
    () => this.dispatch().issues.get(this.leg().id)?.[0]?.role ?? 'First officer',
  );
  protected readonly query = signal('');
  protected readonly problems = computed(() => this.dispatch().check(this.leg(), this.pair()));
  protected readonly changed = computed(() =>
    seats.some((role) => this.pair()[role] !== this.original()[role]),
  );
  protected readonly frame = computed(() => {
    const { start, end } = this.leg();
    const from = start - CONTEXT,
      to = end + CONTEXT;
    const x = (t: number) => (WIDTH * (Math.max(from, Math.min(to, t)) - from)) / (to - from);
    const span = (a: number, b: number) => ({ x: x(a), width: x(b) - x(a) });
    return { from, to, span, target: span(start, end) };
  });
  protected readonly options = computed(() => {
    const leg = this.leg(),
      role = this.role(),
      draft = this.pair();
    const { span, from, to } = this.frame();
    const q = this.query().trim().toLowerCase();
    const dispatch = this.dispatch();
    return team
      .filter((p) => p.role === role && p.label.toLowerCase().includes(q))
      .map((p) => {
        const pair = { ...draft, [role]: p.id };
        const reason = dispatch.reason(leg, pair, role);
        const duty = dutyWindow(p, leg.start);
        const blocks = dispatch.bookings
          .filter((b) => b.row === p.id && b.leg.id !== leg.id && b.start < to && b.end > from)
          .map((b) => span(b.start, b.end));
        return {
          p,
          pair,
          reason,
          journey: dispatch.journey(leg, p.id),
          blocks,
          shift: duty ? span(duty.start, duty.end) : span(from, from),
        };
      })
      .sort(
        (a, b) =>
          Number(!!a.reason) - Number(!!b.reason) ||
          (a.journey?.minutes ?? 0) - (b.journey?.minutes ?? 0) ||
          a.p.label.localeCompare(b.p.label),
      );
  });
  protected choose(role: Seat) {
    this.role.set(role);
    this.query.set('');
  }
}
