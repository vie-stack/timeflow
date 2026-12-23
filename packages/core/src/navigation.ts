// Focus moves on a timeline, for a remote's arrows: Left and Right go to the item before or after in
// the row; Up and Down go to the row above or below and keep the time the focus was at (the anchor),
// so a held Down runs down one column of time rather than drifting with each row's item edges.

import type { RowLayout } from "./lanes";
import type { Schedule, TimeItem } from "./schedule";
import type { TimeScale } from "./time-scale";

/** Where the focus is: a row, its item (`undefined` in a row with nothing at the anchor yet) and the time it keeps. */
export interface TimeFocus<T extends TimeItem = TimeItem> {
  row: number;
  item: T | undefined;
  /** The time Up and Down keep. */
  anchor: number;
}

export type Direction = "left" | "right" | "up" | "down";

/** The index of `item` in its row. */
export function indexOf<T extends TimeItem>(schedule: Schedule<T>, item: T): number {
  const items = schedule.items(item.row);
  for (let i = schedule.firstEndingAfter(item.row, item.start); i < items.length; i++)
    if (items[i]!.id === item.id) return i;
  return items.indexOf(item);
}

/** The time Up and Down keep once `item` is focused, with the view showing from `viewFrom`: its start, or the view's start for an item that began before it. */
export function anchorFor(item: TimeItem, viewFrom: number): number {
  return Math.min(Math.max(item.start, viewFrom), item.end - 1);
}

/**
 * The focus after an arrow, or `null` when there is nowhere to go (the first row and Up, the last item
 * and Right). `viewFrom` is the time at the view's start, for the anchor of an item that began before it.
 * `step` rows for Up and Down (a page).
 */
export function moveFocus<T extends TimeItem>(
  schedule: Schedule<T>,
  focus: TimeFocus<T>,
  dir: Direction,
  viewFrom: number,
  step = 1,
): TimeFocus<T> | null {
  if (dir === "up" || dir === "down") {
    const row = Math.max(0, Math.min(schedule.rows - 1, focus.row + (dir === "up" ? -step : step)));
    if (row === focus.row) return null;
    return { row, item: schedule.at(row, focus.anchor), anchor: focus.anchor };
  }
  const items = schedule.items(focus.row);
  if (!focus.item) {
    const near = schedule.at(focus.row, focus.anchor);
    return near ? { row: focus.row, item: near, anchor: anchorFor(near, viewFrom) } : null;
  }
  const i = indexOf(schedule, focus.item) + (dir === "left" ? -1 : 1);
  const item = items[i];
  if (!item) return null;
  return {
    row: focus.row,
    item,
    anchor: dir === "left" ? anchorFor(item, Math.min(viewFrom, item.start)) : anchorFor(item, viewFrom),
  };
}

/**
 * The scroll offset along time that shows `item` (with `margin` pixels of room), as little a move as it
 * takes from `scrollX`: an item longer than the view shows its start.
 */
export function revealTime(item: TimeItem, scale: TimeScale, scrollX: number, width: number, margin: number): number {
  const x0 = scale.toPx(item.start);
  const x1 = scale.toPx(item.end);
  if (x1 - x0 > width - 2 * margin)
    return x0 < scrollX + margin || x0 > scrollX + width - margin ? x0 - margin : scrollX;
  if (x0 < scrollX + margin) return x0 - margin;
  if (x1 > scrollX + width - margin) return x1 - width + margin;
  return scrollX;
}

/** The scroll offset along rows that shows `row` with `margin` rows of room before and after it. */
export function revealRow(rows: RowLayout, row: number, scrollY: number, height: number, margin: number): number {
  const top = rows.top(Math.max(0, row - margin));
  const bottom = rows.top(Math.min(rows.count - 1, row + margin)) + rows.height(Math.min(rows.count - 1, row + margin));
  if (top < scrollY) return top;
  if (bottom > scrollY + height) return bottom - height;
  return scrollY;
}

/** The item of `row` at time `t` (else the nearest one) in its first or last lane, among those at that time. */
function laneAt<T extends TimeItem>(
  schedule: Schedule<T>,
  row: number,
  t: number,
  end: "first" | "last",
): T | undefined {
  let here = schedule.inRange(row, t, t + 1);
  if (here.length === 0) {
    const near = schedule.at(row, t);
    if (!near) return undefined;
    here = schedule.inRange(row, near.start, near.start + 1);
  }
  let best: T | undefined;
  for (const item of here) {
    const lane = item.lane ?? 0;
    if (!best || (end === "first" ? lane < (best.lane ?? 0) : lane > (best.lane ?? 0))) best = item;
  }
  return best;
}

/**
 * The focus after an arrow on a timeline whose rows stack the items that overlap in lanes (`packLanes`:
 * a day's releases one above the other), or `null` when there is nowhere to go. Up and Down go to the
 * lane above or below at the time the focus keeps (the anchor), then on to the row above or below (its
 * last lane going up, its first going down), passing over rows with nothing in them; Left and Right go
 * to the nearest item that starts before or after the focused one in its row, the one in the nearest
 * lane when several start then, so a held Right runs along a lane and never steps up and down a stack.
 */
export function moveLaneFocus<T extends TimeItem>(
  schedule: Schedule<T>,
  focus: TimeFocus<T>,
  dir: Direction,
): TimeFocus<T> | null {
  const cur = focus.item;
  if (!cur) {
    const item = laneAt(schedule, focus.row, focus.anchor, "first");
    return item ? { row: focus.row, item, anchor: focus.anchor } : null;
  }
  const lane = cur.lane ?? 0;
  if (dir === "left" || dir === "right") {
    let best: T | undefined;
    for (const item of schedule.items(focus.row)) {
      if (dir === "left" ? item.start >= cur.start : item.start <= cur.start) continue;
      if (!best) {
        best = item;
        continue;
      }
      const d = Math.abs(item.start - cur.start) - Math.abs(best.start - cur.start);
      if (d < 0 || (d === 0 && Math.abs((item.lane ?? 0) - lane) < Math.abs((best.lane ?? 0) - lane))) best = item;
    }
    return best ? { row: focus.row, item: best, anchor: best.start } : null;
  }
  const up = dir === "up";
  // Another lane of the same row, at the anchor.
  let inRow: T | undefined;
  for (const item of schedule.inRange(focus.row, focus.anchor, focus.anchor + 1)) {
    const l = item.lane ?? 0;
    if (up ? l >= lane : l <= lane) continue;
    if (!inRow || (up ? l > (inRow.lane ?? 0) : l < (inRow.lane ?? 0))) inRow = item;
  }
  if (inRow) return { row: focus.row, item: inRow, anchor: focus.anchor };
  for (let row = focus.row + (up ? -1 : 1); row >= 0 && row < schedule.rows; row += up ? -1 : 1) {
    const item = laneAt(schedule, row, focus.anchor, up ? "last" : "first");
    if (item) return { row, item, anchor: focus.anchor };
  }
  return null;
}
