import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * Grid host container that arranges `ui-dock-panel` children around a primary workspace area.
 *
 * PURPOSE: Lets panels move freely between `left`, `right`, `top`, and `bottom` edges via CSS grid
 * areas without reparenting DOM nodes, preserving internal state, focus, and scroll position.
 * VALUE: Supports arbitrary nesting (a `ui-dock-layout` inside a `ui-dock-panel`) and container-query
 * mobile reflow without overlay or z-index collisions.
 */
@Component({
  selector: 'ui-dock-layout',
  standalone: true,
  templateUrl: './dock-layout.component.html',
  styleUrl: './dock-layout.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.ui-dock-layout--fill]': 'fill()',
    '[class.ui-dock-layout--nested]': 'nested()',
  },
})
export class UiDockLayoutComponent {
  /**
   * Whether the layout expands to fill its parent height (recommended for app shells and nested panes).
   *
   * PURPOSE: Constrains panel height so internal scrolling activates cleanly instead of expanding the page.
   * VALUE: Prevents outer document scroll drift when docked panels hold long lists.
   */
  readonly fill = input(true);

  /**
   * Marks this layout as embedded inside another dock panel for tighter spacing and subtle chrome.
   *
   * PURPOSE: Visually distinguishes inner nested layouts from the outer workspace shell.
   * VALUE: Keeps nested hierarchies immediately legible at both desktop and mobile sizes.
   */
  readonly nested = input(false);
}
