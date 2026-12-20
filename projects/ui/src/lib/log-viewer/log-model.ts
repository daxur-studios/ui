/** File references are inert until the parent decides what editor or action to offer. */
export interface UiLogLocation {
  file: string;
  line?: number;
  column?: number;
}

/** Semantic line tones available to an application-specific classifier. */
export type UiLogTone = 'error' | 'warning' | 'success' | 'muted' | 'normal';

/** Classify common CLI output while keeping neutral counts like “0 errors” quiet. */
export function logTone(line: string): UiLogTone {
  if (
    /^\s*(?:[✘×X]?\s*\[?(?:error|fatal|exception)\b|build failed|application bundle generation failed|# .*could not replace)/i.test(
      line,
    )
  )
    return 'error';
  if (/^\s*[▲!]?\s*\[?warn(?:ing)?\b/i.test(line)) return 'warning';
  if (
    /^\s*(?:[✔√✓]|success\b|compiled successfully|application bundle generation complete|no output file changes)/i.test(
      line,
    )
  )
    return 'success';
  return /^\s*(?:#|chunk-|\.{3})/.test(line) ? 'muted' : 'normal';
}

/** Only emit HTTP(S) links, file references and measurements. Never interpret HTML or terminal escapes. */
const TOKEN =
  /https?:\/\/[^\s<>"']+|(?:^|(?<=[\s("'=]))(?:[a-z]:[\\/]|\.{0,2}[\\/])?(?:[\w@.-]+[\\/])+[\w@.-]+(?::\d+(?::\d+)?)?|\b[\w-]+\.(?:tsx?|m?js|html|s?css|json|vue)(?::\d+(?::\d+)?)?|\b\d+(?:[.,]\d+)?\s*(?:[kmgt]?i?b|ms|s|seconds?|minutes?)\b/gi;

/** Split decoration from navigation so plain-text copying preserves spacing and paths. */
export function logTokens(line: string) {
  const parts: { text: string; href?: string; location?: UiLogLocation; metric?: boolean }[] = [];
  let offset = 0;
  for (const match of line.matchAll(TOKEN)) {
    const text = match[0];
    if (match.index > offset) parts.push({ text: line.slice(offset, match.index) });
    if (/^https?:/i.test(text)) parts.push({ text, href: text });
    else if (/^\d+(?:[.,]\d+)?\s*[a-z]+$/i.test(text)) parts.push({ text, metric: true });
    else {
      const suffix = /:(\d+)(?::(\d+))?$/.exec(text);
      parts.push({
        text,
        location: {
          file: text.slice(0, suffix?.index ?? text.length),
          line: suffix ? Number(suffix[1]) : undefined,
          column: suffix?.[2] ? Number(suffix[2]) : undefined,
        },
      });
    }
    offset = match.index + text.length;
  }
  if (offset < line.length) parts.push({ text: line.slice(offset) });
  return parts;
}

/** Literal non-overlapping matches, including multiple hits per line and across decorated tokens. */
export function logMatches(lines: readonly string[], query: string) {
  const matches: { row: number; start: number; end: number }[] = [];
  if (!query) return matches;
  const pattern = new RegExp(query.replace(/[.*+?^$()|[\]\\]/g, '\\$&'), 'gi');
  lines.forEach((line, row) => {
    for (const hit of line.matchAll(pattern))
      matches.push({ row, start: hit.index, end: hit.index + hit[0].length });
  });
  return matches;
}
