// Time to pixels and back, at a zoom level. Plain numbers: times are epoch milliseconds, pixels are
// stage pixels from the scale's origin. No framework, no DOM.

/** One minute in milliseconds. */
export const MINUTE = 60_000;
/** One hour in milliseconds. */
export const HOUR = 60 * MINUTE;
/** One day in milliseconds. */
export const DAY = 24 * HOUR;

/** A zoom level: how many pixels a minute takes, and the step of the ruler's labels. */
export interface ZoomLevel {
  /** A name for the level (shown to the user, announced). */
  name: string;
  /** Stage pixels per minute. */
  pxPerMinute: number;
  /** The ruler's labelled step, in milliseconds. */
  tick: number;
}

/** The zoom levels of a TV guide, nearest first: 15 minutes take 120 px at the default (index 2). */
export const ZOOM_LEVELS: readonly ZoomLevel[] = [
  { name: "15 min", pxPerMinute: 24, tick: 15 * MINUTE },
  { name: "30 min", pxPerMinute: 14, tick: 30 * MINUTE },
  { name: "1 hour", pxPerMinute: 8, tick: 30 * MINUTE },
  { name: "3 hours", pxPerMinute: 4, tick: HOUR },
  { name: "6 hours", pxPerMinute: 2, tick: 2 * HOUR },
];

/** Maps time to pixels along a timeline that starts at `origin`. */
export interface TimeScale {
  readonly origin: number;
  readonly pxPerMinute: number;
  /** The pixel of time `t`. */
  toPx(t: number): number;
  /** The time at pixel `px`. */
  toTime(px: number): number;
  /** The width in pixels of `ms` milliseconds. */
  width(ms: number): number;
}

/** A scale from `origin` at `pxPerMinute`. */
export function timeScale(origin: number, pxPerMinute: number): TimeScale {
  const perMs = pxPerMinute / MINUTE;
  return {
    origin,
    pxPerMinute,
    toPx: (t) => (t - origin) * perMs,
    toTime: (px) => origin + px / perMs,
    width: (ms) => ms * perMs,
  };
}

/**
 * The scroll offset that keeps time `t` at the same place on screen (`at` pixels from the view's start)
 * after the scale changes: a zoom about the focused program or the pointer.
 */
export function zoomAbout(next: TimeScale, t: number, at: number): number {
  return next.toPx(t) - at;
}

/** The ruler's ticks between `from` and `to`, on multiples of `step` from the local midnight of `origin`. */
export function ticks(from: number, to: number, step: number, offset = 0): number[] {
  const out: number[] = [];
  const first = Math.ceil((from - offset) / step) * step + offset;
  for (let t = first; t < to; t += step) out.push(t);
  return out;
}

/** Clamps `v` to `[min, max]` (`min` when the range is empty). */
export const clamp = (v: number, min: number, max: number): number =>
  v > max ? (max < min ? min : max) : v < min ? min : v;
