import { describe, expect, it } from 'vitest';
import { flights, type Segment } from './data';
import { assigned, Dispatch } from './dispatch';
import { position, transfer } from './positioning';
import { alternatives, assess } from './proposal';
import { DAY } from './time';

const flight = (code: string) => flights.find((b) => b.code === code)!;
const target = flight('DX 105');
const officer = 'First officer';
const robin = 'Robin Shaw';
const ben = 'Ben Lee';
const swap = (id: string) => ({ ...assigned(target), [officer]: id });
const checked = new Dispatch(flights, undefined, true);
const shift = { start: 0, end: DAY };

describe('Fictional station and travel checks', () => {
  it('compares a direct connection with a transfer, an inbound miss and an onward miss', () => {
    expect(checked.journey(target, ben)).toMatchObject({
      minutes: 0,
      inbound: { other: { code: 'DX 104' } },
      onward: { other: { code: 'DX 208' } },
    });
    expect(checked.travelNotes(target, swap(robin))).toEqual([
      'Robin Shaw · LHR → AMS · 07:00–08:30 UTC',
    ]);
    expect(checked.reason(target, swap('Noor Hill'), officer)).toContain('70m short · DX 220');
    expect(checked.reason(target, swap('Ana West'), officer)).toContain('80m short · Next DX 407');
    expect(new Dispatch(flights).reason(target, swap('Noor Hill'), officer)).toBeUndefined();
  });
  it('distinguishes an exact fit from a minute short, a missing station and a missing route', () => {
    const leg = { ...target, start: 90 };
    expect(transfer(position(leg, [], shift, 'LHR').inbound)).toMatchObject({ start: 0, end: 90 });
    expect(position({ ...leg, start: 89 }, [], shift, 'LHR').blocked?.reason).toContain('1m short');
    expect(position(leg, [], shift).blocked?.reason).toContain('unknown');
    expect(position(leg, [], shift, 'BRS').blocked?.minutes).toBeUndefined();
    expect(position({ ...leg, route: undefined }, [], shift, 'AMS').blocked?.reason).toContain(
      'unknown',
    );
  });
  it('resets at sign-on, honours an overnight arrival and never mistakes another occurrence for self', () => {
    const old = { ...target, id: '-1/DX 105', start: -90, end: 0 };
    expect(position(target, [old], shift, 'AMS').minutes).toBe(0);
    expect(position(target, [{ ...old, end: 12 }], shift, 'AMS').minutes).toBe(90);
  });
  it('checks the projected group and offers reachable pairs before options needing travel', () => {
    const change = (leg: Segment) => ({
      before: leg,
      after: { ...leg, crew: { ...assigned(leg), [officer]: robin } },
      action: 'move' as const,
    });
    const result = assess(
      { ...change(target), related: [change(flight('DX 220'))] },
      flights,
      [],
      checked,
    );
    expect(result.issues[0].some((i) => i.text.includes('70m short'))).toBe(true);
    const options = alternatives(result.dispatch, result.proposal.after);
    expect(options[0]).toMatchObject({ pair: swap(ben), travel: 0 });
    expect(options.some((o) => o.pair[officer] === robin)).toBe(false);
  });
  it('protects an untouched departure when the flight carrying its officer is removed', () => {
    const leg = { ...target, end: 570, crew: swap(ben) };
    const later = { ...flight('DX 208'), start: 580 };
    const bars = [{ ...flight('DX 104'), end: 505 }, leg, later];
    const board = new Dispatch(bars, undefined, true);
    expect(board.reason(leg, swap(robin), officer)).toContain('Ben Lee needs DX 208');
    const move = {
      before: leg,
      after: { ...leg, crew: swap(robin) },
      action: 'move' as const,
      related: [],
    };
    expect(assess(move, bars, [], board).blockers.join()).toContain('Ben Lee needs DX 208');
  });
});
