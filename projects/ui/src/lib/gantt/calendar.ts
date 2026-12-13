/** A labelled interval on the upper tier of a time ruler. */
export interface TimelinePeriod {
  start: number;
  end: number;
  label: string;
}

/** Custom rulers use timeline coordinates and receive the visible window only. */
export type TimelineAxis = (
  start: number,
  end: number,
  scale: number,
) => {
  periods: readonly TimelinePeriod[];
  ticks: readonly { time: number; label: string }[];
  shade: readonly { start: number; end: number }[];
};

/** Number of milliseconds in a UTC hour. */
const HOUR = 3_600_000;
/** UTC days have uniform width on a linear timeline. */
const DAY = 24 * HOUR;
/** Monday starts the week. */
const WEEK = 7;
/** Space for a short date or a time on the lower tier. */
const LABEL_WIDTH = 55;
/** Two digits and the inset fit on a compact month ruler. */
const NUMBER_WIDTH = 30;
/** Bound accidental calls with an unsuitable scale. */
const MAX_DAYS = 3660;
/** Choose a clock step dividing midnight so the lower tier stays aligned. */
const STEPS = [1, 2, 3, 4, 6, 8, 12, 24];

/** UTC ruler with variable-length months. Hours outside the optional daily shift
 * are shaded for context only. Use unavailable for actual edit restrictions.
 */
export function utcTimelineAxis(
  unit: 'day' | 'week' | 'month',
  options: {
    epochMs?: number;
    unitMs?: number;
    locale?: string;
    workingHours?: readonly [number, number];
  } = {},
): TimelineAxis {
  const { epochMs = 0, unitMs = 1, locale = 'en-GB', workingHours } = options;
  if (!Number.isFinite(epochMs) || !Number.isFinite(unitMs) || unitMs <= 0)
    throw new RangeError('Invalid UTC timeline units');
  if (
    workingHours &&
    !(workingHours[0] >= 0 && workingHours[0] < workingHours[1] && workingHours[1] <= 24)
  )
    throw new RangeError('Invalid working hours');
  const format = (settings: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...settings, timeZone: 'UTC' }).format;
  const date = format({ day: 'numeric', month: 'short' });
  const month = format({ month: 'long', year: 'numeric' });
  const weekday = format({ day: 'numeric', weekday: 'short' });
  const clock = format({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const time = (ms: number) => (ms - epochMs) / unitMs;
  return (start, end, scale) => {
    const first = Math.floor((epochMs + start * unitMs) / DAY) * DAY;
    const until = epochMs + end * unitMs;
    const periods: TimelinePeriod[] = [];
    const ticks: { time: number; label: string }[] = [];
    const shade: { start: number; end: number }[] = [];
    if (
      until - first > MAX_DAYS * DAY ||
      !Number.isFinite(new Date(first).getTime()) ||
      !Number.isFinite(until)
    )
      throw new RangeError('UTC ruler requires a valid window of up to ten years');
    const dayWidth = (DAY / unitMs) * scale;
    const step = STEPS.find((h) => h * dayWidth >= LABEL_WIDTH * 24) ?? 24;
    const addShade = (a: number, b: number) => {
      if (a < b && time(b) > start && time(a) < end) shade.push({ start: time(a), end: time(b) });
    };
    for (let ms = first; ms < until; ms += DAY) {
      const current = new Date(ms);
      const offset = (current.getUTCDay() + WEEK - 1) % WEEK;
      let from = ms,
        to = ms + DAY;
      if (unit === 'week') {
        from -= offset * DAY;
        to = from + WEEK * DAY;
      } else if (unit === 'month') {
        from -= (current.getUTCDate() - 1) * DAY;
        const next = new Date(from);
        to = next.setUTCMonth(next.getUTCMonth() + 1);
      }
      if (periods.at(-1)?.start !== time(from))
        periods.push({
          start: time(from),
          end: time(to),
          label:
            unit === 'month'
              ? month(from)
              : unit === 'week'
                ? date(from) + ' – ' + date(to - DAY)
                : weekday(from) + ' · ' + month(from),
        });
      if (workingHours) {
        addShade(ms, ms + workingHours[0] * HOUR);
        addShade(ms + workingHours[1] * HOUR, ms + DAY);
      }
      if (unit === 'day' && dayWidth >= LABEL_WIDTH) {
        for (let h = 0; h < 24; h += step) {
          const at = time(ms + h * HOUR);
          if (at >= start && at < end) ticks.push({ time: at, label: clock(ms + h * HOUR) });
        }
      } else if (time(ms) >= start) {
        const label =
          dayWidth >= LABEL_WIDTH
            ? weekday(ms)
            : dayWidth >= NUMBER_WIDTH
              ? String(current.getUTCDate())
              : offset === 0 && dayWidth * WEEK >= LABEL_WIDTH
                ? date(ms)
                : '';
        ticks.push({ time: time(ms), label });
      }
    }
    return { periods, ticks, shade };
  };
}
