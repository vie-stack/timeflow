import { describe, expect, it } from "vitest";
import {
  createSchedule,
  drawWindow,
  moveFocus,
  moveLaneFocus,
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

describe("lanes navigation", () => {
  // Day 0: three items stacked; day 1: one; day 3: two. Row 1 empty; row 2 one long item.
  const d = (id: number, row: number, from: number, to: number): TimeItem => ({
    id,
    row,
    start: from * DAY,
    end: to * DAY,
    title: `#${id}`,
    kind: 0,
  });
  const s = createSchedule(3);
  s.add([d(1, 0, 0, 1), d(2, 0, 0, 1), d(3, 0, 0, 1), d(4, 0, 1, 2), d(5, 0, 3, 4), d(6, 0, 3, 4), d(7, 2, 0, 5)]);
  packLanes(s.items(0));
  packLanes(s.items(2));
  const at = (id: number): TimeFocus => {
    const item = s
      .items(0)
      .concat(s.items(2))
      .find((i) => i.id === id)!;
    return { row: item.row, item, anchor: item.start };
  };
  it("runs along a lane on Left and Right, never up a stack", () => {
    expect(moveLaneFocus(s, at(3), "right")?.item?.id).toBe(4);
    expect(moveLaneFocus(s, at(4), "right")?.item?.id).toBe(5);
    expect(moveLaneFocus(s, at(4), "left")?.item?.id).toBe(1);
    expect(moveLaneFocus(s, at(6), "left")?.item?.id).toBe(4);
    expect(moveLaneFocus(s, at(1), "left")).toBeNull();
  });
  it("goes through the lanes, then the rows, passing over an empty one", () => {
    expect(moveLaneFocus(s, at(1), "down")?.item?.id).toBe(2);
    expect(moveLaneFocus(s, at(3), "down")?.item?.id).toBe(7);
    const up = moveLaneFocus(s, at(7), "up")!;
    expect(up.item?.id).toBe(3);
    expect(moveLaneFocus(s, at(2), "up")?.item?.id).toBe(1);
    expect(moveLaneFocus(s, at(1), "up")).toBeNull();
  });
  it("keeps the time on Up and Down", () => {
    const f = moveLaneFocus(s, { row: 2, item: s.items(2)[0], anchor: 3 * DAY }, "up")!;
    expect(f.item?.id).toBe(6);
    expect(f.anchor).toBe(3 * DAY);
  });
  it("lays a header band above each row's lanes", () => {
    const rows = rowLayout([1, 3], 100, 40);
    expect(rows.top(1)).toBe(140);
    expect(rows.height(1)).toBe(340);
    expect(rows.header).toBe(40);
  });
});
