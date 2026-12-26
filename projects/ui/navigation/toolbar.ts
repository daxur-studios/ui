import {
  afterRenderEffect,
  Component,
  contentChildren,
  ElementRef,
  inject,
  input,
  viewChild,
  booleanAttribute,
  ChangeDetectionStrategy,
} from '@angular/core';
import { PortalOutletComponent } from '@daxur-studios/portal-layout';
import { overflowIndices } from './fit';

/** One live control or inseparable group. Keep intrinsic size available even in closed overflow. */
@Component({
  selector: 'ui-tool',
  templateUrl: './tool.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './tool.scss',
})
export class UiTool {
  readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  readonly priority = input(0);
  readonly essential = input(false, { transform: booleanAttribute });
}

/** A toolbar that fits projected HTML to its container without duplicating live controls. */
@Component({
  selector: 'ui-toolbar',
  imports: [PortalOutletComponent],
  templateUrl: './toolbar.html',
  styleUrl: './toolbar.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  host: {
    '[attr.data-overflow]': 'overflow()',
    '[class.vertical]': 'vertical()',
    '[class.bottom]': "edge()==='bottom'",
    '[class.float]': "display()==='floating'",
    '[class.overlay]': "mode()==='overlay'",
  },
})
export class UiToolbar {
  readonly label = input('Actions');
  readonly moreLabel = input('More');
  readonly area = input<string>();
  readonly overflow = input<'more' | 'wrap' | 'scroll'>('more');
  readonly display = input<'full' | 'compact' | 'floating'>('full');
  readonly mode = input<'push' | 'overlay'>('push');
  readonly edge = input<'top' | 'bottom'>('top');
  readonly vertical = input(false, { transform: booleanAttribute });
  private readonly tools = contentChildren(UiTool);
  private readonly row = viewChild.required<ElementRef<HTMLElement>>('row');
  private readonly more = viewChild.required<ElementRef<HTMLButtonElement>>('more');
  private readonly popup = viewChild.required<ElementRef<HTMLElement>>('popup');

  constructor() {
    afterRenderEffect((cleanup) => {
      const row = this.row().nativeElement,
        more = this.more().nativeElement,
        popup = this.popup().nativeElement;
      more.popoverTargetElement = popup;
      const items = this.tools().map((item) => ({
        el: item.element,
        priority: item.priority(),
        essential: item.essential(),
      }));
      const vertical = this.vertical(),
        mode = this.display(),
        fit = this.overflow() === 'more' || mode !== 'full';
      this.edge();
      let displaced: HTMLElement | undefined;
      const measure = () => {
        const style = getComputedStyle(row);
        const gap = parseFloat(vertical ? style.rowGap : style.columnGap) || 0;
        const extent = (el: HTMLElement) =>
          vertical ? el.getBoundingClientRect().height : el.getBoundingClientRect().width;
        const sizes = items.map((item) => ({ ...item, size: extent(item.el) }));
        const hidden = fit
          ? overflowIndices(
              sizes,
              mode === 'floating' ? 0 : extent(row),
              gap,
              extent(more),
              mode === 'compact',
            )
          : new Set<number>();
        const focused = document.activeElement;
        const opened = popup.matches(':popover-open');
        let inline: Element | null = more,
          overflow: Element | null = null;
        for (let i = items.length - 1; i >= 0; i--) {
          const el = items[i].el;
          const outside = hidden.has(i),
            parent = outside ? popup : row,
            before = outside ? overflow : inline;
          if (el.parentElement !== parent || el.nextElementSibling !== before) {
            if ('moveBefore' in parent && typeof parent.moveBefore === 'function')
              parent.moveBefore(el, before);
            else (parent as HTMLElement).insertBefore(el, before);
          }
          if (outside) overflow = el;
          else inline = el;
        }
        more.classList.toggle('unused', !hidden.size);
        if (!hidden.size && opened) popup.hidePopover();
        if (focused instanceof HTMLElement) {
          if (!opened && popup.contains(focused)) {
            displaced = focused;
            more.focus({ preventScroll: true });
          } else if (focused === more && displaced && row.contains(displaced)) {
            displaced.focus({ preventScroll: true });
            displaced = undefined;
          } else if (opened && popup.contains(focused) && document.activeElement !== focused)
            focused.focus();
          else if (focused === more && !hidden.size) this.controls(row)[0]?.focus();
          else if (row.contains(focused) && document.activeElement !== focused) focused.focus();
        }
        if (opened && hidden.size) this.position();
      };
      const observer = new ResizeObserver(measure);
      for (const el of [row, more, ...items.map((item) => item.el)]) observer.observe(el);
      measure();
      cleanup(() => observer.disconnect());
    });
  }
  private controls(container: HTMLElement) {
    return Array.from(
      container.querySelectorAll<HTMLElement>(
        'button:enabled,a[href],input:enabled,select:enabled,textarea:enabled,[tabindex="0"]',
      ),
    ).filter((el) => el.checkVisibility({ visibilityProperty: true }));
  }
  protected position() {
    const popup = this.popup().nativeElement,
      anchor = this.more().nativeElement.getBoundingClientRect();
    const { width, height } = popup.getBoundingClientRect();
    const left = getComputedStyle(popup).direction === 'rtl' ? anchor.left : anchor.right - width;
    popup.style.left =
      Math.max(0, Math.min(left, document.documentElement.clientWidth - width)) + 'px';
    popup.style.top =
      Math.max(
        0,
        Math.min(
          anchor.bottom + height <= innerHeight ? anchor.bottom : anchor.top - height,
          innerHeight - height,
        ),
      ) + 'px';
  }
  protected toggle() {
    const popup = this.popup().nativeElement;
    if (popup.matches(':popover-open')) {
      this.dismiss();
      return;
    }
    popup.showPopover();
    this.position();
    this.controls(popup)[0]?.focus();
  }
  protected dismiss() {
    this.popup().nativeElement.hidePopover();
    this.more().nativeElement.focus();
  }
  protected sync() {
    const popup = this.popup().nativeElement;
    this.more().nativeElement.setAttribute('aria-expanded', String(popup.matches(':popover-open')));
  }
  protected activate(event: MouseEvent) {
    const action = (event.target as Element).closest('button,a');
    if (action && !action.closest('[data-keep-open]')) this.dismiss();
  }
  protected navigate(event: KeyboardEvent) {
    const row = this.row().nativeElement;
    const controls = this.controls(row),
      index = controls.indexOf(event.target as HTMLElement);
    if (index < 0 || (event.target as Element).matches('input,textarea,select,[contenteditable]'))
      return;
    const next = this.vertical()
      ? 'ArrowDown'
      : getComputedStyle(row).direction === 'rtl'
        ? 'ArrowLeft'
        : 'ArrowRight';
    const previous = this.vertical()
      ? 'ArrowUp'
      : next === 'ArrowLeft'
        ? 'ArrowRight'
        : 'ArrowLeft';
    if (event.key !== next && event.key !== previous) return;
    event.preventDefault();
    controls[(index + (event.key === next ? 1 : -1) + controls.length) % controls.length].focus();
  }
}
