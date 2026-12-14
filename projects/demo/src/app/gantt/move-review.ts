import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  input,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { TimelineAvailability } from '@daxur-studios/ui';
import { fleet, type Segment } from './data';
import { assigned, type Pair } from './dispatch';
import { alternatives, interval, occupiesAircraft, type Assessment, type Draft } from './proposal';
import { clock, dateLabel, HOUR } from './time';
import type { ReviewState, Simulation } from './flight-store';

/** Keep the most economical swaps visible without flooding a multi-flight review. */
const SHORTLIST = 3;

/** A modal side panel protects a flight proposal while leaving its chart context in place. */
@Component({
  selector: 'demo-move-review',
  templateUrl: './move-review.html',
  styleUrl: './move-review.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MoveReview {
  readonly draft = model.required<Draft>();
  readonly result = input.required<Assessment>();
  readonly state = input.required<ReviewState>();
  readonly change = input.required<string>();
  readonly canHold = input.required<boolean>();
  readonly simulate = output<'booking' | 'hold'>();
  readonly refresh = output<void>();
  readonly reconcile = output<void>();
  readonly accept = output<Simulation>();
  protected readonly simulation = signal<Simulation>('normal');
  protected readonly locked = computed(() => !['editing', 'rejected'].includes(this.state()));
  protected submit() {
    this.accept.emit(this.simulation());
    this.simulation.set('normal');
  }
  readonly dismiss = output<void>();
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('sheet');
  /** Compare one aircraft substitution with the rest of the draft held fixed. */
  protected readonly aircraft = computed(() => {
    const { schedule, closures, dispatch, edits } = this.result();
    const slots = new TimelineAvailability(schedule, closures, occupiesAircraft);
    return edits.map((edit) =>
      edit.action !== 'move'
        ? []
        : fleet.map((row) => {
            const after = { ...edit.after, row: row.id };
            const hit = slots.conflict({ ...edit, after, related: [] });
            const state = hit
              ? hit.reason === 'unavailable'
                ? hit.closure.label
                : 'Occupied'
              : after.kind === 'leg' && dispatch.check(after, assigned(after)).length
                ? 'Free · check crew'
                : 'Slot free';
            return { ...row, state };
          }),
    );
  });
  protected readonly interval = interval;
  protected readonly clock = clock;
  protected readonly date = dateLabel;
  protected readonly assigned = assigned;
  protected readonly invalidTime = signal(false);
  protected readonly edge = computed(() =>
    this.draft().request.action === 'end' ? 'end' : 'start',
  );
  protected readonly originalTime = computed(() => this.draft().request.after[this.edge()]);
  protected readonly choices = computed(() => {
    const { edits, dispatch, issues } = this.result();
    return edits.map(({ after }, i) => (issues[i].length ? alternatives(dispatch, after) : []));
  });
  protected readonly limit = SHORTLIST;
  constructor() {
    afterNextRender(() => this.dialog().nativeElement.showModal());
  }
  protected retime(value: string) {
    this.invalidTime.set(!value);
    if (!value) return;
    const minutes = (t: string) => {
      const [hour, minute] = t.split(':').map(Number);
      return hour * HOUR + minute;
    };
    this.draft.update((d) => ({
      ...d,
      adjustment: minutes(value) - minutes(clock(this.originalTime())),
    }));
  }
  protected include(id: string) {
    this.draft.update((d) => {
      const included = new Set(d.included);
      if (!included.delete(id)) included.add(id);
      const crews = new Map(d.crews),
        rows = new Map(d.rows);
      crews.delete(id);
      rows.delete(id);
      return { ...d, included, crews, rows };
    });
  }
  protected assignAircraft(leg: Segment, row: string) {
    this.draft.update((d) => ({ ...d, rows: new Map(d.rows).set(leg.id, row) }));
  }
  protected assignCrew(id: string, pair?: Pair) {
    this.draft.update((d) => {
      const crews = new Map(d.crews);
      if (pair) crews.set(id, pair);
      else crews.delete(id);
      return { ...d, crews };
    });
  }
}
