// 2D virtualization: which rows and which stretch of time to draw, for a view at a scroll offset.
// The window is snapped to buckets (a chunk of time, a block of rows) and grown by an overscan, so it
// changes only when the view crosses a bucket's edge: a scroll moves one node per frame, and the
// items are made or dropped a few at a time, not on every frame.

import type { RowLayout } from "./lanes";
import type { TimeScale } from "./time-scale";

/** What the view shows: its scroll offsets and size, in pixels. */
export interface View {
  scrollX: number;
  scrollY: number;
  width: number;
  height: number;
}

/** A window to draw: rows `[rowFrom, rowTo)` and times `[from, to)`. */
export interface DrawWindow {
  rowFrom: number;
  rowTo: number;
  from: number;
  to: number;
}

export interface WindowOptions {
  /** The time bucket the window's ends snap to, in milliseconds. Default 1 hour. */
  timeBucket?: number;
  /** The row bucket the window's ends snap to. Default 4 rows. */
  rowBucket?: number;
  /** How much more than the view to draw on each side, as a share of the view's size. Default 0.5. */
  overscan?: number;
}

/** The window for `view` (snapped and grown, see the module's comment), within `[min, max)` in time. */
export function drawWindow(
  view: View,
  scale: TimeScale,
  rows: RowLayout,
  min: number,
  max: number,
  options: WindowOptions = {},
): DrawWindow {
  const bucket = options.timeBucket ?? 3_600_000;
  const rowBucket = options.rowBucket ?? 4;
  const over = options.overscan ?? 0.5;
  const t0 = scale.toTime(view.scrollX - view.width * over);
  const t1 = scale.toTime(view.scrollX + view.width * (1 + over));
  const from = Math.max(min, Math.floor((t0 - scale.origin) / bucket) * bucket + scale.origin);
  const to = Math.min(max, Math.ceil((t1 - scale.origin) / bucket) * bucket + scale.origin);
  const [r0, r1] = rows.rowsIn(view.scrollY - view.height * over, view.scrollY + view.height * (1 + over));
  const rowFrom = Math.max(0, Math.floor(r0 / rowBucket) * rowBucket);
  const rowTo = Math.min(rows.count, Math.ceil(r1 / rowBucket) * rowBucket);
  return { rowFrom, rowTo, from, to };
}

/** Whether two windows are the same (the memo's `equals`). */
export const sameWindow = (a: DrawWindow, b: DrawWindow): boolean =>
  a.rowFrom === b.rowFrom && a.rowTo === b.rowTo && a.from === b.from && a.to === b.to;

/** The scroll offsets' limits: `[0, content - view]` on each axis. */
export function scrollLimits(
  contentWidth: number,
  contentHeight: number,
  view: { width: number; height: number },
): { maxX: number; maxY: number } {
  return {
    maxX: Math.max(0, contentWidth - view.width),
    maxY: Math.max(0, contentHeight - view.height),
  };
}
