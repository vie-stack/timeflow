// A generated TV guide: channels times days of programs, the same for the same seed. Each channel's
// week is made once, the first time a range asks for it, so a first screen makes only its rows.

import type { Range, RangeSource } from "../loader";
import type { TimeItem } from "../schedule";
import { DAY, MINUTE } from "../time-scale";

/** A seeded random number generator (mulberry32): numbers in [0, 1). */
export function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST = [
  "Northern",
  "Silent",
  "Golden",
  "Last",
  "Hidden",
  "Wild",
  "Little",
  "Electric",
  "Midnight",
  "Paper",
  "Broken",
  "Open",
  "Distant",
  "Salt",
  "Copper",
  "Glass",
  "Quiet",
  "Endless",
  "Morning",
  "Secret",
];
const SECOND = [
  "Lights",
  "Harbor",
  "Kitchen",
  "Planet",
  "Garden",
  "Road",
  "Files",
  "Hour",
  "Season",
  "Line",
  "Valley",
  "Club",
  "Story",
  "Market",
  "Coast",
  "Signal",
  "Island",
  "Report",
  "League",
  "Train",
];
const KINDS = ["News", "Movie", "Series", "Sport", "Kids", "Documentary", "Music", "Talk"];
/** Program lengths in minutes, the common ones more often. */
const LENGTHS = [5, 10, 15, 25, 30, 30, 30, 30, 45, 45, 60, 60, 60, 90, 120, 150];

export const KIND_NAMES: readonly string[] = KINDS;

/** A channel of the guide. */
export interface Channel {
  index: number;
  number: number;
  name: string;
}

export interface GuideOptions {
  channels: number;
  days: number;
  /** The guide's first midnight (epoch ms). */
  origin: number;
  seed?: number;
  /** Delay of each `loadRange`, ms (a network). Default 0: resolved on the next microtask. */
  latency?: number;
  /** Every tenth channel also gets items that overlap (a calendar's case: lanes). Default false. */
  overlap?: boolean;
}

export interface Guide extends RangeSource {
  readonly channels: readonly Channel[];
  readonly from: number;
  readonly to: number;
  /** Every program of the guide (makes every channel's week). */
  all(): TimeItem[];
  /** How many channel weeks were made so far. */
  readonly made: number;
}

export function createGuide(options: GuideOptions): Guide {
  const seed = options.seed ?? 1;
  const from = options.origin;
  const to = from + options.days * DAY;
  const channels: Channel[] = [];
  for (let i = 0; i < options.channels; i++) {
    const r = random(seed * 7919 + i);
    channels.push({
      index: i,
      number: 101 + i,
      name: `${FIRST[Math.floor(r() * FIRST.length)]} ${["TV", "One", "HD", "Plus", "24", "Max"][i % 6]}`,
    });
  }
  const weeks = new Map<number, TimeItem[]>();
  const week = (row: number): TimeItem[] => {
    let items = weeks.get(row);
    if (items) return items;
    items = [];
    const r = random(seed * 104729 + row * 31);
    // News channels run short items, movie channels long ones.
    const bias = r();
    let t = from - Math.floor(r() * 6) * 5 * MINUTE;
    let n = 0;
    while (t < to) {
      let len = LENGTHS[Math.floor(r() * LENGTHS.length)]!;
      if (bias > 0.8) len = Math.max(len, 60);
      if (bias < 0.15) len = Math.min(len, 30);
      const end = t + len * MINUTE;
      items.push({
        id: row * 100_000 + n++,
        row,
        start: t,
        end,
        title: `${FIRST[Math.floor(r() * FIRST.length)]} ${SECOND[Math.floor(r() * SECOND.length)]}`,
        kind: Math.floor(r() * KINDS.length),
      });
      t = end;
    }
    if (options.overlap && row % 10 === 9) {
      // A second and third feed now and then, over the main one.
      for (let k = 0; k < options.days * 6; k++) {
        const start = from + Math.floor((r() * (to - from)) / (15 * MINUTE)) * 15 * MINUTE;
        items.push({
          id: row * 100_000 + n++,
          row,
          start,
          end: start + (30 + Math.floor(r() * 6) * 15) * MINUTE,
          title: `Extra ${SECOND[Math.floor(r() * SECOND.length)]}`,
          kind: 3,
        });
      }
      items.sort((a, b) => a.start - b.start || a.id - b.id);
    }
    weeks.set(row, items);
    return items;
  };
  const slice = (range: Range): TimeItem[] => {
    const out: TimeItem[] = [];
    for (let row = range.rowFrom; row < range.rowTo; row++)
      for (const item of week(row)) if (item.end > range.from && item.start < range.to) out.push(item);
    return out;
  };
  return {
    channels,
    from,
    to,
    get made() {
      return weeks.size;
    },
    all() {
      const out: TimeItem[] = [];
      for (let row = 0; row < options.channels; row++) for (const item of week(row)) out.push(item);
      return out;
    },
    loadRange(range) {
      const latency = options.latency ?? 0;
      return latency > 0
        ? new Promise((resolve) => setTimeout(() => resolve(slice(range)), latency))
        : Promise.resolve().then(() => slice(range));
    },
  };
}
