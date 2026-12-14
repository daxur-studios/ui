import { effect, inject } from '@angular/core';
import { Location } from '@angular/common';

/** Keep URL writes out of scroll and gesture frames. */
const SETTLE_MS = 180;
/** Leave enough room for the UTC ruler beyond either edge of an imported link. */
const LIMIT = 100_000_000_000;
/** Read once on page entry. Ignore malformed parameters and preserve unrelated ones. */
export class ViewUrl {
  private readonly location = inject(Location);
  private readonly initial = new URL(document.location.href);
  readonly query = this.initial.searchParams;
  readonly mode = this.query.get('view');
  readonly row = this.query.get('row');
  readonly search = this.query.get('q') ?? '';
  number(key: string, fallback: number, max = LIMIT, min = -LIMIT) {
    const text = this.query.get(key);
    const n = Number(text);
    return text?.trim() && Number.isSafeInteger(n) && n >= min && n <= max ? n : fallback;
  }
  choice<T extends string>(key: string, choices: readonly T[], fallback: T) {
    return choices.find((x) => x === this.query.get(key)) ?? fallback;
  }
  /** Replace a single history entry, leaving browser Back usable after long pans. */
  sync(read: () => Record<string, string | number | undefined> | null) {
    effect((clear) => {
      const state = read();
      if (!state) return;
      const timer = setTimeout(() => {
        const url = new URL(this.initial);
        for (const key of [
          'view',
          'from',
          'until',
          'sort',
          'desc',
          'continuity',
          'handling',
          'locations',
          'review',
          't',
          'row',
          'q',
          'z',
          'lens',
          'shape',
          'issues',
          'standby',
          'period',
          'order',
          'fold',
          'rows',
          'focus',
          'theme',
        ])
          url.searchParams.delete(key);
        for (const [key, value] of Object.entries(state))
          if (value !== undefined && value !== '') url.searchParams.set(key, String(value));
        if (url.href !== document.location.href)
          this.location.replaceState(
            url.pathname + url.search + url.hash,
            '',
            this.location.getState(),
          );
      }, SETTLE_MS);
      clear(() => clearTimeout(timer));
    });
  }
}
