import { describe, it, expect, vi } from 'vitest';
import { TimelinePages, TimelineFinder, type TimelineHit } from './source';

const hit = (id: string): TimelineHit => ({
  id,
  label: id,
  row: 'A',
  start: 1,
  end: 2,
  cursor: 'next-' + id,
});
function deferred<T>() {
  let resolve!: (data: T) => void, reject!: (reason: unknown) => void;
  const promise = new Promise<T>((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  return { promise, resolve, reject };
}
describe('TimelinePages', () => {
  it('reuses pending pages, cancels obsolete work and ignores late responses, including after reentry', async () => {
    const calls = Array.from({ length: 4 }, () => deferred<TimelineHit[]>());
    let n = 0;
    const load = vi.fn((_key: string, _signal: AbortSignal) => calls[n++].promise);
    const pages = new TimelinePages({ key: String, load }, 0);
    pages.show(['a', 'b', 'b']);
    pages.show(['b', 'c']);
    pages.show(['a', 'b']);
    expect(load).toHaveBeenCalledTimes(4);
    expect(load.mock.calls[0][1].aborted).toBe(true);
    expect(load.mock.calls[1][1].aborted).toBe(false);
    calls[1].resolve([hit('span'), hit('b')]);
    calls[0].resolve([hit('obsolete')]);
    calls[2].reject(new Error('obsolete'));
    await Promise.resolve();
    expect(pages.loading()).toBe(true);
    expect(pages.failed().size).toBe(0);
    calls[3].resolve([hit('a'), hit('span')]);
    await Promise.resolve();
    expect(pages.bars().map((b) => b.id)).toEqual(['a', 'span', 'b']);
    expect(pages.loading()).toBe(false);
  });
  it('keeps successful siblings, retries failures, evicts cold pages and clears data', async () => {
    let fail = true;
    const load = vi.fn(async (key: string) => {
      if (key === 'b' && fail) throw Error('offline');
      return [hit(key)];
    });
    const pages = new TimelinePages({ key: String, load }, 1);
    pages.show(['a', 'b']);
    await Promise.resolve();
    expect([...pages.failed().keys()]).toEqual(['b']);
    expect(pages.bars()).toEqual([hit('a')]);
    fail = false;
    pages.retry();
    await Promise.resolve();
    expect(pages.failed().size).toBe(0);
    for (const id of ['c', 'b', 'a']) {
      pages.show([id]);
      await Promise.resolve();
    }
    expect(load.mock.calls.map((c) => c[0])).toEqual(['a', 'b', 'b', 'c', 'a']);
    pages.clear();
    expect(pages.bars()).toEqual([]);
  });
});
describe('TimelineFinder', () => {
  it('does not allow stale replies to move the viewport or corrupt the active cursor', async () => {
    const delayed = deferred<TimelineHit>();
    const lookup = vi.fn(async (q: import('./source').TimelineQuery) =>
      q.text === 'old' ? delayed.promise : hit(q.text),
    );
    const finder = new TimelineFinder(lookup);
    const old = finder.find('old', 0, 1);
    await finder.find('new', 10, 1);
    delayed.resolve(hit('old'));
    expect(await old).toBeNull();
    expect(finder.hit()?.id).toBe('new');
    await finder.find('new', 10, -1);
    expect(lookup.mock.calls.at(-1)?.[0]).toMatchObject({ cursor: 'next-new', direction: -1 });
    await finder.find('new', 20, 1);
    expect(lookup.mock.calls.at(-1)?.[0].cursor).toBeUndefined();
    finder.reset();
    expect(finder.status()).toBe('idle');
  });
});
