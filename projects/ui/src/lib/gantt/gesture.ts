import { queryTimeline, type TimelineBar, type TimelineTrack } from './timeline';

/** Limit diagonal travel and keep a comfortable still zone on narrow screens. */
const EDGE_ZONE = 36;
/** Maximum speed in CSS pixels per second when held on or beyond the plot edge. */
const MAX_SPEED = 720;
/** Ignore quick passes across the edge on the way to a drop. */
const DWELL_MS = 160;
/** Avoid jumping across many rows when a suspended tab resumes. */
const MAX_FRAME_MS = 48;
/** Convert the animation frame clock to seconds. */
const SECOND = 1000;

/** A gentle ramp helps place short bars near the boundary without overshooting. */
export function edgeSpeed(position: number, span: number) {
  if (span <= 0) return 0;
  const zone = Math.min(EDGE_ZONE, span / 3);
  const distance = Math.min(position, span - position);
  const strength = Math.max(0, Math.min(1, 1 - distance / zone));
  return (position < span / 2 ? -1 : 1) * MAX_SPEED * strength ** 2;
}

/** Integrate velocity while stationary, carrying fractional pixels across native scroll writes. */
export class EdgeScroll {
  private frame?: number;
  private vx = 0;
  private vy = 0;
  private previous = 0;
  private x = 0;
  private y = 0;

  constructor(private readonly advance: (dx: number, dy: number) => void) {}

  update(vx: number, vy: number) {
    if (!vx && !vy) return this.stop();
    if (this.vx * vx <= 0) this.x = 0;
    if (this.vy * vy <= 0) this.y = 0;
    this.vx = vx;
    this.vy = vy;
    if (this.frame === undefined) {
      this.previous = performance.now() + DWELL_MS;
      this.frame = requestAnimationFrame(this.step);
    }
  }

  stop() {
    if (this.frame !== undefined) cancelAnimationFrame(this.frame);
    this.frame = undefined;
    this.vx = this.vy = this.x = this.y = 0;
  }

  private readonly step = (now: number) => {
    this.frame = requestAnimationFrame(this.step);
    if (now <= this.previous) return;
    const dt = Math.min(MAX_FRAME_MS, now - this.previous) / SECOND;
    this.previous = now;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    const dx = Math.trunc(this.x);
    const dy = Math.trunc(this.y);
    this.x -= dx;
    this.y -= dy;
    if (dx || dy) this.advance(dx, dy);
  };
}

/** The rectangle uses timeline units horizontally and absolute scroll pixels vertically. */
export interface Marquee {
  start: number;
  end: number;
  top: number;
  bottom: number;
  keep: readonly string[];
}

/** Hit-test the loaded lanes, including offscreen bars, painted points and short intervals.
 * Exclude gaps between stacked lanes. Reverse drags use the same normalized bounds.
 */
export function marqueeIds<T extends TimelineBar>(
  tracks: TimelineTrack<T>[],
  rect: Marquee,
  laneHeight: number,
  inset: number,
  minDuration: number,
) {
  const { start, end, top, bottom, keep } = rect;
  const hits = new Set(keep);
  const candidates = queryTimeline(
    tracks,
    top / laneHeight,
    bottom / laneHeight,
    start - minDuration,
    end + minDuration / 2,
  );
  for (const { bar, lane } of candidates.visible) {
    if (lane * laneHeight + inset > bottom || (lane + 1) * laneHeight - inset < top) continue;
    const left = bar.start === bar.end ? bar.start - minDuration / 2 : bar.start;
    if (left <= end && Math.max(bar.end, left + minDuration) >= start) hits.add(bar.id);
  }
  return hits;
}
