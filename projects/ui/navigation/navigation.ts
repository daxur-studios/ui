import { NgTemplateOutlet } from '@angular/common';
import {
  Component,
  computed,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  TemplateRef,
  viewChild,
  ChangeDetectionStrategy,
} from '@angular/core';
import { UiSidebar } from './sidebar';

/** Stable IDs let applications reflect a router, restore deep links and customize the icon column. */
export interface UiDestination {
  id: string;
  label: string;
  href?: string;
  image?: string;
  icon?: string;
  badge?: string;
  detail?: string;
  panel?: TemplateRef<{ $implicit: UiDestination }>;
  children?: readonly UiDestination[];
  separatorBefore?: boolean;
}

/** Find one path on route changes instead of traversing the tree for every row. */
function pathTo(nodes: readonly UiDestination[], id: string): UiDestination[] {
  for (const node of nodes) {
    if (node.id === id) return [node];
    if (node.children) {
      const tail = pathTo(node.children, id);
      if (tail.length) return [node, ...tail];
    }
  }
  return [];
}

/** Native links and disclosure buttons, with a single-level view for narrow drawers. */
@Component({
  selector: 'ui-navigation',
  imports: [NgTemplateOutlet],
  templateUrl: './navigation.html',
  styleUrl: './navigation.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  host: { '[class.rail]': 'rail()' },
})
export class UiNavigation {
  readonly items = input.required<readonly UiDestination[]>();
  readonly current = input('');
  readonly label = input('Main');
  readonly backLabel = input('Back');
  readonly icon = input<TemplateRef<{ $implicit: UiDestination }>>();
  readonly layout = input<'auto' | 'inline' | 'drill'>('auto');
  readonly selected = output<{ item: UiDestination; event: MouseEvent }>();
  private readonly panel = inject(UiSidebar, { optional: true });
  protected readonly rail = computed(() => this.panel?.rail() ?? false);
  protected readonly drill = computed<boolean>(
    () =>
      !this.rail() &&
      (!!this.stack().at(-1)?.panel ||
        this.layout() === 'drill' ||
        (this.layout() === 'auto' && !!this.panel?.overlay())),
  );
  protected readonly path = computed(() => pathTo(this.items(), this.current()));
  protected readonly ancestors = computed(
    () =>
      new Set(
        this.path()
          .slice(0, -1)
          .map((item) => item.id),
      ),
  );
  protected readonly expanded = linkedSignal(() => new Set(this.ancestors()));
  protected readonly stack = linkedSignal(() => this.path().slice(0, -1));
  protected readonly level = computed(() => (this.drill() ? this.stack().at(-1) : undefined));
  protected readonly broken = signal(new Set<string>());
  private readonly root = viewChild.required<ElementRef<HTMLElement>>('root');
  private readonly positions = new Map<string | undefined, number>();
  protected failed(src: string) {
    this.broken.update((set) => new Set(set).add(src));
  }
  protected toggle(item: UiDestination) {
    if (this.rail()) {
      this.panel?.show();
      if (item.panel) this.stack.set([item]);
      else this.expanded.update((set) => new Set(set).add(item.id));
      this.focusAfterChange(item.panel ? undefined : item.id);
    } else if (this.drill() || item.panel) {
      this.remember();
      if (this.drill()) this.stack.update((old) => [...old, item]);
      else this.stack.set(pathTo(this.items(), item.id));
      this.focusAfterChange();
    } else {
      const next = new Set(this.expanded());
      if (next.has(item.id)) next.delete(item.id);
      else next.add(item.id);
      this.expanded.set(next);
    }
  }
  protected back() {
    const child = this.level();
    this.remember();
    this.stack.update((old) => old.slice(0, -1));
    this.focusAfterChange(child?.id);
  }
  private remember() {
    this.positions.set(this.level()?.id, this.root().nativeElement.parentElement!.scrollTop);
  }
  private focusAfterChange(id?: string) {
    const root = this.root().nativeElement;
    requestAnimationFrame(() => {
      if (!root.isConnected) return;
      const selector = id ? '[data-group="' + CSS.escape(id) + '"]' : '.back';
      if (this.drill()) root.parentElement!.scrollTop = this.positions.get(this.level()?.id) ?? 0;
      root.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
    });
  }
}
