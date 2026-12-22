// Range-based lazy loading: the timeline asks for what its window needs, in chunks (a block of rows
// times a stretch of time), each asked for once; what comes in goes into the schedule. A chunk that
// failed may be asked for again. No AbortController (an old TV's browser has none): a chunk that is no
// longer wanted is still added when it comes, which costs nothing to draw.

import type { Schedule, TimeItem } from "./schedule";
import type { DrawWindow } from "./window";

/** A range of the timeline to load. */
export interface Range {
  from: number;
  to: number;
  rowFrom: number;
  rowTo: number;
}

/** Where the items come from: an API, a file, a generator. */
export interface RangeSource<T extends TimeItem = TimeItem> {
  /** The items that overlap `[from, to)` on rows `[rowFrom, rowTo)`; an item may come in several ranges (it is added once). */
  loadRange(range: Range): Promise<readonly T[]>;
}

export interface RangeLoaderOptions<T extends TimeItem> {
  source: RangeSource<T>;
  schedule: Schedule<T>;
  /** Rows per chunk. Default 20. */
  rowBlock?: number;
  /** Time per chunk, ms. Default 6 hours. */
  chunk?: number;
  /** Where chunk times are counted from (a midnight). Default 0. */
  origin?: number;
  /** Called after a chunk's items went into the schedule (redraw what shows). */
  onLoad?: (range: Range) => void;
  /** Called when a chunk fails. */
  onError?: (range: Range, error: unknown) => void;
}

export interface RangeLoader {
  /** Asks for every chunk `window` crosses (and `ahead` chunks of time beyond each end) that is not in or on its way. */
  ensure(window: DrawWindow, ahead?: number): void;
  /** Whether the chunk that holds `row` at time `t` is in. */
  loaded(row: number, t: number): boolean;
  /** Chunks on their way. */
  readonly pending: number;
  /** Chunks asked for so far. */
  readonly requested: number;
}

export function createRangeLoader<T extends TimeItem>(options: RangeLoaderOptions<T>): RangeLoader {
  const rowBlock = options.rowBlock ?? 20;
  const chunk = options.chunk ?? 6 * 3_600_000;
  const origin = options.origin ?? 0;
  // A chunk's state by key: 1 on its way, 2 in.
  const state = new Map<string, 1 | 2>();
  let pending = 0;
  let requested = 0;
  const key = (block: number, c: number) => block * 1e6 + c + "";
  const load = (block: number, c: number) => {
    const k = key(block, c);
    if (state.has(k)) return;
    state.set(k, 1);
    pending++;
    requested++;
    const range: Range = {
      from: origin + c * chunk,
      to: origin + (c + 1) * chunk,
      rowFrom: block * rowBlock,
      rowTo: Math.min(options.schedule.rows, (block + 1) * rowBlock),
    };
    options.source.loadRange(range).then(
      (items) => {
        pending--;
        state.set(k, 2);
        options.schedule.add(items);
        options.onLoad?.(range);
      },
      (error) => {
        pending--;
        state.delete(k);
        options.onError?.(range, error);
      },
    );
  };
  return {
    ensure(win, ahead = 1) {
      const b0 = Math.floor(win.rowFrom / rowBlock);
      const b1 = Math.ceil(win.rowTo / rowBlock);
      const c0 = Math.floor((win.from - origin) / chunk) - ahead;
      const c1 = Math.ceil((win.to - origin) / chunk) + ahead;
      // The middle of the window first: what shows comes in before what is ahead.
      const mid = (c0 + c1) >> 1;
      for (let d = 0; d <= c1 - c0; d++) {
        const c = d % 2 ? mid - ((d + 1) >> 1) : mid + (d >> 1);
        if (c < c0 || c >= c1) continue;
        for (let b = b0; b < b1; b++) load(b, c);
      }
    },
    loaded: (row, t) => state.get(key(Math.floor(row / rowBlock), Math.floor((t - origin) / chunk))) === 2,
    get pending() {
      return pending;
    },
    get requested() {
      return requested;
    },
  };
}
