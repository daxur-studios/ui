import { timelineCapacity, type TimelineBar } from '@daxur-studios/ui';
import { assigned, dutyWindow, type Booking, type Dispatch, type Member } from './dispatch';
import type { Segment } from './data';
import { clock, DAY, HOUR } from './time';

export interface CrewCell extends TimelineBar {
  kind: 'gap' | 'day' | 'draft' | 'transfer';
  person: Member;
  detail: string;
  first?: number;
  flagged?: boolean;
  /** A suggested transfer can be replaced by a flight to the same station. */
  flexibleEnd?: number;
}

export type CrewBar = Booking | CrewCell;

/** Express the right edge of a whole UTC day without implying a zero-length shift. */
export function period(start: number, end: number) {
  return clock(start) + '–' + (end % DAY === 0 ? '24:00' : clock(end));
}

function duration(value: number) {
  return (
    (value >= HOUR ? Math.floor(value / HOUR) + 'h ' : '') +
    (value % HOUR ? (value % HOUR) + 'm ' : '') +
    'free'
  );
}

/** Subtract all bookings before projecting a filter. Never pack a free slot over a hidden flight. */
export function crewCells(
  dispatch: Dispatch,
  person: Member,
  from: number,
  until: number,
  week: boolean,
  proposal?: Segment,
) {
  const result: CrewCell[] = [];
  const row = person.id;
  for (let start = from; start < until; start += DAY) {
    const end = start + DAY;
    const duty = dutyWindow(person, start);
    const work = dispatch.work(row, start, end);
    const preview = proposal && proposal.start >= start && proposal.start < end ? proposal : null;
    const schedule = preview ? [...work, preview] : work;
    const trips = duty ? dispatch.transfers(person, duty, schedule) : [];
    const capacity = duty && timelineCapacity(duty, [...schedule, ...trips]);
    const open = person.standby ? 'Standby' : 'Free';
    if (week) {
      const flagged = work.some((leg) =>
        dispatch.issues.get(leg.id)?.some((i) => !i.role || i.role === person.role),
      );
      const label = work.length
        ? work.length + (work.length === 1 ? ' flight' : ' flights')
        : duty
          ? open
          : 'Off duty';
      const detail = capacity
        ? capacity.free
          ? duration(capacity.free)
          : 'Fully booked'
        : 'No shift';
      result.push({
        id: 'day/' + row + '/' + start,
        row,
        person,
        start,
        end,
        kind: 'day',
        label,
        detail,
        flagged,
        first: work[0]?.start,
      });
    } else {
      for (const trip of trips)
        result.push({
          ...trip,
          person,
          row,
          kind: 'transfer',
          detail: 'Estimated transfer · ' + period(trip.start, trip.end) + ' UTC · Travel unbooked',
        });
      if (preview)
        result.push({
          id: 'draft/' + preview.id,
          row,
          person,
          start: preview.start,
          end: preview.end,
          kind: 'draft',
          label: preview.label,
          detail: 'Draft',
        });
      for (const gap of capacity?.gaps ?? []) {
        result.push({
          id: 'gap/' + row + '/' + gap.start,
          row,
          person,
          ...gap,
          kind: 'gap',
          label: open,
          flexibleEnd: trips.find((t) => t.start === gap.end)?.end,
          detail: period(gap.start, gap.end),
        });
      }
    }
  }
  return result;
}

/** A match in time still needs a seat, rating and compatible partner. */
export function fittingFlights(dispatch: Dispatch, gap: CrewCell) {
  const { person, start, end } = gap;
  const duty = dutyWindow(person, start);
  const earliest =
    gap.kind === 'transfer' && duty
      ? Math.max(duty.start, ...dispatch.work(person.id, duty.start, start).map((leg) => leg.end))
      : start;
  return dispatch.bookings
    .filter(
      (b) => b.role === person.role && b.start >= earliest && b.end <= (gap.flexibleEnd ?? end),
    )
    .map(({ leg }) => {
      const pair = { ...assigned(leg), [person.role]: person.id };
      const reason = dispatch.reason(leg, pair, person.role);
      const issue = dispatch.issues
        .get(leg.id)
        ?.find((i) => !i.role || i.role === person.role)?.text;
      return {
        leg,
        pair,
        reason,
        issue,
        overlapsEstimate: gap.kind === 'transfer' || leg.end > end,
        journey: dispatch.journey(leg, person.id),
        replacing: assigned(leg)[person.role],
      };
    })
    .sort(
      (a, b) =>
        Number(!!a.reason) - Number(!!b.reason) ||
        Number(!!b.issue) - Number(!!a.issue) ||
        (a.journey?.minutes ?? 0) - (b.journey?.minutes ?? 0) ||
        a.leg.start - b.leg.start,
    );
}
