import { describe, expect, it } from 'vitest';
import { timelineCapacity } from './capacity';

const span = (start: number, end: number) => ({ start, end });
describe('timelineCapacity', () => {
  it('clips a midnight crossing on both sides and ignores touching intervals and points', () => {
    const night = [span(1430, 1455), span(1440, 1440), span(1458, 1458)];
    expect(timelineCapacity(span(0, 1440), night).booked).toBe(10);
    expect(timelineCapacity(span(1440, 1460), night)).toMatchObject({
      booked: 15,
      free: 5,
      gaps: [span(1455, 1460)],
    });
    expect(timelineCapacity(span(1455, 1460), night).free).toBe(5);
  });
  it('distinguishes total spare minutes from one continuous gap and resolves ties to the earliest', () => {
    expect(
      timelineCapacity(span(480, 600), [span(555, 635), span(410, 490)], [span(500, 545)]),
    ).toEqual({
      booked: 55,
      closed: 45,
      overlap: 0,
      free: 20,
      gaps: [span(490, 500), span(545, 555)],
      longest: span(490, 500),
    });
  });
  it('counts nested and simultaneous conflicts once and merges closures', () => {
    expect(
      timelineCapacity(
        span(0, 60),
        [span(-2, 30), span(5, 15), span(7, 8), span(30, 40)],
        [span(10, 20), span(19, 35), span(40, 60)],
      ),
    ).toEqual({
      booked: 15,
      closed: 45,
      free: 0,
      overlap: 30,
      gaps: [],
      longest: null,
    });
    expect(timelineCapacity(span(0, 60), [], [span(0, 50), span(40, 60)]).overlap).toBe(0);
  });
  it('handles empty lanes, negative coordinates and fractional units', () => {
    expect(timelineCapacity(span(-2, 2), []).longest).toEqual(span(-2, 2));
    expect(timelineCapacity(span(-2, 2), [span(-1.5, 1)]).booked).toBe(2.5);
  });
  it('rejects unusable intervals instead of inventing capacity', () => {
    for (const invalid of [span(1, 0), span(NaN, 1), span(0, Infinity)]) {
      expect(() => timelineCapacity(invalid, [])).toThrow(RangeError);
      expect(() => timelineCapacity(span(0, 1), [invalid])).toThrow(RangeError);
    }
    expect(() => timelineCapacity(span(0, 0), [])).toThrow(RangeError);
  });
});
