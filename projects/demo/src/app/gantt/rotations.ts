import type {
  TimelineClosure,
  TimelineInterval,
  TimelineLink,
  timelineCapacity,
} from '@daxur-studios/ui';
import { flights, type Segment } from './data';
import { DAY } from './time';

/** Fictional minutes of ground time at each end of a suggested ferry. */
export const TURN = 15;
/** Demo estimates use scheduled block lengths in either direction, plus illustrative routes. */
const durations = new Map<string, number>([
  ['ZRH/MAD', 145],
  ['DUB/LHR', 85],
  ['DUB/CDG', 100],
  ['LHR/MAN', 65],
  ['LHR/LIS', 155],
  ['AMS/CDG', 75],
  ['LHR/ZRH', 95],
]);
for (const leg of flights)
  if (leg.route) durations.set(leg.route.from + '/' + leg.route.to, leg.end - leg.start);

export interface Gap {
  previous: Segment;
  next: Segment;
  route: string;
  minutes?: number;
  slot?: TimelineInterval;
  longest: number;
  unavailable: TimelineInterval[];
}

export interface Impact {
  gap: Gap;
  state: 'New' | 'Worse' | 'Existing';
}

/** Only compare consecutive flights on the same aircraft within loaded, continuous pages.
 * Service and closures consume capacity but never change the aircraft's station.
 */
export class Rotations {
  readonly gaps = new Map<string, Gap>();
  constructor(
    bars: readonly Segment[],
    private readonly closures: readonly TimelineClosure[],
    private readonly capacity: typeof timelineCapacity,
    private readonly days?: ReadonlySet<number>,
  ) {
    const fleet = new Map<string, Segment[]>();
    for (const bar of bars) {
      if (bar.kind !== 'leg' && bar.kind !== 'service') continue;
      const group = fleet.get(bar.row) ?? [];
      group.push(bar);
      fleet.set(bar.row, group);
    }
    for (const [row, group] of fleet) {
      const legs = group
        .filter((b) => b.kind === 'leg')
        .sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));
      const busy = [
        ...group,
        ...closures.filter((c) => c.row === undefined || c.row === row),
      ].filter((b) => b.end > b.start);
      for (let i = 1; i < legs.length; i++) {
        const previous = legs[i - 1],
          next = legs[i];
        const from = previous.route?.to,
          to = next.route?.from;
        if (from && from === to) continue;
        if (!this.covered(previous.start, next.start)) continue;
        const minutes =
          from && to
            ? (durations.get(from + '/' + to) ?? durations.get(to + '/' + from))
            : undefined;
        const start = previous.end + TURN,
          end = next.start - TURN;
        const unavailable = busy.filter((b) => b.start < next.start && b.end > previous.end);
        const gaps = end > start ? capacity({ start, end }, unavailable).gaps : [];
        const fit =
          minutes === undefined
            ? undefined
            : gaps.reverse().find((g) => g.end - g.start >= minutes);
        this.gaps.set(next.id, {
          previous,
          next,
          route: (from || '?') + ' → ' + (to || '?'),
          minutes,
          longest: gaps.reduce((n, g) => Math.max(n, g.end - g.start), 0),
          slot: fit && minutes ? { start: fit.end - minutes, end: fit.end } : undefined,
          unavailable,
        });
      }
    }
  }

  private covered(start: number, end: number) {
    if (!this.days) return true;
    for (let d = Math.floor(start / DAY); d <= Math.floor(end / DAY); d++)
      if (!this.days.has(d)) return false;
    return true;
  }

  /** Compare whole rotations so removing a middle leg can expose a new gap on the original aircraft. */
  compare(schedule: readonly Segment[], ids: ReadonlySet<string>) {
    const after = new Rotations(schedule, this.closures, this.capacity, this.days);
    const impacts: Impact[] = [];
    for (const [id, gap] of after.gaps) {
      const prior = this.gaps.get(id);
      const same =
        prior && prior.previous.id === gap.previous.id && prior.next.row === gap.next.row;
      if (!same) impacts.push({ gap, state: 'New' });
      else if ((prior.slot && !gap.slot) || (!prior.slot && gap.longest < prior.longest))
        impacts.push({ gap, state: 'Worse' });
      else if (
        ids.has(id) ||
        ids.has(gap.previous.id) ||
        prior.slot?.start !== gap.slot?.start ||
        prior.longest !== gap.longest
      )
        impacts.push({ gap, state: 'Existing' });
    }
    return impacts.sort(
      (a, b) =>
        Number(a.state === 'Existing') - Number(b.state === 'Existing') ||
        Number(!!a.gap.slot) - Number(!!b.gap.slot),
    );
  }

  /** Add visual warnings only. These edges never enter the host's dependency graph. */
  mark(links: readonly TimelineLink[]) {
    const pending = new Map(this.gaps);
    const marked = links.map((link) => {
      if (pending.get(link.to)?.previous.id !== link.from) return link;
      pending.delete(link.to);
      return { ...link, attention: true };
    });
    for (const { previous, next } of pending.values())
      marked.push({ from: previous.id, to: next.id, attention: true });
    return marked;
  }
}
