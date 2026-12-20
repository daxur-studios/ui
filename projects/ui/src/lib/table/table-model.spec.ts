import { describe, it, expect } from 'vitest';
import { nextSort, projectRows, type UiColumn } from './table-model';

const rows = [
  { name: 'Blue 12', score: 12 },
  { name: 'Blue 2', score: 12 },
  { name: 'Gold', score: 2 },
];
const columns: UiColumn<(typeof rows)[number]>[] = [
  { key: 'name', title: 'Name', value: (r) => r.name },
  { key: 'score', title: 'Score', value: (r) => r.score },
];

describe('table projection', () => {
  it('uses source order and identity when no transform applies', () => {
    expect(projectRows(rows, columns, ' ', new Map(), [])).toBe(rows);
  });
  it('combines every field search and per-column filters case insensitively', () => {
    expect(projectRows(rows, columns, '12', new Map([['name', 'BLUE 2']]), [])).toEqual([rows[1]]);
    expect(projectRows(rows, columns, 'Gold', new Map([['score', '12']]), [])).toEqual([]);
  });
  it('sorts numbers and text naturally without changing the source', () => {
    const order = nextSort(nextSort([], 'score', false), 'name', true);
    expect(projectRows(rows, columns, '', new Map(), order)).toEqual([rows[2], rows[1], rows[0]]);
    expect(rows[0].name).toBe('Blue 12');
    const reverse = nextSort(order, 'score', true);
    expect(projectRows(rows, columns, '', new Map(), reverse)).toEqual([rows[1], rows[0], rows[2]]);
    expect(nextSort(reverse, 'score', true)).toEqual([{ key: 'name', descending: false }]);
  });
});
