/** Cells keep their original numeric types for sorting even with custom displays. */
export type UiTableValue = string | number | boolean | null | undefined;

/** One data field. A stable key preserves column settings across refreshed input arrays. */
export interface UiColumn<T> {
  key: string;
  title: string;
  value: (row: T) => UiTableValue;
  sortValue?: (row: T) => UiTableValue;
  sortable?: boolean;
  filterable?: boolean;
  width?: number;
  pin?: 'left' | 'right' | '';
}

/** Ordered sort criteria. The first column breaks ties before later criteria. */
export interface UiSort {
  key: string;
  descending: boolean;
}

/** Consumer receives a proposal and retains authority over the actual data order. */
export interface UiRowMove<T> {
  row: T;
  previousIndex: number;
  currentIndex: number;
}

/** Click cycles ascending, descending and unsorted. Shift preserves earlier sort keys. */
export function nextSort(order: readonly UiSort[], key: string, multiple: boolean): UiSort[] {
  const current = order.find((s) => s.key === key);
  const rest = multiple ? order.filter((s) => s.key !== key) : [];
  if (current?.descending) return rest;
  const entry = { key, descending: !!current };
  if (current && multiple) return order.map((s) => (s === current ? entry : s));
  return [...rest, entry];
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
const normal = (value: UiTableValue) =>
  String(value ?? '')
    .trim()
    .toLocaleLowerCase();

/** Search the full data model, including hidden columns, and never sort source rows in place. */
export function projectRows<T>(
  rows: readonly T[],
  columns: readonly UiColumn<T>[],
  query: string,
  filters: ReadonlyMap<string, string>,
  order: readonly UiSort[],
): readonly T[] {
  const term = normal(query);
  const tests = columns.filter((c) => c.filterable !== false && normal(filters.get(c.key)));
  const criteria = order.flatMap((s) => {
    const col = columns.find((c) => c.key === s.key && c.sortable !== false);
    return col ? [{ read: col.sortValue ?? col.value, direction: s.descending ? -1 : 1 }] : [];
  });
  if (!term && !tests.length && !criteria.length) return rows;
  const result = rows.filter(
    (row) =>
      (!term || columns.some((c) => normal(c.value(row)).includes(term))) &&
      tests.every((c) => normal(c.value(row)).includes(normal(filters.get(c.key)))),
  );
  if (!criteria.length) return result;
  return result.sort((a, b) => {
    for (const { read, direction } of criteria) {
      const x = read(a),
        y = read(b);
      const delta =
        typeof x === 'number' && typeof y === 'number'
          ? x - y
          : collator.compare(normal(x), normal(y));
      if (delta) return delta * direction;
    }
    return 0;
  });
}
