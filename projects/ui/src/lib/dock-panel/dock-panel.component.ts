import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
  viewChild,
} from '@angular/core';
import {
  PortalHandleStyle,
  PortalPanelComponent,
} from '@daxur-studios/portal-layout';
import {
  DEFAULT_DOCK_BAR_SIZE,
  DEFAULT_DOCK_SIDE_SIZE,
  UI_DOCK_EDGES,
  UiDockEdge,
  UiDockMobileMode,
  dockEdgeLabel,
  isHorizontalDock,
  nextDockEdge,
} from './dock-panel.types';

/**
 * Reusable dockable panel built on `@daxur-studios/portal-layout`.
 *
 * PURPOSE: Combines edge docking (`left`, `right`, `top`, `bottom`), accessible collapse/expand
 * disclosure, innermost-first `Escape` handling, reservation tracking, nesting support, and
 * contained internal scrolling in one token-themed component.
 * VALUE: Prevents overlay/z-index/portal collisions and outer scroll drift across desktop and
 * mobile viewports while preserving projected state across dock moves.
 */
@Component({
  selector: 'ui-dock-panel',
  standalone: true,
  imports: [PortalPanelComponent],
  templateUrl: './dock-panel.component.html',
  styleUrl: './dock-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[attr.data-dock]': 'dock()',
    '[attr.data-expanded]': 'expanded()',
    '[attr.data-mobile-mode]': 'mobileMode()',
    '[attr.data-orientation]': 'orientation()',
    '[style.--_ui-dock-size]': 'resolvedSize()',
  },
})
export class UiDockPanelComponent {
  /**
   * Unique identifier forwarded to `portalPanel` for ARIA wiring and layout reservation tracking.
   *
   * PURPOSE: Guarantees stable DOM and accessibility linkage across dock transitions and nesting.
   * VALUE: Allows `PortalReservations` and tests to distinguish sibling and nested panels cleanly.
   */
  readonly panelId = input.required<string>();

  /**
   * Optional region label recorded by `PortalReservations` (defaults to `panelId`).
   *
   * PURPOSE: Lets consumers provide structural names independent of dynamic view IDs.
   * VALUE: Keeps layout overlap diagnostics readable without exposing user data.
   */
  readonly region = input<string>();

  /**
   * Active edge where the panel docks within its enclosing `ui-dock-layout`.
   *
   * PURPOSE: Enables two-way binding (`[(dock)]`) so hosts and built-in controls stay synchronized.
   * VALUE: Moving between `left`, `right`, `top`, and `bottom` updates layout without tearing down content.
   */
  readonly dock = model<UiDockEdge>('left');

  /**
   * Expanded/collapsed state delegated to the underlying `PortalPanelComponent`.
   *
   * PURPOSE: Exposes two-way disclosure control while preserving portal focus restoration and Escape behavior.
   * VALUE: Collapsing frees workspace area immediately without destroying projected controls or scroll state.
   */
  readonly expanded = model(true);

  /**
   * Heading displayed inside the panel header bar.
   *
   * PURPOSE: Identifies the panel role clearly in expanded desktop, nested, and mobile layouts.
   * VALUE: Doubles as the fallback disclosure label when `handleLabel` is omitted.
   */
  readonly heading = input('Panel');

  /**
   * Optional accessible label for the collapse/expand `portalHandle` button.
   *
   * PURPOSE: Gives screen readers and tests explicit action naming for disclosure.
   * VALUE: Falls back cleanly to `Toggle <heading>` so no panel ships unlabeled.
   */
  readonly handleLabel = input<string>();

  /**
   * Visual preset passed through to `PortalPanelComponent`'s native disclosure handle.
   *
   * PURPOSE: Lets hosts align handle chrome with existing portal-layout conventions.
   * VALUE: Reuses accessible native button behavior across `button`, `pill`, and `icon` variants.
   */
  readonly handleStyle = input<PortalHandleStyle>('button');

  /**
   * Compact presentation for nested or dense tool panels.
   *
   * PURPOSE: Reduces header and handle footprint inside constrained secondary containers.
   * VALUE: Preserves maximum scrollable area when panels are nested.
   */
  readonly compact = input(false);

  /**
   * Optional CSS length overriding the default width (left/right) or height (top/bottom).
   *
   * PURPOSE: Lets hosts tune panel proportions per workspace without duplicating layout CSS.
   * VALUE: Keeps defaults centralized via `DEFAULT_DOCK_SIDE_SIZE` and `DEFAULT_DOCK_BAR_SIZE`.
   */
  readonly size = input<string>();

  /**
   * Whether the built-in `Left / Right / Top / Bottom` edge-switcher buttons render in the header.
   *
   * PURPOSE: Provides immediate out-of-the-box docking controls with accessible pressed states.
   * VALUE: Hosts can disable it when supplying custom shell-level placement controls.
   */
  readonly showDockControls = input(true);

  /**
   * Behavior when the enclosing `ui-dock-layout` narrows below the mobile breakpoint.
   *
   * PURPOSE: Lets hosts pick a height-capped sheet (`sheet`) or natural stacked block (`inline`).
   * VALUE: Keeps both panel controls and workspace content visible on phone viewports.
   */
  readonly mobileMode = input<UiDockMobileMode>('sheet');

  protected readonly edges = UI_DOCK_EDGES;
  protected readonly edgeLabel = dockEdgeLabel;
  protected readonly orientation = computed(() =>
    isHorizontalDock(this.dock()) ? 'horizontal' : 'vertical',
  );
  protected readonly resolvedHandleLabel = computed(
    () => this.handleLabel() ?? `Toggle ${this.heading()}`,
  );
  protected readonly resolvedSize = computed(
    () =>
      this.size() ??
      (isHorizontalDock(this.dock()) ? DEFAULT_DOCK_BAR_SIZE : DEFAULT_DOCK_SIDE_SIZE),
  );

  private readonly portalPanel = viewChild<PortalPanelComponent>('portalPanel');

  /**
   * Moves the panel to the specified dock edge.
   *
   * PURPOSE: Single mutation entry point for header buttons and programmatic callers.
   * VALUE: Avoids redundant state updates when the requested edge is already active.
   */
  setDock(edge: UiDockEdge): void {
    if (this.dock() === edge) return;
    this.dock.set(edge);
  }

  /**
   * Advances the panel to the next dock edge (`left → right → top → bottom → left`).
   *
   * PURPOSE: Enables concise single-action cycling in tight toolbars or keyboard shortcuts.
   * VALUE: Delegates edge order to `nextDockEdge` so behavior matches unit tests.
   */
  cycleDock(): void {
    this.dock.set(nextDockEdge(this.dock()));
  }

  /**
   * Toggles the panel open or closed via the underlying `PortalPanelComponent`.
   *
   * PURPOSE: Routes programmatic toggles through portal-layout's single source of truth.
   * VALUE: Keeps ARIA attributes, reservations, and focus restoration strictly in sync.
   */
  toggle(): void {
    const portal = this.portalPanel();
    if (portal) {
      portal.toggle();
      return;
    }
    this.expanded.update((open) => !open);
  }

  /**
   * Collapses the panel and restores focus to its disclosure handle via `PortalPanelComponent`.
   *
   * PURPOSE: Ensures keyboard users never lose focus when closing from within a panel.
   * VALUE: Mirrors Escape dismissal behavior cleanly.
   */
  close(): void {
    const portal = this.portalPanel();
    if (portal) {
      portal.close();
      return;
    }
    this.expanded.set(false);
  }
}
