/** Natural, unshrunk extent of one indivisible group, in CSS pixels. */
export interface ToolSize {
  size: number;
  priority: number;
  essential: boolean;
}
/** Keep source order and reserve the launcher only when overflow is necessary. */
export function overflowIndices(
  items: readonly ToolSize[],
  space: number,
  gap: number,
  trigger: number,
  compact = false,
): Set<number> {
  const hidden = new Set<number>();
  let used = items.reduce((sum, item) => sum + item.size, 0) + Math.max(0, items.length - 1) * gap;
  if (compact)
    items.forEach((item, i) => {
      if (!item.essential) hidden.add(i);
    });
  if (!hidden.size && used <= space) return hidden;
  used += trigger + gap;
  for (const index of hidden) used -= items[index].size + gap;
  const eviction = items
    .map((item, i) => ({ ...item, i }))
    .sort(
      (a, b) => Number(a.essential) - Number(b.essential) || a.priority - b.priority || b.i - a.i,
    );
  for (const item of eviction) {
    if (used <= space) break;
    if (hidden.has(item.i)) continue;
    hidden.add(item.i);
    used -= item.size + gap;
  }
  return hidden;
}
