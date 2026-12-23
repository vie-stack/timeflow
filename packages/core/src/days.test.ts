import { describe, expect, it } from "vitest";
import { addDays, dayCount, dayIndex, daySpan, daysIn, parseDay, startOfDay } from "./days";
import { HOUR } from "./time-scale";

const day = (y: number, m: number, d: number, h = 0) => new Date(y, m - 1, d, h).getTime();

describe("days", () => {
  it("finds a day's local midnight and the days after it", () => {
    expect(startOfDay(day(2026, 12, 22, 15))).toBe(day(2026, 12, 22));
    expect(addDays(day(2026, 12, 30, 9), 3)).toBe(day(2027, 1, 2));
    expect(addDays(day(2026, 3, 1), -1)).toBe(day(2026, 2, 28));
  });
  it("counts days by the calendar, whatever their length", () => {
    expect(dayIndex(day(2026, 12, 22, 23), day(2026, 12, 23, 1))).toBe(1);
    expect(dayIndex(day(2026, 12, 22), day(2026, 12, 20))).toBe(-2);
    // A day one hour longer or shorter (a clock change in the device's zone) still counts one.
    const start = day(2026, 1, 1);
    expect(dayIndex(start, addDays(start, 200) + HOUR / 2)).toBe(200);
    expect(dayCount(day(2026, 12, 22), day(2027, 3, 22))).toBe(90);
    expect(daysIn(day(2026, 12, 31, 12), day(2027, 1, 2, 1))).toEqual([
      day(2026, 12, 31),
      day(2027, 1, 1),
      day(2027, 1, 2),
    ]);
  });
  it("gives an item the whole days it touches, a moment its day", () => {
    const o = day(2026, 12, 22);
    expect(daySpan(o, day(2026, 12, 25), day(2026, 12, 25))).toEqual([3, 4]);
    expect(daySpan(o, day(2026, 12, 25, 20), day(2026, 12, 27))).toEqual([3, 5]);
    expect(daySpan(o, day(2026, 12, 25, 20), day(2026, 12, 27, 1))).toEqual([3, 6]);
  });
  it("reads a YYYY-MM-DD date as its local midnight", () => {
    expect(parseDay("2027-01-05")).toBe(day(2027, 1, 5));
    expect(parseDay("soon")).toBeNaN();
  });
});
