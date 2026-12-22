// The schedule index: per row (a channel, a resource), its items sorted by start, found by binary
// search. An EPG's items do not overlap in a row; a calendar's may, and `lanes.ts` packs those.

/** One item on the timeline: a program, an event, a booking. */
export interface TimeItem {
  /** Unique across the schedule. */
  id: number;
  /** The row it is on. */
  row: number;
  /** Start and end, epoch milliseconds; `end > start`. */
  start: number;
  end: number;
  title: string;
  /** An app's category (genre), for its color. */
  kind: number;
  /** The lane in its row (0 without overlaps): set by `packLanes`. */
  lane?: number;
}

/** A row's items, sorted by start. */
export interface Schedule<T extends TimeItem = TimeItem> {
  /** How many rows there are. */
  readonly rows: number;
  /** The items of `row` sorted by start (do not change the array). */
  items(row: number): readonly T[];
  /** Adds items (from a range just loaded): each row stays sorted; an item already there (by id) is skipped. */
  add(items: readonly T[]): void;
  /** The items of `row` that overlap `[from, to)`, in order. */
  inRange(row: number, from: number, to: number): T[];
  /** The index in `items(row)` of the first item that ends after `t`, or `items(row).length`. */
  firstEndingAfter(row: number, t: number): number;
  /** The item of `row` that holds time `t`, else the nearest to it (by distance), or undefined in an empty row. */
  at(row: number, t: number): T | undefined;
  /** How many items the schedule holds. */
  readonly size: number;
}

/** The first index in `items` (sorted by start, not overlapping) of an item that ends after `t`. */
function firstEnd(items: readonly TimeItem[], t: number, maxDuration: number): number {
  // Sorted by start; with overlaps the ends are not sorted, so search on start - maxDuration.
  let lo = 0;
  let hi = items.length;
  const from = t - maxDuration;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (items[mid]!.start <= from) lo = mid + 1;
    else hi = mid;
  }
  while (lo < items.length && items[lo]!.end <= t) lo++;
  return lo;
}

/** An empty schedule of `rows` rows. */
export function createSchedule<T extends TimeItem = TimeItem>(rows: number): Schedule<T> {
  const byRow: T[][] = [];
  for (let i = 0; i < rows; i++) byRow.push([]);
  const ids = new Set<number>();
  // The longest item in each row: what the start-sorted search must look back by.
  const longest = new Float64Array(rows);
  let size = 0;
  const schedule: Schedule<T> = {
    rows,
    get size() {
      return size;
    },
    items: (row) => byRow[row] ?? [],
    add(items) {
      const touched = new Set<number>();
      for (const item of items) {
        if (ids.has(item.id) || item.row < 0 || item.row >= rows) continue;
        ids.add(item.id);
        byRow[item.row]!.push(item);
        touched.add(item.row);
        longest[item.row] = Math.max(longest[item.row]!, item.end - item.start);
        size++;
      }
      touched.forEach((row) => byRow[row]!.sort((a, b) => a.start - b.start || a.id - b.id));
    },
    firstEndingAfter: (row, t) => firstEnd(byRow[row] ?? [], t, longest[row] ?? 0),
    inRange(row, from, to) {
      const items = byRow[row];
      if (!items) return [];
      const out: T[] = [];
      for (let i = firstEnd(items, from, longest[row]!); i < items.length && items[i]!.start < to; i++)
        if (items[i]!.end > from) out.push(items[i]!);
      return out;
    },
    at(row, t) {
      const items = byRow[row];
      if (!items || items.length === 0) return undefined;
      const i = firstEnd(items, t, longest[row]!);
      const after = items[i];
      if (after && after.start <= t) return after;
      const before = items[i - 1];
      if (!after) return before;
      if (!before) return after;
      return t - before.end <= after.start - t ? before : after;
    },
  };
  return schedule;
}
