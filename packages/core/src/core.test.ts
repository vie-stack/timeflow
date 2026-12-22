import { describe, expect, it } from "vitest";
import { createGuide } from "./sample";
import {
  createRangeLoader,
  createSchedule,
  drawWindow,
  moveFocus,
  packLanes,
  revealRow,
  revealTime,
  rowLayout,
  timeScale,
  zoomAbout,
  DAY,
  HOUR,
  MINUTE,
  type TimeFocus,
  type TimeItem,
} from "./index";

const item = (id: number, row: number, start: number, end: number): TimeItem => ({
  id,
  row,
  start: start * MINUTE,
  end: end * MINUTE,
  title: `#${id}`,
  kind: 0,
});

describe("time scale", () => {
  it("maps time to pixels and back, and keeps a time in place across a zoom", () => {
    const s = timeScale(0, 8);
    expect(s.toPx(15 * MINUTE)).toBe(120);
    expect(s.toTime(120)).toBe(15 * MINUTE);
    const z = timeScale(0, 24);
    // 30 minutes at 300 px from the view's start before and after.
    const scroll = zoomAbout(z, 30 * MINUTE, 300);
    expect(z.toPx(30 * MINUTE) - scroll).toBe(300);
  });
});

describe("schedule", () => {
  const s = createSchedule(2);
  s.add([item(3, 0, 60, 90), item(1, 0, 0, 30), item(2, 0, 30, 60), item(4, 1, 0, 120)]);
  it("keeps rows sorted and finds the items in a range", () => {
    expect(s.items(0).map((i) => i.id)).toEqual([1, 2, 3]);
    expect(s.inRange(0, 29 * MINUTE, 61 * MINUTE).map((i) => i.id)).toEqual([1, 2, 3]);
    expect(s.inRange(0, 30 * MINUTE, 60 * MINUTE).map((i) => i.id)).toEqual([2]);
  });
  it("finds the item at a time, else the nearest", () => {
    expect(s.at(0, 45 * MINUTE)?.id).toBe(2);
    expect(s.at(0, 200 * MINUTE)?.id).toBe(3);
    expect(s.at(1, 10 * MINUTE)?.id).toBe(4);
  });
  it("adds an item once", () => {
    s.add([item(1, 0, 0, 30)]);
    expect(s.size).toBe(4);
  });
});

describe("lanes", () => {
  it("packs overlapping items in as few lanes as overlap at once", () => {
    const items = [item(1, 0, 0, 60), item(2, 0, 30, 90), item(3, 0, 60, 120), item(4, 0, 70, 80)];
    expect(packLanes(items)).toBe(3);
    expect(items.map((i) => i.lane)).toEqual([0, 1, 0, 2]);
  });
  it("lays rows out by their lanes and finds the rows in a band", () => {
    const rows = rowLayout([1, 2, 1], 100);
    expect(rows.top(2)).toBe(300);
    expect(rows.total).toBe(400);
    expect(rows.rowAt(250)).toBe(1);
    expect(rows.rowsIn(150, 350)).toEqual([1, 3]);
  });
});

describe("window", () => {
  it("snaps to buckets, so a small scroll keeps the same window", () => {
    const scale = timeScale(0, 8);
    const rows = rowLayout(
      Array.from({ length: 200 }, () => 1),
      96,
    );
    const a = drawWindow({ scrollX: 1000, scrollY: 960, width: 1600, height: 900 }, scale, rows, 0, 7 * DAY);
    const b = drawWindow({ scrollX: 1010, scrollY: 970, width: 1600, height: 900 }, scale, rows, 0, 7 * DAY);
    expect(b).toEqual(a);
    expect(a.from % HOUR).toBe(0);
    expect(a.rowFrom % 4).toBe(0);
    expect(a.rowFrom).toBeLessThanOrEqual(10 - 4);
  });
});

describe("navigation", () => {
  const s = createSchedule(3);
  s.add([
    item(1, 0, 0, 30),
    item(2, 0, 30, 90),
    item(3, 1, 0, 50),
    item(4, 1, 50, 60),
    item(5, 1, 60, 120),
    item(6, 2, 0, 120),
  ]);
  it("keeps the time on Up and Down, so a held key runs down one column of time", () => {
    let f: TimeFocus = { row: 0, item: s.items(0)[1], anchor: 30 * MINUTE };
    f = moveFocus(s, f, "down", 0)!;
    expect(f.item?.id).toBe(3);
    f = moveFocus(s, f, "down", 0)!;
    expect(f.item?.id).toBe(6);
    f = moveFocus(s, f, "up", 0)!;
    expect(f.item?.id).toBe(3);
    expect(moveFocus(s, { row: 0, item: s.items(0)[0], anchor: 0 }, "up", 0)).toBeNull();
  });
  it("moves along the row and sets the anchor on Left and Right", () => {
    const f = moveFocus(s, { row: 1, item: s.items(1)[0], anchor: 0 }, "right", 0)!;
    expect(f.item?.id).toBe(4);
    expect(f.anchor).toBe(50 * MINUTE);
    expect(moveFocus(s, f, "down", 0)?.item?.id).toBe(6);
  });
  it("scrolls as little as it takes to show an item and a row", () => {
    const scale = timeScale(0, 10);
    expect(revealTime(item(9, 0, 100, 110), scale, 0, 800, 40)).toBe(1100 - 800 + 40);
    expect(revealTime(item(9, 0, 10, 20), scale, 0, 800, 40)).toBe(0);
    const rows = rowLayout(
      Array.from({ length: 20 }, () => 1),
      100,
    );
    expect(revealRow(rows, 10, 0, 500, 1)).toBe(1200 - 500);
  });
});

describe("loader and generated guide", () => {
  it("loads each chunk once and fills the schedule", async () => {
    const guide = createGuide({ channels: 40, days: 7, origin: 0 });
    const schedule = createSchedule(40);
    let loads = 0;
    const loader = createRangeLoader({
      source: { loadRange: (r) => (loads++, guide.loadRange(r)) },
      schedule,
      origin: 0,
    });
    const win = { rowFrom: 0, rowTo: 12, from: 0, to: 4 * HOUR };
    loader.ensure(win);
    loader.ensure(win);
    expect(loader.pending).toBe(loads);
    await new Promise((r) => setTimeout(r, 0));
    expect(loader.pending).toBe(0);
    expect(loader.loaded(5, HOUR)).toBe(true);
    expect(schedule.inRange(5, 0, 4 * HOUR).length).toBeGreaterThan(1);
    expect(guide.made).toBe(20);
  });
  it("makes 200 channels times 7 days of programs, the same each time", () => {
    const a = createGuide({ channels: 200, days: 7, origin: 0 }).all();
    const b = createGuide({ channels: 200, days: 7, origin: 0 }).all();
    expect(a.length).toBeGreaterThan(30_000);
    expect(a.length).toBeLessThan(60_000);
    expect(a.length).toBe(b.length);
    expect(a[1234]).toEqual(b[1234]);
  });
});
