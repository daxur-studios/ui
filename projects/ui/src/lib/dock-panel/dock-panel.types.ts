/**
 * Supported viewport or container edges where a `ui-dock-panel` can anchor.
 *
 * PURPOSE: Constrains docking state to the four edges supported by `@daxur-studios/portal-layout`.
 * VALUE: Keeps panel placement, grid area assignment, and handle orientation strictly aligned.
 */
export type UiDockEdge = 'left' | 'right' | 'top' | 'bottom';

/**
 * Mobile presentation mode when the enclosing dock layout narrows below the mobile breakpoint.
 *
 * PURPOSE: Lets consumers choose between a capped sheet panel or full-flow stacked section.
 * VALUE: Preserves readability and workspace access on phone-sized viewports without clipping.
 */
export type UiDockMobileMode = 'sheet' | 'inline';

/**
 * Canonical order of dock edges shown in the panel edge-switcher controls.
 *
 * PURPOSE: Provides one shared, deterministic ordering for UI controls, labels, and tests.
 * VALUE: Prevents edge buttons and keyboard navigation from drifting between views.
 */
export const UI_DOCK_EDGES: readonly UiDockEdge[] = ['left', 'right', 'top', 'bottom'] as const;

/**
 * Default width applied to left/right docked panels when no explicit size is supplied.
 *
 * PURPOSE: Avoids magic widths inside component stylesheets and ensures readable side columns.
 * VALUE: Leaves generous horizontal workspace on 1280px laptops while keeping controls spacious.
 */
export const DEFAULT_DOCK_SIDE_SIZE = '320px';

/**
 * Default height applied to top/bottom docked panels when no explicit size is supplied.
 *
 * PURPOSE: Avoids magic heights inside component stylesheets and constrains horizontal bars.
 * VALUE: Keeps top/bottom docks scrollable without swallowing the primary workspace area.
 */
export const DEFAULT_DOCK_BAR_SIZE = '280px';

/**
 * Container width threshold (in CSS px) below which a dock layout adapts for mobile screens.
 *
 * PURPOSE: Drives consistent mobile reflow in both stylesheets and tests.
 * VALUE: Switches to readable single-column stacking on phones and narrow nested regions.
 */
export const DOCK_MOBILE_BREAKPOINT_PX = 640;

/**
 * Short display label for each dock edge control button.
 *
 * PURPOSE: Keeps button copy concise so all four edge buttons fit inside narrow headers.
 * VALUE: Prevents wrapping or truncation on mobile and inside nested panels.
 */
export function dockEdgeLabel(edge: UiDockEdge): string {
  switch (edge) {
    case 'left':
      return 'Left';
    case 'right':
      return 'Right';
    case 'top':
      return 'Top';
    case 'bottom':
      return 'Bottom';
  }
}

/**
 * Returns whether a dock edge spans horizontally (`top` or `bottom`).
 *
 * PURPOSE: Distinguishes row-oriented bars from column-oriented sidebars in one helper.
 * VALUE: Keeps sizing, overflow, and layout orientation consistent across templates and styles.
 */
export function isHorizontalDock(edge: UiDockEdge): boolean {
  return edge === 'top' || edge === 'bottom';
}

/**
 * Returns the next dock edge in the canonical cycle (`left → right → top → bottom → left`).
 *
 * PURPOSE: Supports predictable keyboard or sequential edge switching.
 * VALUE: Keeps cycling logic pure and unit-testable without DOM dependencies.
 */
export function nextDockEdge(edge: UiDockEdge): UiDockEdge {
  const index = UI_DOCK_EDGES.indexOf(edge);
  const nextIndex = (index + 1) % UI_DOCK_EDGES.length;
  return UI_DOCK_EDGES[nextIndex];
}
