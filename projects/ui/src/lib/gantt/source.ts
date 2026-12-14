import { computed, signal } from '@angular/core';
import type { TimelineBar } from './timeline';

/** Stable keys must include the resource block, time range and any server filters. */
export interface TimelinePageSource<P, T extends TimelineBar> {
  key(page: P): string;
  load(page: P, signal: AbortSignal): Promise<readonly T[]>;
}

/** Keep the visible working set plus a bounded number of recently visited pages. */
export class TimelinePages<P, T extends TimelineBar> {
  private readonly cache = new Map<string, readonly T[]>();
  private readonly pending = new Map<string, AbortController>();
  private readonly failures = new Map<string, unknown>();
  private wanted = new Map<string, P>();
  private readonly revision = signal(0);
  private readonly busy = signal(false);
  private readonly errors = signal<ReadonlyMap<string, unknown>>(new Map());
  /** Materialise once per read, even when several adjacent requests finish together. */
  readonly bars = computed<readonly T[]>(() => {
    this.revision();
    const items = new Map<string, T>();
    for (const key of this.wanted.keys()) {
      const bars = this.cache.get(key);
      if (bars) for (const bar of bars) items.set(bar.id, bar);
    }
    return [...items.values()];
  });
  readonly loading = this.busy.asReadonly();
  readonly failed = this.errors.asReadonly();

  constructor(
    private readonly source: TimelinePageSource<P, T>,
    private readonly sparePages: number,
  ) {
    if (!Number.isSafeInteger(sparePages) || sparePages < 0)
      throw new RangeError('Invalid page budget');
  }

  /** Reuse pending requests shared by consecutive windows and cancel obsolete ones. */
  show(pages: readonly P[]) {
    const next = new Map(pages.map((page) => [this.source.key(page), page]));
    const previous = [...this.wanted.keys()];
    if (next.size === previous.length && [...next.keys()].every((key, i) => key === previous[i]))
      return;
    for (const [key, request] of this.pending)
      if (!next.has(key)) {
        this.pending.delete(key);
        request.abort();
      }
    for (const key of this.failures.keys()) if (!next.has(key)) this.failures.delete(key);
    this.wanted = next;
    for (const key of next.keys()) {
      const page = this.cache.get(key);
      if (page) {
        this.cache.delete(key);
        this.cache.set(key, page);
      }
    }
    this.fill();
  }

  /** Retry only failed pages without replacing successful siblings. */
  retry() {
    this.failures.clear();
    this.fill();
  }

  /** Cancel requests and discard cached results on teardown or a change of dataset. */
  clear() {
    this.cache.clear();
    this.show([]);
  }

  private fill() {
    for (const [key, page] of this.wanted) {
      if (this.cache.has(key) || this.pending.has(key) || this.failures.has(key)) continue;
      const request = new AbortController();
      this.pending.set(key, request);
      void this.request(key, page, request);
    }
    this.publish();
  }

  private async request(key: string, page: P, request: AbortController) {
    try {
      const bars = await this.source.load(page, request.signal);
      if (!request.signal.aborted) this.cache.set(key, bars);
    } catch (error) {
      if (!request.signal.aborted) this.failures.set(key, error);
    } finally {
      if (!request.signal.aborted) {
        this.pending.delete(key);
        this.publish();
      }
    }
  }

  private publish() {
    let spare = this.cache.size;
    for (const key of this.wanted.keys()) if (this.cache.has(key)) spare--;
    for (const key of this.cache.keys()) {
      if (spare <= this.sparePages) break;
      if (!this.wanted.has(key)) {
        this.cache.delete(key);
        spare--;
      }
    }
    this.revision.update((n) => n + 1);
    this.busy.set(this.pending.size > 0);
    this.errors.set(new Map(this.failures));
  }
}

/** A server can locate a bar without downloading its row's bookings. */
export interface TimelineHit extends Pick<TimelineBar, 'id' | 'row' | 'label' | 'start' | 'end'> {
  cursor: string;
}

/** Time is in the chart's own units. The cursor is opaque to the chart. */
export interface TimelineQuery {
  text: string;
  anchor: number;
  direction: 1 | -1;
  cursor?: string;
}
export type TimelineLookup<H extends TimelineHit = TimelineHit> = (
  query: TimelineQuery,
  signal: AbortSignal,
) => Promise<H | null>;

/** Sequence asynchronous next/previous requests independently of the viewport cache. */
export class TimelineFinder<H extends TimelineHit = TimelineHit> {
  private request?: AbortController;
  private previous?: TimelineQuery;
  private readonly current = signal<H | null>(null);
  private readonly state = signal<'idle' | 'searching' | 'found' | 'empty' | 'error'>('idle');
  readonly hit = this.current.asReadonly();
  readonly status = this.state.asReadonly();

  constructor(private readonly lookup: TimelineLookup<H>) {}

  reset() {
    this.request?.abort();
    this.request = undefined;
    this.previous = undefined;
    this.current.set(null);
    this.state.set('idle');
  }

  /** Ignore late replies even from transports which cannot cancel in flight. */
  async find(text: string, anchor: number, direction: 1 | -1): Promise<H | null> {
    text = text.trim();
    if (!text) {
      this.reset();
      return null;
    }
    if (this.previous?.text !== text || this.previous.anchor !== anchor) this.reset();
    this.request?.abort();
    const request = (this.request = new AbortController());
    const query = (this.previous = { text, anchor, direction, cursor: this.current()?.cursor });
    this.state.set('searching');
    try {
      const result = await this.lookup(query, request.signal);
      if (request.signal.aborted) return null;
      if (result) this.current.set(result);
      this.state.set(result ? 'found' : 'empty');
      return result;
    } catch {
      if (!request.signal.aborted) this.state.set('error');
      return null;
    }
  }
}
