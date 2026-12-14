import type { TimelineLink } from '@daxur-studios/ui';
import type { Segment } from './data';

/** Sample ground service requests are independent of the scheduled city pair. */
interface Stop {
  icao: string;
  fbo: string;
}
interface Handling {
  arrival?: Stop;
  departure?: Stop;
}
/** Only two handoffs have both records in this example. Unchecked links remain neutral. */
const requests = new Map<string, Handling>([
  ['DX 220', { arrival: { icao: 'EGLL', fbo: 'North' } }],
  ['DX 304', { departure: { icao: 'EGLL', fbo: 'South' }, arrival: { icao: 'LFPG', fbo: 'East' } }],
  ['DX 305', { departure: { icao: 'LFPB', fbo: 'East' } }],
]);

/** Give the receiving leg a readable alternative to the highlighted link. */
export interface Handoff {
  flag: 'ICAO' | 'FBO';
  reason: string;
}

/** Compare linked legs of the same aircraft. Handler differences prompt review only. */
export function handoffs(
  bars: readonly Segment[],
  links: readonly TimelineLink[],
  records = requests,
) {
  const items = new Map(bars.map((bar) => [bar.id, bar]));
  const issues = new Map<string, Handoff[]>();
  const marked = links.map((link) => {
    const from = items.get(link.from);
    const to = items.get(link.to);
    if (!from || !to || from.row !== to.row || from.kind !== 'leg' || to.kind !== 'leg')
      return link;
    const a = records.get(from.code)?.arrival;
    const b = records.get(to.code)?.departure;
    if (!a || !b) return link;
    const route = from.code + ' → ' + to.code;
    let issue: Handoff;
    if (a.icao !== b.icao) {
      issue = {
        flag: 'ICAO',
        reason:
          route +
          ' · Arrival at ' +
          a.icao +
          ', departure handling booked at ' +
          b.icao +
          '. Verify the airport.',
      };
    } else if (a.fbo !== b.fbo) {
      issue = {
        flag: 'FBO',
        reason:
          route +
          ' · ' +
          a.icao +
          ' · Arrival with ' +
          a.fbo +
          ', departure with ' +
          b.fbo +
          '. Confirm the handover.',
      };
    } else return link;
    const list = issues.get(to.id) ?? [];
    list.push(issue);
    issues.set(to.id, list);
    return { ...link, attention: true };
  });
  return { marked, issues };
}
