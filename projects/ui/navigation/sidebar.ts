import {
  afterRenderEffect,
  afterNextRender,
  booleanAttribute,
  Component,
  ChangeDetectorRef,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  model,
  signal,
  viewChild,
  ChangeDetectionStrategy,
} from '@angular/core';
import {
  PortalOutletComponent,
  PortalReservationDirective,
  PortalWidgetSlotDirective,
} from '@daxur-studios/portal-layout';

/** Below this container width a rail would compete with phone content. */
const DRAWER_WIDTH = 600;
/** Default space for a full panel and usable working area. */
const EXPANDED_WIDTH = 960;
/** Keyboard sizing is coarser than pointer sizing. */
const WIDTH_STEP = 16;
/** Default body width, in CSS pixels. */
const PANEL_WIDTH = 264;
/** Keep an open panel usable even with a long label. */
const MIN_WIDTH = 208;
/** Prevent the drag handle from swallowing the workspace. */
const MAX_WIDTH = 480;

/** A physical or logical side panel. Responsive overrides never rewrite desktop preferences. */
@Component({
  selector: 'ui-sidebar',
  imports: [PortalOutletComponent, PortalWidgetSlotDirective, PortalReservationDirective],
  templateUrl: './sidebar.html',
  styleUrl: './sidebar.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  host: {
    '[class.end]': "edge()==='end'",
    '[class.right]': "edge()==='right'",
    '[class.left]': "edge()==='left'",
    '[class.rail]': 'rail()',
    '[class.detached]': 'overlay()',
    '[class.closed]': 'hidden()',
    '[style.--_width.px]': 'size()',
    '[attr.data-state]': "hidden()?'closed':rail()?'rail':overlay()?'overlay':'expanded'",
  },
})
export class UiSidebar {
  readonly label = input('Navigation');
  readonly area = input('sidebar');
  readonly edge = input<'start' | 'end' | 'left' | 'right'>('start');
  readonly mode = input<'auto' | 'overlay' | 'push'>('auto');
  readonly collapsed = input<'rail' | 'hidden'>('rail');
  readonly drawerBelow = input(DRAWER_WIDTH);
  readonly railBelow = input(EXPANDED_WIDTH);
  readonly expanded = model(true);
  readonly width = model(PANEL_WIDTH);
  readonly resizable = input(false, { transform: booleanAttribute });
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('panel');
  private readonly available = signal(Infinity);
  private readonly temporary = signal(false);
  private readonly narrow = computed(
    () => this.mode() === 'auto' && this.available() < this.railBelow(),
  );
  readonly overlay = computed(
    () => this.mode() === 'overlay' || (this.narrow() && this.available() < this.drawerBelow()),
  );
  readonly open = computed(() =>
    this.narrow() || this.overlay() ? this.temporary() : this.expanded(),
  );
  readonly rail = computed(() => !this.open() && !this.overlay() && this.collapsed() === 'rail');
  readonly hidden = computed(() => !this.open() && !this.rail());
  readonly size = computed(() => Math.min(this.maximum(), Math.max(MIN_WIDTH, this.width())));
  protected readonly minimum = MIN_WIDTH;
  protected readonly maximum = computed(() => Math.min(MAX_WIDTH, this.available()));
  private drag?: { x: number; width: number };
  private opener?: HTMLElement;
  private scrollPosition = 0;
  private readonly body = viewChild.required<ElementRef<HTMLElement>>('scroller');
  constructor() {
    const destroy = inject(DestroyRef);
    const view = inject(ChangeDetectorRef);
    afterNextRender(() => {
      const container = this.host.parentElement!;
      const measure = () => {
        const previous = this.overlay(),
          narrow = this.narrow();
        this.available.set(container.clientWidth);
        if (previous !== this.overlay() || narrow !== this.narrow()) {
          if (!previous && !narrow && this.expanded())
            this.scrollPosition = this.body().nativeElement.scrollTop;
          this.temporary.set(false);
        }
      };
      measure();
      // Resolve the panel width before sibling toolbars decide whether to evict focused controls.
      const observer = new ResizeObserver(() => {
        measure();
        view.detectChanges();
      });
      observer.observe(container);
      destroy.onDestroy(() => observer.disconnect());
    });
    afterRenderEffect(() => {
      const panel = this.dialog().nativeElement;
      const rail = this.rail();
      const visible = !this.hidden(),
        modal = this.overlay() && visible;
      if (panel.open && (!visible || panel.matches(':modal') !== modal)) panel.close();

      if (visible && !panel.open) {
        if (modal) panel.showModal();
        else panel.setAttribute('open', '');
      }
      if (visible && !rail) this.body().nativeElement.scrollTop = this.scrollPosition;
    });
  }
  /** Expand temporarily on small containers. Save only explicit desktop choices. */
  show() {
    if (this.open()) return;
    if (document.activeElement instanceof HTMLElement) this.opener = document.activeElement;
    if (this.narrow() || this.overlay()) this.temporary.set(true);
    else this.expanded.set(true);
  }
  close() {
    this.scrollPosition = this.body().nativeElement.scrollTop;
    if (this.narrow() || this.overlay()) this.temporary.set(false);
    else this.expanded.set(false);
    if (this.hidden()) {
      this.dialog().nativeElement.close();
      this.opener?.focus();
    }
  }
  toggle() {
    if (this.open()) this.close();
    else this.show();
  }
  protected backdrop(event: MouseEvent) {
    if (!this.overlay() || event.target !== this.dialog().nativeElement) return;
    const rect = this.dialog().nativeElement.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right) this.close();
  }
  private direction() {
    const rtl = getComputedStyle(this.host).direction === 'rtl';
    return this.edge() === 'right' ||
      (this.edge() === 'end' && !rtl) ||
      (this.edge() === 'start' && rtl)
      ? -1
      : 1;
  }
  protected begin(event: PointerEvent) {
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.drag = { x: event.clientX, width: this.size() };
  }
  protected resize(event: PointerEvent) {
    if (this.drag) this.setSize(this.drag.width + (event.clientX - this.drag.x) * this.direction());
  }
  protected stop() {
    this.drag = undefined;
  }
  protected adjust(event: KeyboardEvent) {
    if (event.key === 'Home') this.setSize(MIN_WIDTH);
    else if (event.key === 'End') this.setSize(this.maximum());
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight')
      this.setSize(
        this.size() + this.direction() * WIDTH_STEP * (event.key === 'ArrowLeft' ? -1 : 1),
      );
    else return;
    event.preventDefault();
  }
  protected reset() {
    this.setSize(PANEL_WIDTH);
  }
  private setSize(width: number) {
    this.width.set(Math.min(this.maximum(), Math.max(MIN_WIDTH, width)));
  }
}
