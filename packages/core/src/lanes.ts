// Lane packing: items of a row that overlap in time go in lanes one above the other, each item in
// the first lane free at its start (interval partitioning: as few lanes as the most items that overlap
// at one time). An EPG row has one lane; a calendar day or a resource row may have more.

import type { TimeItem } from "./schedule";

/**
 * Sets `lane` on each of `items` (sorted by start) and returns how many lanes the row needs (at least
 * 1). O(n · lanes); lanes stay few in practice.
 */
export function packLanes(items: readonly TimeItem[]): number {
  // The end of the last item in each lane.
  const ends: number[] = [];
  for (const item of items) {
    let lane = 0;
    while (lane < ends.length && ends[lane]! > item.start) lane++;
    ends[lane] = item.end;
    item.lane = lane;
  }
  return Math.max(1, ends.length);
}

/**
 * The rows' places top to bottom when each may be several lanes tall: prefix sums of the heights, and
 * the rows that cross a band of pixels by binary search.
 */
export interface RowLayout {
  /** The rows' count. */
  readonly count: number;
  /** The top of `row`, in pixels from the first row's top. */
  top(row: number): number;
  /** The height of `row`, its header included. */
  height(row: number): number;
  /** The height of the header band above each row's lanes (0 without one). */
  readonly header: number;
  /** The whole height of every row. */
  readonly total: number;
  /** The row at pixel `y` (clamped to the rows). */
  rowAt(y: number): number;
  /** The first and last (exclusive) rows that cross `[y0, y1)`. */
  rowsIn(y0: number, y1: number): [number, number];
}

/**
 * A layout of rows `lanes[row] * laneHeight` tall each, plus `header` pixels above each row's lanes (a
 * band with the row's name over it, on a screen too narrow for a column of names). A row's first lane
 * starts at `top(row) + header`.
 */
export function rowLayout(lanes: ArrayLike<number>, laneHeight: number, header = 0): RowLayout {
  const n = lanes.length;
  const tops = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) tops[i + 1] = tops[i]! + header + Math.max(1, lanes[i]!) * laneHeight;
  const rowAt = (y: number) => {
    let lo = 0;
    let hi = n;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (tops[mid + 1]! <= y) lo = mid + 1;
      else hi = mid;
    }
    return Math.min(Math.max(0, lo), Math.max(0, n - 1));
  };
  return {
    count: n,
    top: (row) => tops[row]!,
    height: (row) => tops[row + 1]! - tops[row]!,
    header,
    get total() {
      return tops[n]!;
    },
    rowAt,
    rowsIn: (y0, y1) => (n === 0 ? [0, 0] : [rowAt(y0), Math.min(n, rowAt(Math.max(y0, y1 - 0.001)) + 1)]),
  };
}
