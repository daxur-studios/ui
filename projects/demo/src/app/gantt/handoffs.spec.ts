import { describe, it, expect } from 'vitest';
import { flights, connections } from './data';
import { handoffs } from './handoffs';

describe('Ground handling requests', () => {
  it('marks only comparable records and explains the incoming warning on each departure', () => {
    const { marked, issues } = handoffs(flights, connections);
    expect(marked.filter((l) => l.attention).map((l) => l.to)).toEqual(['DX 304', 'DX 305']);
    expect(issues.get('DX 304')?.[0].reason).toContain('Arrival with North');
    expect(issues.get('DX 305')?.[0].reason).toContain('LFPB');
    expect(connections.some((l) => l.attention)).toBe(false);
  });
  it('drops the warning after a tail change, even when codes repeat on another day', () => {
    const day = flights.map((f) => ({
      ...f,
      id: '1/' + f.id,
      row: f.code === 'DX 304' ? 'G-AX04' : f.row,
    }));
    const links = connections.map((l) => ({ from: '1/' + l.from, to: '1/' + l.to }));
    expect(handoffs([...flights, ...day], [...connections, ...links]).issues.size).toBe(2);
  });
  it('leaves matching requests neutral and compares airports before providers', () => {
    const arrival = { icao: 'AAAA', fbo: 'North' };
    const check = (departure: typeof arrival) =>
      handoffs(
        flights,
        connections,
        new Map([
          ['DX 220', { arrival }],
          ['DX 304', { departure }],
        ]),
      ).issues;
    expect(check(arrival).size).toBe(0);
    expect(check({ icao: 'BBBB', fbo: 'South' }).get('DX 304')?.[0].flag).toBe('ICAO');
  });
});
