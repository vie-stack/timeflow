// Days on a timeline: a calendar's local days, which are not all 24 hours long where the clocks change.
// A day timeline lays its days out evenly (one column each), so it counts in day indexes from its first
// day, and gives each item the whole days it touches. Plain functions on epoch milliseconds, in the
// device's own time zone (the `Date` the platform gives). No framework, no DOM.

import { DAY } from "./time-scale";

/** The local midnight that starts the day holding `t`. */
export function startOfDay(t: number): number {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** The local midnight `days` days after the day holding `t` (before it when `days` is negative). */
export function addDays(t: number, days: number): number {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days).getTime();
}

/**
 * How many days the day holding `t` comes after the day holding `origin` (negative before it). A day an
 * hour shorter or longer where the clocks change still counts one.
 */
export function dayIndex(origin: number, t: number): number {
  return Math.round((startOfDay(t) - startOfDay(origin)) / DAY);
}

/** How many days `[from, to)` covers: the days from the one holding `from` to the one holding `to - 1`. */
export function dayCount(from: number, to: number): number {
  return to <= from ? 0 : dayIndex(from, to - 1) + 1;
}

/** The local midnights of the days from the day holding `from` to the one holding `to - 1`. */
export function daysIn(from: number, to: number): number[] {
  const out: number[] = [];
  const n = dayCount(from, to);
  for (let i = 0; i < n; i++) out.push(addDays(from, i));
  return out;
}

/**
 * The whole days an item from `start` to `end` touches, as indexes from `origin`'s day: `[first, last)`.
 * An item of no length (a release on a day, given as its midnight twice) still takes its day.
 */
export function daySpan(origin: number, start: number, end: number): [number, number] {
  const first = dayIndex(origin, start);
  const last = end > start ? dayIndex(origin, end - 1) + 1 : first + 1;
  return [first, Math.max(first + 1, last)];
}

/**
 * A date written as `YYYY-MM-DD` (an API's date, a calendar's day) as the local midnight that starts it,
 * or `NaN` when it is not one.
 */
export function parseDay(date: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime() : NaN;
}
