import { describe, expect, it } from 'vitest';
import { flights } from './data';
import { assigned, Dispatch } from './dispatch';
import { seekSegment } from './find-segment';
import { DAY } from './time';

describe('Dispatch roster', () => {
  const flight = flights.find((b) => b.id === 'DX 105')!;
  const other = flights.find((b) => b.id === 'DX 304')!;
  const crew = { ...assigned(flight), 'First officer': 'Robin Shaw' };
  const edited = { ...flight, crew };
  it('projects two seats only for legs and explains the four published exceptions', () => {
    const board = new Dispatch(flights);
    expect(board.bookings.length).toBe(flights.filter((b) => b.kind === 'leg').length * 2);
    expect(
      [...board.issues]
        .filter(([, flags]) => flags.length)
        .map(([code, flags]) => [code, flags.map((f) => f.kind)]),
    ).toEqual([
      ['DX 105', ['pair']],
      ['DX 220', ['badge']],
      ['DX 406', ['badge']],
      ['DX 612', ['pair']],
    ]);
  });
  it('checks both seats after a time or aircraft change and rejects a swapped role', () => {
    const board = new Dispatch([flight]);
    expect(board.check(flight, crew)).toEqual([]);
    expect(board.check({ ...flight, row: 'G-AX02' }, crew)).toMatchObject([
      { role: 'Captain', kind: 'badge' },
    ]);
    expect(board.check(flight, { ...crew, Captain: 'Robin Shaw' })).toMatchObject([
      { kind: 'badge' },
    ]);
    expect(board.check(flight, { ...crew, Captain: 'Sol Hunt' })).toMatchObject([
      { kind: 'shift' },
    ]);
    const early = { ...flight, start: flight.start - DAY, end: flight.end - DAY };
    expect(board.check(early, crew)).toEqual([]);
  });
  it('flags both sides of a double booking even when the flight is on another row, and accepts touching ends', () => {
    const second = { ...other, crew: { ...assigned(other), 'First officer': 'Robin Shaw' } };
    const board = new Dispatch([edited, second]);
    for (const id of [edited.id, second.id])
      expect(board.issues.get(id)).toMatchObject([{ role: 'First officer', kind: 'busy' }]);
    expect(board.check({ ...edited, end: second.start }, crew)).toEqual([]);
  });
  it('shares late standby days off across the weekly boundary and checks overnight bookings', () => {
    const board = new Dispatch([edited]);
    const late = { ...crew, 'First officer': 'Ray Lin' };
    const onDay = (day: number) => ({ ...flight, start: day * DAY + 720, end: day * DAY + 810 });
    expect(board.check(onDay(-1), late)).toMatchObject([
      { role: 'First officer', text: 'Off duty' },
    ]);
    expect(board.check(onDay(5), late)).toMatchObject([
      { role: 'First officer', text: 'Off duty' },
    ]);
    expect(board.check(onDay(7), late)).toEqual([]);
    const overnight = { ...edited, start: -30, end: 30 };
    const dispatch = new Dispatch([overnight]);
    expect(dispatch.work('Robin Shaw', 0, DAY)).toEqual([overnight]);
    expect(dispatch.work('Robin Shaw', 30, DAY)).toEqual([]);
  });
  it('searches changes, skips old assignments and non-flight bars, and leaves subsequent days alone', () => {
    const edits = new Map([[edited.id, edited]]);
    const find = (text: string) =>
      seekSegment({ anchor: 0, text, direction: 1 }, false, edits, true);
    expect(find('Robin Shaw')).toMatchObject({ row: 'Robin Shaw', id: 'DX 105' });
    expect(find('MX 01')).toBeNull();
    expect(find('Sam Dale')).toMatchObject({ id: 'DX 612' });
    expect(
      seekSegment(
        { anchor: 0, text: 'Sam Dale', direction: 1, cursor: find('Sam Dale')!.cursor },
        false,
        edits,
        true,
      )?.id,
    ).toBe('1/DX 612');
  });
});
