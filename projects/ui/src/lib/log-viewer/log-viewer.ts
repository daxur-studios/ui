import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { logMatches, logTokens, logTone, UiLogLocation } from './log-model';

/** Ignore subpixel rounding when detecting manual scrollback. */
const END_TOLERANCE_PX = 3;

/** Read streamed or saved logs with local search, safe links and explicit follow control. */
@Component({
  selector: 'ui--log-viewer',
  templateUrl: './log-viewer.html',
  styleUrl: './log-viewer.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UiLogViewer {
  readonly text = input.required<string>();
  readonly label = input('Log output');
  readonly source = input('');
  readonly streaming = input(true);
  readonly classify = input(logTone);
  readonly fileLinks = input(false);
  /** Let consumers leave generated names and unreachable paths as plain text. */
  readonly canOpen = input<(location: UiLogLocation) => boolean>(() => true);
  readonly fileOpen = output<UiLogLocation>();
  protected readonly wrap = signal(false);
  protected readonly query = linkedSignal(() => {
    this.source();
    return '';
  });
  protected readonly following = linkedSignal(() => {
    this.source();
    return this.streaming();
  });
  protected readonly notice = linkedSignal(() => {
    this.source();
    return '';
  });
  private readonly viewport = viewChild.required<ElementRef<HTMLElement>>('viewport');
  private readonly lines = computed(() => this.text().split(/\r?\n/));
  protected readonly rows = computed(() => {
    const classify = this.classify();
    return this.lines().map((line) => ({ line, tone: classify(line), tokens: logTokens(line) }));
  });
  protected readonly hits = computed(() => logMatches(this.lines(), this.query()));
  protected readonly cursor = linkedSignal(() => {
    this.query();
    return 0;
  });
  protected readonly active = computed(() => Math.min(this.cursor(), this.hits().length - 1));
  protected readonly hit = computed(() => this.hits()[this.active()]);
  protected readonly jump = linkedSignal<number | null>(() => {
    this.source();
    return null;
  });

  constructor() {
    afterRenderEffect(() => {
      const pane = this.viewport().nativeElement;
      this.wrap();
      if (this.following()) {
        this.text();
        pane.scrollTop = pane.scrollHeight;
      } else if (this.hit()) {
        pane.querySelector('mark')?.scrollIntoView({ block: 'center', inline: 'nearest' });
      } else {
        const row = this.jump();
        if (row === null && !this.streaming()) {
          this.source();
          pane.scrollTop = 0;
        }
        if (row !== null)
          pane.children.item(row)?.scrollIntoView({ block: 'center', inline: 'nearest' });
      }
    });
  }

  /** Reveal a zero-based line, for example when the consumer selects a compiler diagnostic. */
  reveal(row: number): void {
    this.following.set(false);
    this.query.set('');
    this.jump.set(row);
    this.viewport()
      .nativeElement.children.item(row)
      ?.scrollIntoView({ block: 'center', inline: 'nearest' });
  }

  protected find(value: string): void {
    this.query.set(value);
    this.jump.set(null);
    if (value) this.following.set(false);
  }

  protected move(by: number): void {
    const count = this.hits().length;
    if (count) this.cursor.set((this.active() + by + count) % count);
  }

  protected scrolled(): void {
    const el = this.viewport().nativeElement;
    if (this.following() && el.scrollHeight - el.scrollTop - el.clientHeight > END_TOLERANCE_PX)
      this.following.set(false);
  }

  protected latest(): void {
    this.find('');
    this.following.set(this.streaming());
    const el = this.viewport().nativeElement;
    el.scrollTop = el.scrollHeight;
  }

  protected async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.text());
      this.notice.set('Copied');
    } catch {
      this.notice.set('Copy blocked');
    }
  }
}
