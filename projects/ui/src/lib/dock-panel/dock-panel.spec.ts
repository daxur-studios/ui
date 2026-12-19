import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DOCK_BAR_SIZE,
  DEFAULT_DOCK_SIDE_SIZE,
  DOCK_MOBILE_BREAKPOINT_PX,
  UI_DOCK_EDGES,
  dockEdgeLabel,
  isHorizontalDock,
  nextDockEdge,
} from './dock-panel.types';

describe('dock-panel helpers', () => {
  it('defines canonical dock edge ordering and readable labels', () => {
    expect(UI_DOCK_EDGES).toEqual(['left', 'right', 'top', 'bottom']);
    expect(UI_DOCK_EDGES.map(dockEdgeLabel)).toEqual(['Left', 'Right', 'Top', 'Bottom']);
  });

  it('classifies horizontal versus vertical edges accurately', () => {
    expect(isHorizontalDock('top')).toBe(true);
    expect(isHorizontalDock('bottom')).toBe(true);
    expect(isHorizontalDock('left')).toBe(false);
    expect(isHorizontalDock('right')).toBe(false);
  });

  it('cycles deterministically through left, right, top, bottom, and back to left', () => {
    expect(nextDockEdge('left')).toBe('right');
    expect(nextDockEdge('right')).toBe('top');
    expect(nextDockEdge('top')).toBe('bottom');
    expect(nextDockEdge('bottom')).toBe('left');
  });

  it('exports sensible sizing and breakpoint defaults', () => {
    expect(DEFAULT_DOCK_SIDE_SIZE).toBe('320px');
    expect(DEFAULT_DOCK_BAR_SIZE).toBe('280px');
    expect(DOCK_MOBILE_BREAKPOINT_PX).toBe(640);
  });
});
