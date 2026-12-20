import { expect, it } from 'vitest';
import { logMatches, logTokens, logTone } from './log-model';

it('distinguishes diagnostics from clean counters', () => {
  expect(
    ['X [ERROR] TS123', '▲ [WARNING]', '0 errors', 'Application bundle generation complete.'].map(
      logTone,
    ),
  ).toEqual(['error', 'warning', 'normal', 'success']);
});

it('keeps the source intact and separates HTTP links from file events', () => {
  const line =
    '  C:\\dev\\a.ts:1:2: src/b.ts:7  42.8 kB https://localhost:4200/<b>javascript:alert(1)';
  const tokens = logTokens(line);
  expect(tokens.map((t) => t.text).join('')).toEqual(line);
  expect(tokens.filter((t) => t.href).map((t) => t.href)).toEqual(['https://localhost:4200/']);
  expect(tokens.filter((t) => t.location).map((t) => t.location)).toEqual([
    { file: 'C:\\dev\\a.ts', line: 1, column: 2 },
    { file: 'src/b.ts', line: 7 },
  ]);
  expect(tokens.find((t) => t.metric)?.text).toBe('42.8 kB');
});

it('finds literal terms case insensitively and tracks every occurrence', () => {
  expect(logMatches(['[Ab] [ab]', '', '[AB]'], '[ab]').map((m) => [m.row, m.start])).toEqual([
    [0, 0],
    [0, 5],
    [2, 0],
  ]);
  expect(logMatches(['hello'], '')).toEqual([]);
});
