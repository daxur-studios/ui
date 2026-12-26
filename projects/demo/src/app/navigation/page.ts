import {
  TemplateRef,
  Component,
  computed,
  inject,
  signal,
  viewChild,
  ElementRef,
  ChangeDetectionStrategy,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { PortalTargetDirective, PortalFlowWidgetDirective } from '@daxur-studios/portal-layout';
import {
  UiNavigationShell,
  UiSidebar,
  UiNavigation,
  UiTool,
  UiToolbar,
  UiDestination,
} from '@daxur-studios/ui/navigation';

/** Synthetic release data keeps filtering and export independent of a backend. */
const HISTORY = [
  ['2.8.0', 'Shared workspaces', '12 Dec', 'Live', 'ME'],
  ['2.7.2', 'Search refinements', '29 Nov', 'Live', 'JL'],
  ['2.7.1', 'Faster sync', '20 Nov', 'Live', 'AK'],
  ['2.7.0', 'Custom views', '08 Nov', 'Live', 'ME'],
  ['2.6.0', 'Project templates', '18 Oct', 'Archived', 'JL'],
  ['2.5.0', 'Activity feed', '02 Oct', 'Archived', 'AK'],
];

/** Single-stroke glyphs exercise the custom icon template at all depths. */
const GLYPHS: Record<string, string> = {
  menu: 'M3 4h18v16H3zM9 4v16',
  home: 'M3 10l9-7 9 7v11h-7v-7h-4v7H3z',
  inbox: 'M3 14l3-10h12l3 10v6H3zM3 14h5l2 3h4l2-3h5',
  folder: 'M3 6q0-2 2-2h5l2 3h8q1 0 1 2v10H3z',
  list: 'M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1',
  tag: 'M3 3h9l9 9-9 9-9-9z M8 8h.1',
  files: 'M5 3h9l5 5v13H5zM14 3v6h5M9 13h6M9 17h5',
  team: 'M16 21v-2a7 6 0 0 0-14 0v2M9 3a4 4 0 1 1 0 8 4 4 0 1 1 0-8M16 4q6 3 0 6M18 14q4 1 4 6',
  search: 'M10 3a7 7 0 1 1 0 14 7 7 0 1 1 0-14M15 15l6 6',
  filter: 'M3 7h6m4 0h8M3 17h11m4 0h3M9 5h4v4H9zM14 15h4v4h-4z',
  export: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  plus: 'M12 4v16M4 12h16',
  tick: 'M4 12l5 5L20 6',
  down: 'M5 9l7 7 7-7',
  moon: 'M21 14A9 9 0 0 1 10 3 9 9 0 1 0 21 14z',
  compass: 'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20M16 8l-3 5-5 3 3-5z',
  close: 'M5 5l14 14M19 5 5 19',
  laptop: 'M4 4h16v13H4zM2 20h20',
  phone: 'M7 2h10v20H7zM11 19h2',
  tablet: 'M4 3h16v18H4zM11 18h2',
};
/** Real links remain available to new tabs and browser history. */
function link(id: string, label: string, icon: string): UiDestination {
  return { id, label, icon, href: '/navigation?page=' + id };
}
/** Three levels make deep links and the phone's back action visible. */
const DESTINATIONS: UiDestination[] = [
  link('home', 'Overview', 'home'),
  { ...link('inbox', 'Inbox', 'inbox'), badge: '4' },
  {
    id: 'projects',
    label: 'Projects',
    icon: 'folder',
    children: [
      {
        id: 'aurora',
        label: 'Aurora',
        image: '/aurora.svg',
        children: [
          link('tasks', 'Tasks', 'list'),
          link('releases', 'Releases', 'tag'),
          link('docs', 'Documents', 'files'),
        ],
      },
      { ...link('atlas', 'Atlas', ''), image: '/atlas.svg' },
    ],
  },
  { ...link('people', 'Members', 'team'), separatorBefore: true },
  link('explore', 'Explore', 'compass'),
];

/** Interactive consumer, including an isolated toolbar and restoration after container changes. */
@Component({
  selector: 'demo-navigation',
  imports: [
    NgTemplateOutlet,
    UiNavigationShell,
    UiSidebar,
    UiNavigation,
    UiTool,
    UiToolbar,
    PortalTargetDirective,
    PortalFlowWidgetDirective,
  ],
  templateUrl: './page.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './page.scss',
})
export class NavigationPage {
  private readonly router = inject(Router);
  private readonly query = toSignal(inject(ActivatedRoute).queryParamMap);
  protected readonly current = computed(() => this.query()?.get('page') ?? 'releases');
  protected readonly title = computed(
    () =>
      this.destinations()
        .flatMap((item) => [
          item,
          ...(item.children ?? []).flatMap((child) => [child, ...(child.children ?? [])]),
        ])
        .find((item) => item.id === this.current())?.label ?? 'Releases',
  );
  private readonly shortcuts = viewChild<TemplateRef<{ $implicit: UiDestination }>>('shortcuts');
  protected readonly destinations = computed<UiDestination[]>(() => [
    ...DESTINATIONS,
    { id: 'shortcuts', label: 'Shortcuts', icon: 'list', panel: this.shortcuts() },
  ]);
  protected readonly releases = link('releases', 'Releases', 'tag');
  protected readonly icons = GLYPHS;
  protected readonly dark = signal(false);
  protected readonly preview = signal('laptop');
  protected readonly side = signal<'left' | 'right'>('left');
  protected readonly edge = signal<'top' | 'bottom'>('top');
  protected readonly overlay = signal(false);
  protected readonly mode = signal<'full' | 'compact' | 'floating' | 'sidebar'>('full');
  protected readonly display = computed(() => {
    const mode = this.mode();
    return mode === 'sidebar' ? 'full' : mode;
  });
  protected readonly overflow = signal<'more' | 'scroll' | 'wrap'>('more');
  protected readonly search = signal('');
  protected readonly live = signal(false);
  protected readonly draft = signal('');
  protected readonly history = signal(HISTORY);
  protected readonly entries = computed(() =>
    this.history().filter(
      (row) =>
        (!this.live() || row[3] === 'Live') &&
        row.join(' ').toLowerCase().includes(this.search().toLowerCase()),
    ),
  );
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');
  protected async select(
    { item, event }: { item: UiDestination; event: MouseEvent },
    panel: UiSidebar,
  ) {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || !item.href) return;
    event.preventDefault();
    if (item.id !== this.current() && !(await this.router.navigateByUrl(item.href))) return;
    if (panel.overlay()) panel.close();
    this.heading().nativeElement.focus();
  }
  protected create(dialog: HTMLDialogElement) {
    if (!this.draft().trim()) return;
    this.history.update((rows) => [
      ['Draft', this.draft().trim(), 'Today', 'Draft', 'ME'],
      ...rows,
    ]);
    this.draft.set('');
    this.live.set(false);
    this.search.set('');
    dialog.close();
  }
  protected download() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(this.entries(), null, 2)], { type: 'application/json' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = 'releases.json';
    link.click();
    URL.revokeObjectURL(url);
  }
}
