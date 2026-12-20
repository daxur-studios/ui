import { describe, it, expect } from 'vitest';
import { overflowIndices } from '../navigation/fit';

/** A text input, equal-priority commands and a preferred primary action. */
const items = [
  { size: 170, priority: 1, essential: false },
  { size: 60, priority: 0, essential: false },
  { size: 90, priority: 0, essential: false },
  { size: 80, priority: 0, essential: true },
];
describe('variable sized tools', () => {
  it('fits exactly without charging for an unused launcher', () =>
    expect([...overflowIndices(items, 424, 8, 32)]).toEqual([]));
  it('breaks priority ties from the end', () =>
    expect([...overflowIndices(items, 423, 8, 32)]).toEqual([2]));
  it('budgets the launcher and gaps', () => {
    expect([...overflowIndices(items, 366, 8, 32)]).toEqual([2]);
    expect([...overflowIndices(items, 365, 8, 32)]).toEqual([2, 1]);
  });
  it('compacts before measuring essential tools', () =>
    expect([...overflowIndices(items, 600, 8, 32, true)]).toEqual([0, 1, 2]));
  it('keeps the launcher when even the primary action cannot fit', () =>
    expect(overflowIndices(items, 119, 8, 32).size).toBe(4));
  it('accepts an empty toolbar', () => expect(overflowIndices([], 0, 8, 32).size).toBe(0));
});
