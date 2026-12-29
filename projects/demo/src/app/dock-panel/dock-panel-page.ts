import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import {
  UiDockEdge,
  UiDockLayoutComponent,
  UiDockPanelComponent,
} from '@daxur-studios/ui';

interface DemoItem {
  readonly id: number;
  readonly title: string;
  readonly detail: string;
}

/**
 * Total synthetic rows rendered inside the dockable panel to prove contained internal scrolling.
 *
 * PURPOSE: Ensures the panel always overflows vertically on both desktop and mobile viewports.
 * VALUE: Demonstrates smooth scrolling without shifting outer workspace or document scroll offsets.
 */
const DEMO_ITEM_COUNT = 28;

/**
 * Interactive demo page showcasing `ui-dock-layout` and `ui-dock-panel` on desktop and mobile.
 *
 * PURPOSE: Exercises left/right/top/bottom docking, nested panels, internal scroll containment,
 * collapse/expand with Escape, and `@daxur-studios/portal-layout` reservation tracking.
 * VALUE: Serves both Playwright verification and the narrated Stop Motion UI walkthrough video.
 */
@Component({
  selector: 'app-dock-panel-page',
  standalone: true,
  imports: [UiDockLayoutComponent, UiDockPanelComponent],
  templateUrl: './dock-panel-page.html',
  styleUrl: './dock-panel-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DockPanelPage {
  readonly outerDock = signal<UiDockEdge>('left');
  readonly outerExpanded = signal(true);
  readonly innerDock = signal<UiDockEdge>('bottom');
  readonly innerExpanded = signal(true);
  readonly panelScrollTop = signal(0);
  readonly pageScrollTop = signal(0);
  readonly stateCounter = signal(0);
  readonly mobilePreview = signal(false);

  readonly items: readonly DemoItem[] = Array.from({ length: DEMO_ITEM_COUNT }, (_, index) => ({
    id: index + 1,
    title: `Activity ${String(index + 1).padStart(2, '0')}`,
    detail: index % 3 === 0 ? 'Layer synced with portal registry' : 'Contained inside panel scroll region',
  }));

  incrementCounter(): void {
    this.stateCounter.update((count) => count + 1);
  }

  toggleMobilePreview(): void {
    this.mobilePreview.update((mobile) => !mobile);
  }

  scrollLogDown(scrollBox: HTMLElement): void {
    const nextTop = scrollBox.scrollTop > 200 ? 0 : 480;
    scrollBox.scrollTop = nextTop;
    this.panelScrollTop.set(Math.round(scrollBox.scrollTop));
  }

  onPanelScroll(event: Event): void {
    const target = event.target as HTMLElement | null;
    if (!target) return;
    this.panelScrollTop.set(Math.round(target.scrollTop));
  }

  onOuterScroll(event: Event): void {
    const target = event.target as HTMLElement | null;
    if (!target) return;
    this.pageScrollTop.set(Math.round(target.scrollTop));
  }
}
