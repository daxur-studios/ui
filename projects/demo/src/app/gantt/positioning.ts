import type { Segment } from './data';
import { clock } from './time';

/** Fictional elapsed minutes including the whole transfer. Missing routes are deliberately unknown. */
const travel = new Map<string, number>([
  ['AMS/LHR', 90],
  ['AMS/CDG', 85],
  ['CDG/LHR', 95],
  ['EDI/LHR', 100],
  ['LHR/LIS', 180],
  ['CDG/LIS', 175],
  ['LHR/MAN', 80],
  ['DUB/LHR', 95],
  ['BRS/LHR', 125],
  ['CDG/MAD', 165],
  ['BER/LHR', 145],
  ['LHR/MXP', 140],
]);

export interface Connection {
  route: string;
  /** Earliest possible departure and latest arrival for this connection. */
  ready: number;
  by: number;
  minutes?: number;
  other?: Segment;
  reason?: string;
}

function connect(
  from: string | undefined,
  to: string | undefined,
  ready: number,
  by: number,
  other?: Segment,
): Connection {
  const route = from && from === to ? from : (from ?? '?') + ' → ' + (to ?? '?');
  const minutes =
    !from || !to
      ? undefined
      : from === to
        ? 0
        : (travel.get(from + '/' + to) ?? travel.get(to + '/' + from));
  const spare = by - ready;
  const reason =
    minutes === undefined
      ? route + ' · Estimate unknown'
      : minutes > spare
        ? route + ' · ' + (minutes - spare) + 'm short'
        : undefined;
  return { route, ready, by, minutes, other, reason };
}

/** Inspect both adjacent duties in this shift, excluding only the edited occurrence. */
export function position(
  leg: Segment,
  work: readonly Segment[],
  duty: { start: number; end: number },
  station?: string,
) {
  let prior: Segment | undefined, next: Segment | undefined;
  for (const other of work) {
    if (other.id === leg.id || other.end <= duty.start || other.start >= duty.end) continue;
    if (other.end <= leg.start && (!prior || prior.end < other.end)) prior = other;
    if (other.start >= leg.end && (!next || next.start > other.start)) next = other;
  }
  const inbound = connect(
    prior ? prior.route?.to : station,
    leg.route?.from,
    prior?.end ?? duty.start,
    leg.start,
    prior,
  );
  const onward = next && connect(leg.route?.to, next.route?.from, leg.end, next.start, next);
  const links = onward ? [inbound, onward] : [inbound];
  const blocked = links.find((link) => link.reason);
  const minutes = links.reduce((sum, c) => sum + (c.minutes ?? 0), 0);
  const summary = blocked?.reason ?? (minutes ? minutes + 'm travel' : 'At ' + leg.route?.from);
  return { inbound, onward, links, minutes, summary, blocked };
}

/** Use the latest fitting interval so the same transfer is drawn once, immediately before departure. */
export function transfer(link: Connection) {
  if (link.reason || !link.minutes) return null;
  return { start: link.by - link.minutes, end: link.by, label: link.route };
}

/** Include the clock evidence for both feasible and rejected connections, including an unknown source. */
export function explain(link: Connection, onward = false) {
  const anchor = link.other?.code ?? 'Shift start';
  const when = clock(link.ready) + '–' + clock(link.by);
  const detail =
    link.minutes === undefined
      ? 'Estimate unknown'
      : !link.minutes
        ? 'Same airport'
        : link.minutes + 'm needed · ' + (link.by - link.ready) + 'm available';
  return [onward ? 'Next ' + anchor : anchor, link.route, when, detail].join(' · ');
}
