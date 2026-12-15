import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  signal,
  viewChild,
  DestroyRef,
  inject,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { UiGantt, type TimelineBar } from '@daxur-studios/ui';
import {
  activities,
  aircraftIssue,
  balance,
  bookings,
  coverage,
  covered,
  crewIssue,
  date,
  DAYS,
  dayName,
  dayOf,
  destinations,
  duration,
  flyingMinutes,
  jets,
  leg,
  people,
  policies,
  reviewTerms,
  reviseRoster,
  roles,
  samplePlan,
  services,
  WEEK,
  type Person,
  type Plan,
  type Policy,
  type Roster,
  type Service,
  type Trip,
} from './private-plan';

interface Summary extends TimelineBar {
  detail: string;
  policy?: Policy;
  trip?: Trip;
  person?: Person;
  warn?: boolean;
}
const pool = { id: 'open', label: 'Requests', detail: 'No aircraft' };
const rows = [pool, ...jets, ...people];
/** Keep whole day headings readable when the planning board is narrow. */
const MIN_DAY_WIDTH = 116;
const SIDE_WIDTH = 152;
const SMALL_SIDE = 106;
const COMPACT = 660;
/** The request form starts with an illustrative two-hour outbound leg. */
function request(day: number, member: string) {
  return {
    member,
    service: 'Charter' as Service,
    guests: 4,
    destination: 'NCE',
    departure: date(day),
    from: '09:00',
    to: '11:00',
    returnDay: '',
    backFrom: '14:00',
    backTo: '16:00',
  };
}
type Edit =
  | { kind: 'trip'; trip: Trip; index: number }
  | { kind: 'terms'; windows: Plan['windows']; members: Plan['members'] }
  | { kind: 'request'; fields: ReturnType<typeof request> }
  | {
      kind: 'roster';
      person: Person;
      day: number;
      row: Roster;
      first: string;
      last: string;
      mode: 'range' | 'duty';
    };

@Component({
  selector: 'demo-private',
  imports: [FormsModule, RouterLink, UiGantt],
  templateUrl: './private-page.html',
  styleUrl: './private-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PrivatePage {
  readonly plan = signal(samplePlan());
  readonly light = signal(false);
  readonly notice = signal('Select a trip, access window or crew day to plan it.');
  readonly policies = policies;
  readonly policyKeys = ['owner', 'charter'] as const;
  readonly duration = duration;
  readonly balance = balance;
  readonly flyingMinutes = flyingMinutes;
  readonly history = signal<Plan[]>([]);
  readonly edit = signal<Edit | null>(null);
  readonly issues = signal<string[]>([]);
  readonly rows = rows;
  readonly people = people;
  readonly date = date;
  readonly name = dayName;
  readonly roles = roles;
  readonly jets = jets;
  readonly services = services;
  readonly coverage = coverage;
  readonly activities = activities;
  readonly destinations = destinations;
  readonly crewIssue = crewIssue;
  readonly aircraftIssue = aircraftIssue;
  readonly lastDay = date(DAYS - 1);
  readonly start = signal(0);
  readonly width = signal(0);
  readonly sidebar = computed(() => (this.width() < COMPACT ? SMALL_SIDE : SIDE_WIDTH));
  readonly count = computed(() =>
    Math.min(WEEK, Math.max(1, Math.floor((this.width() - this.sidebar()) / MIN_DAY_WIDTH))),
  );
  readonly scale = computed(() => Math.max(1, (this.width() - this.sidebar()) / this.count()));
  readonly maxStart = computed(() => DAYS - this.count());
  readonly first = computed(() => Math.min(this.maxStart(), Math.floor(this.start())));
  readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('editor');
  readonly board = viewChild.required<ElementRef<HTMLElement>>('board');
  private readonly chart = viewChild.required(UiGantt);
  private readonly destroy = inject(DestroyRef);

  constructor() {
    afterNextRender(() => {
      const observer = new ResizeObserver(([entry]) => {
        // Match the Gantt's integer clientWidth to avoid a sliver of the next day.
        this.width.set(entry.target.clientWidth);
        this.pan(this.start());
      });
      observer.observe(this.board().nativeElement);
      this.destroy.onDestroy(() => observer.disconnect());
    });
  }
  pan(day: number) {
    const clamped = Math.min(this.maxStart(), Math.max(0, day));
    this.start.set(clamped);
    // A scroll beyond a hard edge leaves the parent unchanged. Reconcile the child too.
    if (day !== clamped) this.chart().start.set(clamped);
  }
  readonly cells = computed(() => {
    const plan = this.plan();
    const result: Summary[] = [];
    for (const trip of plan.trips) {
      const start = trip.legs[0].day;
      const end = trip.legs.at(-1)!.day + 1;
      const open = trip.legs.reduce((n, l) => n + roles.filter((role) => !l.seats[role]).length, 0);
      const route = trip.legs.map((l) => l.route).join(' · ');
      result.push({
        id: trip.id,
        row: trip.tail || pool.id,
        start,
        end,
        trip,
        label: trip.id + ' · ' + trip.service,
        detail: route + (open ? ' · ' + open + ' open' : ''),
        warn: !trip.tail || open > 0,
      });
    }
    // Show permission only in gaps. A release is never a second booking on top of a trip.
    for (const policy of this.policyKeys) {
      const row = policies[policy].tail;
      const held = result.filter((b) => b.row === row);
      const visible = (day: number) =>
        day < DAYS &&
        covered(plan, policy, day) &&
        !held.some((b) => b.start <= day && day < b.end);
      for (let start = 0; start < DAYS;) {
        if (!visible(start)) {
          start++;
          continue;
        }
        let end = start + 1;
        while (visible(end)) end++;
        result.push({
          id: policy + '-' + start,
          policy,
          row,
          start,
          end,
          label: policy === 'owner' ? 'Owner hold' : 'Charter open',
          detail: policy === 'owner' ? 'No itinerary' : 'No booking',
        });
        start = end;
      }
    }
    for (const person of people) {
      plan.roster[person.id].forEach((row, day) => {
        const work = bookings(plan, person, day);
        const free = row.duty === 'No duty';
        const conflict = row.coverage !== 'Available' && !free && row.duty !== 'Day off';
        const label = work.length
          ? work.map((b) => b.trip.id).join(' + ')
          : free
            ? row.coverage
            : row.duty;
        const detail = work.length
          ? 'Assigned'
          : free
            ? 'No duty'
            : row.duty === 'Day off'
              ? 'Off duty'
              : conflict
                ? row.coverage
                : row.from + '–' + row.to;
        result.push({
          id: person.id + '-' + day,
          row: person.id,
          start: day,
          end: day + 1,
          person,
          label,
          detail,
          warn: conflict,
          kind: work.length ? 'assigned' : free ? 'quiet' : 'duty',
        });
      });
    }
    return result;
  });
  /** The chart labels the exclusive boundary. Spell out the occupied dates for daily holds. */
  readonly describe = (cell: Summary) => 'Ends at 00:00 UTC · ' + cell.row + ' · ' + cell.detail;
  readonly openRequests = computed(() => this.plan().trips.filter((t) => !t.tail));
  readonly missing = computed(() =>
    this.plan()
      .trips.flatMap((t) => t.legs)
      .reduce((n, l) => n + roles.filter((role) => !l.seats[role]).length, 0),
  );
  readonly lanes = computed(() => {
    const daily = Array<number>(DAYS).fill(0);
    for (const trip of this.openRequests()) {
      for (let day = trip.legs[0].day; day <= trip.legs.at(-1)!.day; day++) daily[day]++;
    }
    return rows.length - 1 + Math.max(1, ...daily);
  });
  show(edit: Edit) {
    this.issues.set([]);
    this.edit.set(edit);
    this.dialog().nativeElement.showModal();
  }
  open(cell: Summary) {
    if (cell.trip) this.show({ kind: 'trip', trip: structuredClone(cell.trip), index: 0 });
    else if (cell.policy) this.terms();
    else if (cell.person) this.roster(cell.person, cell.start);
  }
  roster(person: Person, day: number) {
    this.show({
      kind: 'roster',
      person,
      day,
      row: { ...this.plan().roster[person.id][day] },
      first: date(day),
      last: date(day),
      mode: 'duty',
    });
  }
  create() {
    this.show({ kind: 'request', fields: request(this.first(), this.plan().members[0].name) });
  }
  terms() {
    const { windows, members } = this.plan();
    this.show({ kind: 'terms', ...structuredClone({ windows, members }) });
  }
  review(edit: Extract<Edit, { kind: 'terms' }>) {
    return reviewTerms(this.plan(), { windows: edit.windows, members: edit.members });
  }
  /** Preview a full booking even if the request has no aircraft yet. */
  budget(trip: Trip) {
    const member = this.plan().members.find((m) => m.name === trip.member)!;
    const before = balance(this.plan(), member, trip.id).left;
    const cost = flyingMinutes(trip);
    return { before, cost, after: before - cost };
  }
  /** Use the same checks for the live impact list and for the eventual local commit. */
  previewRoster(edit: Extract<Edit, { kind: 'roster' }>) {
    const plan = this.plan();
    const range = edit.mode === 'range';
    const { coverage, ...duty } = edit.row;
    if (['Day off', 'No duty'].includes(duty.duty)) {
      const original = plan.roster[edit.person.id][edit.day];
      duty.from = original.from;
      duty.to = original.to;
    }
    return reviseRoster(
      plan,
      edit.person,
      range ? dayOf(edit.first) : edit.day,
      range ? dayOf(edit.last) : edit.day,
      range ? { coverage } : duty,
    );
  }
  save(edit: Edit) {
    const plan = this.plan();
    if (edit.kind === 'terms') {
      const result = this.review(edit);
      if (result.issues.length) return;
      this.commit(result.plan, 'Access windows and flying hours updated');
    } else if (edit.kind === 'request') {
      const f = edit.fields;
      const first = dayOf(f.departure);
      const last = dayOf(f.returnDay);
      if (!(first >= 0 && first < DAYS) || (f.returnDay && !(last > first && last < DAYS))) {
        this.issues.set(['Choose 1–28 March. A return must be on a later date.']);
        return;
      }
      const legs = [leg(first, 'FAB → ' + f.destination, f.from, f.to)];
      if (f.returnDay) legs.push(leg(last, f.destination + ' → FAB', f.backFrom, f.backTo));
      if (legs.some((l) => !l.from || !l.to || l.from >= l.to)) {
        this.issues.set(['Enter departure and arrival in order on the same UTC day.']);
        return;
      }
      const id = 'R' + (plan.trips.length + 1);
      if (!Number.isInteger(f.guests) || f.guests < 1) {
        this.issues.set(['Enter a whole number of guests, at least one.']);
        return;
      }
      const trip = {
        id,
        legs,
        tail: '',
        service: f.service,
        guests: f.guests,
        member: f.service === 'Fractional' ? f.member : undefined,
      };
      this.commit(
        { ...plan, trips: [...plan.trips, trip] },
        id + ' requested · Aircraft and crew open',
      );
      this.pan(first);
    } else if (edit.kind === 'trip') {
      const trip = edit.trip;
      const jet = jets.find((j) => j.id === trip.tail);
      const issue = jet && aircraftIssue(plan, trip, jet);
      if (issue) {
        this.issues.set([issue]);
        return;
      }
      for (const item of trip.legs) {
        for (const person of people) {
          if (item.seats[person.detail] !== person.id) continue;
          const issue = crewIssue(plan, person, trip, item);
          if (issue) {
            this.issues.set([person.label + ' · ' + issue]);
            return;
          }
        }
      }
      this.commit(
        { ...plan, trips: plan.trips.map((t) => (t.id === trip.id ? trip : t)) },
        trip.id + ' updated · ' + (trip.tail || 'No aircraft'),
      );
    } else {
      const range = edit.mode === 'range';
      const result = this.previewRoster(edit);
      if (result.issues.length) {
        this.issues.set(result.issues);
        return;
      }
      this.commit(
        result.plan,
        edit.person.label + ' · ' + (range ? 'Availability updated' : 'Duty updated'),
      );
    }
  }
  private commit(plan: Plan, message: string) {
    this.history.update((h) => [...h, this.plan()]);
    this.plan.set(plan);
    this.notice.set(message);
    this.dialog().nativeElement.close();
  }
  undo() {
    const previous = this.history().at(-1);
    if (!previous) return;
    this.plan.set(previous);
    this.history.update((h) => h.slice(0, -1));
    this.notice.set('Last change undone.');
  }
}
