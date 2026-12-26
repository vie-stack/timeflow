// A day timeline on the kit: a ruler of days along the top (today marked), a column (or, on a narrow
// screen, a band over each row) naming the rows, and each row's items placed on the days they touch,
// the items of a day that overlap stacked in lanes. One Focusable takes the keys: the arrows move the
// focus with the core's lane moves (Up and Down keep the day), the ring is one box tight around the
// focused item, and the scroll eases after it on the adapter's frames. A finger or the mouse drags it
// both ways and flings it; the wheel scrolls it (along the days when the rows all show, or with Shift).
// Each gesture scrolls one axis (`axisLock`): the one its first movement takes, until it ends.
// Only the rows and the weeks near the view are made: a scroll moves one box a frame, and items are
// made or dropped a week at a time.
import { For, Show, createEffect, createMemo, createSignal, onCleanup, untrack, type Element } from "solid-js";
import {
  Box,
  Focusable,
  Image,
  Text,
  useAnnounce,
  useFocusVisible,
  useHost,
  useReducedMotion,
  useTheme,
  type Color,
  type HostKeyEvent,
  type HostNode,
  type HostPointerEvent,
  type ThemeTokens,
} from "@tv-ui/component";
import type { HostGesturePointer, HostWheelEvent } from "@tv-ui/base";
import {
  TOUCH_INERTIA_TIME,
  INERTIA_TIME,
  inertia,
  releaseVelocity,
  resample,
  type DragSample,
} from "@tv-ui/core/scroll-bar";
import { HOVER_FILL_TINT, hoverTint, imageRing, linkHoverColor, skeletonColor, withAlpha } from "@tv-ui/core";
import {
  DAY,
  clamp,
  createSchedule,
  dayCount,
  dayIndex,
  daySpan,
  drawWindow,
  moveLaneFocus,
  packLanes,
  revealTime,
  rowLayout,
  sameWindow,
  startOfDay,
  addDays,
  chooseAxis,
  timeScale,
  wheelAxisLock,
  type Axis,
  type Direction,
  type DrawWindow,
  type Schedule,
  type Time,
  type TimeFocus,
  type TimeItem,
} from "@js-stack/timeflow";

/** A row of the timeline: a channel, a show, a resource. */
export interface TimelineRow {
  /** Tells the rows apart (kept across new row objects: a language switch). */
  id: string | number;
  /** Its name, in the column (or the band) at its left. */
  title: string;
  /** A second line under the name (how many items, a channel's number). */
  subtitle?: string;
}

/** An item on the timeline, placed on the whole days it touches. */
export interface TimelineEntry {
  /** Unique among the items, and the same for the same item in new data (the focus stays on it). */
  id: string | number;
  /** The index of its row in `rows`. */
  row: number;
  /** When it starts and ends (epoch ms); it takes every day it touches, a moment (`end === start`) its day. */
  start: Time;
  end: Time;
  /** Its title: three lines at most, two with a subtitle; a word wider than the item's text is cut between characters. */
  title: string;
  /** A line under the title, in the muted color (a year, a genre, an episode's name). */
  subtitle?: string;
  /** A picture at its left (a poster: 2:3), as tall as the item less its padding (`itemPadding`), at most a third of a day wide. */
  image?: string;
}

/** What an app can do to a timeline it holds (the timeline's `control` prop). */
export interface TimelineControl<E extends TimelineEntry = TimelineEntry> {
  /** Eases the view to show the day holding `t` at its start (at once with `instant`). */
  scrollToDay(t: Time, instant?: boolean): void;
  /** Focuses the item `id` (a row's, when the timeline does not hold the focus: the next time it does) and shows it. */
  focusItem(id: string | number, instant?: boolean): void;
  /** The item the focus is on, or was on last. */
  focused(): E | undefined;
  /**
   * The item at a point of the stage (what a right click is over), if any. Needs an adapter that knows a
   * node's place (`bounds`): without one, always undefined.
   */
  itemAt(x: number, y: number): E | undefined;
  /** The scroll, in pixels, and its limits. */
  scroll(): { x: number; y: number; maxX: number; maxY: number };
}

/** The texts of a day on the ruler. */
export interface DayText {
  /** The weekday, short ("Mon"). */
  weekday: string;
  /** The day of the month ("22"). */
  day: string;
}

/** What `itemTitle` draws an item's title from. Every field is read in place. */
export interface TimelineItemTitle {
  /** The item's title. */
  readonly text: string;
  /** The room for it, in stage pixels. */
  readonly width: number;
  /** The most lines the item has room for: 3, or 2 above a subtitle. */
  readonly lines: number;
  /** The timeline's color for it now: the link color under the mouse. */
  readonly color: Color;
  /** Whether the item is focused with its focus look showing, or under the mouse. */
  readonly active: boolean;
}

export interface TimelineProps<E extends TimelineEntry = TimelineEntry> {
  /** The rows, top to bottom. */
  rows: readonly TimelineRow[];
  /** The items; an item whose `row` is not a row's index is left out. New items keep the focus on the same `id`. */
  items: readonly E[];
  /** The first day shown (the day holding it). Read once. */
  from: Time;
  /** The end of the last day shown (exclusive). Read once. */
  to: Time;
  /** Now: its day is marked as today, and the view starts there. Default `Date.now()`. Read once. */
  now?: Time;
  /** The timeline's size, in stage pixels. Read once. */
  width: number;
  height: number;
  /** A day's width. Default: 11 times the theme's small text size. Read once. */
  dayWidth?: number;
  /** A lane's height (an item's, with its gap). Default: four lines of the small text and their padding. Read once. */
  laneHeight?: number;
  /** The width of the column naming the rows; 0 puts each name in a band over its row instead (a phone). Default: 7 times the body text's size (a short name on one line, a show's on two or three). Read once. */
  labelWidth?: number;
  /**
   * How far past its box, in stage pixels, the days scroll on each side: `start` at the left, `end` at the
   * right (a number for both). The ruler's days and the items show that far beyond the box as they scroll
   * past it, so a timeline placed inside a page's side inset runs under the inset to the screen's edges, as
   * a row of cards does, while at rest the first day starts at the box and, scrolled to the end, the last
   * day ends at it. The focused item is still brought inside the box. With a column of row names
   * (`labelWidth` above 0) the days never pass under it: `start` is ignored. Default 0. Read once.
   */
  bleed?: TimelineBleed;
  /** A day's texts on the ruler. Default: the platform's own short weekday and day, in `locale`. */
  dayText?: (day: Time) => DayText;
  /** A month's name on the ruler, at its first day and at the view's start ("December 2026"). Default: the platform's, in `locale`. */
  monthText?: (day: Time) => string;
  /** The locale of the default texts (a BCP 47 tag). Default the platform's. */
  locale?: string;
  /** What the focusable says before the item when it takes the focus ("Upcoming"). */
  label?: string;
  /** What is announced for an item when the focus comes to it. Default: its row, title and subtitle. */
  itemLabel?: (item: E, row: TimelineRow | undefined) => string;
  /**
   * Draws an item's title instead of the timeline's own cut text, for example one that scrolls while
   * `active` when it is too long. Called once per item made; read its props where they draw (`title.text`,
   * `title.active`), since they change in place. It has `width` and at most `lines` lines of the theme's small text.
   * Read once. Default: the title cut with an ellipsis.
   */
  itemTitle?: (title: TimelineItemTitle) => Element;
  /** Takes the focus when it mounts. */
  autofocus?: boolean;
  /** Receives the node that takes the focus (to give it the focus, or to name it an app's first stop). */
  ref?: (node: HostNode) => void;
  /**
   * What a click or a tap on an item does: `"focus"` (default) focuses it, and a press on the item the
   * focus is on chooses it (`onSelect`), as a guide does, so an app can show the focused item's details
   * and actions beside the timeline; `"select"` chooses it at once. OK always chooses the focused item.
   */
  press?: "focus" | "select";
  /**
   * Each drag, fling and wheel gesture scrolls one axis: the one its first movement takes (the larger,
   * once it clearly leads), until the finger or the button lifts, or the wheel rests (a trackpad's
   * momentum included), so a swipe along the days never moves the rows and the other way round. Shift
   * with the wheel still goes along the days. `false` lets a gesture move both. Default `true`. Read once.
   */
  axisLock?: boolean;
  /** Called with the item OK, a click or a tap chose. */
  onSelect?: (item: E) => void;
  /** Called when the focus moves to another item (also when the data's first item gets it). */
  onFocusItem?: (item: E | undefined) => void;
  /** Called with the timeline's control once it is made. */
  control?: (control: TimelineControl<E>) => void;
}

/** The room a timeline's days scroll past its box on each side (`bleed`): a number for both. */
export type TimelineBleed = number | { start?: number; end?: number };

/** A timeline's bleed as numbers: `start` is 0 beside a column of row names, which the days never pass under. */
export function bleedOf(bleed: TimelineBleed | undefined, labelWidth: number): { start: number; end: number } {
  const b = typeof bleed === "number" ? { start: bleed, end: bleed } : (bleed ?? {});
  return { start: labelWidth > 0 ? 0 : Math.max(0, b.start ?? 0), end: Math.max(0, b.end ?? 0) };
}

/** A timeline's layout, read once from its props and the theme: the timeline and its skeleton share it. */
export interface TimelineLayout {
  dayWidth: number;
  laneHeight: number;
  labelWidth: number;
  /** The band over each row's lanes (with `labelWidth` 0), else 0. */
  band: number;
  /** The ruler's height. */
  ruler: number;
  /** The gap around each item inside its lane and day. */
  gap: number;
  /** The room kept around the focused item when the view moves to it. */
  margin: number;
}

/**
 * The layout a timeline with these sizes takes under `theme`. Unset sizes follow the theme's text, so a
 * phone's larger text gets wider days and taller lanes: a day 11 times the small text's size, a lane
 * four small lines and its padding, the names' column 7 times the body text's size.
 */
export function timelineLayout(
  theme: ThemeTokens,
  sizes: { dayWidth?: number; laneHeight?: number; labelWidth?: number } = {},
): TimelineLayout {
  const { sm, md } = theme.typography;
  const gap = theme.spacing.xs;
  const labelWidth = sizes.labelWidth ?? Math.round(md.fontSize * 7);
  return {
    dayWidth: sizes.dayWidth ?? Math.round(sm.fontSize * 11),
    laneHeight: sizes.laneHeight ?? 4 * sm.lineHeight + 3 * theme.spacing.xs + 2 * gap,
    labelWidth,
    band: labelWidth > 0 ? 0 : md.lineHeight + theme.spacing.sm,
    ruler: md.lineHeight + theme.spacing.xs * 2 + sm.lineHeight + md.lineHeight + theme.spacing.sm,
    gap,
    margin: theme.spacing.lg,
  };
}

/**
 * An item's padding, the same on every side (`spacing.sm`): around its picture, between the picture and the
 * text, and after the text, which wraps inside it.
 */
export const itemPadding = (theme: ThemeTokens): number => theme.spacing.sm;

/** The platform's date texts, with a plain fallback where `Intl` is missing or refuses the locale. */
function intlText(
  day: Time,
  locale: string | undefined,
  options: Intl.DateTimeFormatOptions,
  fallback: () => string,
): string {
  try {
    return new Intl.DateTimeFormat(locale, options).format(new Date(day));
  } catch {
    return fallback();
  }
}
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const defaultDayText =
  (locale?: string) =>
  (day: Time): DayText => ({
    weekday: intlText(day, locale, { weekday: "short" }, () => WEEKDAYS[new Date(day).getDay()]!),
    day: String(new Date(day).getDate()),
  });
const defaultMonthText =
  (locale?: string) =>
  (day: Time): string =>
    intlText(day, locale, { month: "long", year: "numeric" }, () => {
      const d = new Date(day);
      return `${d.getMonth() + 1}/${d.getFullYear()}`;
    });

/** An item as the core holds it: on whole days, evenly spaced from the timeline's first day. */
interface Placed<E> extends TimeItem {
  entry: E;
}

/** A week: the time the window snaps to, so items are made and dropped a week at a time. */
const WEEK = 7 * DAY;

export function Timeline<E extends TimelineEntry = TimelineEntry>(props: TimelineProps<E>): Element {
  const theme = useTheme();
  const host = useHost();
  const announce = useAnnounce();
  const focusVisible = useFocusVisible();
  const reduced = useReducedMotion();
  const W = untrack(() => props.width);
  const H = untrack(() => props.height);
  const L = untrack(() => timelineLayout(theme, props));
  const from = untrack(() => startOfDay(props.from));
  const days = untrack(() => Math.max(1, dayCount(from, props.to)));
  const now = untrack(() => props.now ?? Date.now());
  const today = dayIndex(from, now);
  const dayText = untrack(() => props.dayText ?? defaultDayText(props.locale));
  const monthText = untrack(() => props.monthText ?? defaultMonthText(props.locale));
  const gridX = L.labelWidth;
  const gridY = L.ruler;
  const gridW = W - gridX;
  const gridH = H - gridY;
  // The room the days scroll past the box on each side: the clip boxes reach that far, the scroll's range stays the box's.
  const bleed = untrack(() => bleedOf(props.bleed, L.labelWidth));
  const clipX = gridX - bleed.start;
  const clipW = gridW + bleed.start + bleed.end;
  // Evenly spaced days: a day is DAY wide on the core's scale whatever its real length.
  const sc = timeScale(from, L.dayWidth / (DAY / 60_000));
  const end = from + days * DAY;
  const contentW = days * L.dayWidth;

  // Item ids as numbers for the core, the same number for the same id across new data.
  const numbers = new Map<string | number, number>();
  const numberOf = (id: string | number) => {
    let n = numbers.get(id);
    if (n === undefined) numbers.set(id, (n = numbers.size));
    return n;
  };

  interface Model {
    schedule: Schedule<Placed<E>>;
    layout: ReturnType<typeof rowLayout>;
    byId: Map<number, Placed<E>>;
  }
  const model = createMemo<Model>(() => {
    const rows = props.rows.length;
    const schedule = createSchedule<Placed<E>>(rows);
    const placed: Placed<E>[] = [];
    for (const entry of props.items) {
      if (entry.row < 0 || entry.row >= rows) continue;
      const [a, b] = daySpan(from, entry.start, entry.end);
      if (b <= 0 || a >= days) continue;
      const first = Math.max(0, a);
      const last = Math.min(days, b);
      placed.push({
        id: numberOf(entry.id),
        row: entry.row,
        start: from + first * DAY,
        end: from + last * DAY,
        title: entry.title,
        kind: 0,
        entry,
      });
    }
    schedule.add(placed);
    const lanes: number[] = [];
    for (let r = 0; r < rows; r++) lanes.push(packLanes(schedule.items(r)));
    const byId = new Map<number, Placed<E>>();
    for (const p of placed) byId.set(p.id, p);
    return { schedule, layout: rowLayout(lanes, L.laneHeight, L.band), byId };
  });

  // The scroll: plain numbers, the truth, and signals the boxes read.
  let sx = 0;
  let sy = 0;
  let tx = 0;
  let ty = 0;
  const [scrollX, setScrollX] = createSignal(0, { ownedWrite: true });
  const [scrollY, setScrollY] = createSignal(0, { ownedWrite: true });
  const maxX = () => Math.max(0, contentW - gridW);
  const maxY = () => Math.max(0, untrack(model).layout.total - gridH);
  const put = (x: number, y: number) => {
    sx = clamp(x, 0, maxX());
    sy = clamp(y, 0, maxY());
    setScrollX(sx);
    setScrollY(sy);
  };

  const win = createMemo<DrawWindow>(
    () =>
      drawWindow(
        { scrollX: scrollX() - bleed.start, scrollY: scrollY(), width: clipW, height: gridH },
        sc,
        model().layout,
        from,
        end,
        {
          timeBucket: WEEK,
          rowBucket: 4,
          overscan: 0.25,
        },
      ),
    { equals: sameWindow },
  );
  const shownRows = createMemo(() => {
    const w = win();
    const out: number[] = [];
    for (let r = w.rowFrom; r < w.rowTo; r++) out.push(r);
    return out;
  });
  const shownDays = createMemo(() => {
    const w = win();
    const out: number[] = [];
    for (
      let d = Math.max(0, Math.floor((w.from - from) / DAY));
      d < Math.min(days, Math.ceil((w.to - from) / DAY));
      d++
    )
      out.push(d);
    return out;
  });

  // --- the focus ---
  const [focus, setFocus] = createSignal<TimeFocus<Placed<E>> | undefined>(undefined, { ownedWrite: true });
  const [hasFocus, setHasFocus] = createSignal(false, { ownedWrite: true });
  const [hovered, setHovered] = createSignal<number | undefined>(undefined, { ownedWrite: true });
  /** The first item at or after `anchor` in the first row with one, its first lane. */
  const firstFocus = (m: Model, anchor: number): TimeFocus<Placed<E>> | undefined => {
    for (let row = 0; row < m.schedule.rows; row++) {
      const items = m.schedule.items(row);
      if (items.length === 0) continue;
      const i = m.schedule.firstEndingAfter(row, anchor);
      const at = items[Math.min(i, items.length - 1)]!;
      let best = at;
      for (const item of items) if (item.start === at.start && (item.lane ?? 0) < (best.lane ?? 0)) best = item;
      return { row, item: best, anchor: Math.max(anchor, best.start) };
    }
    return undefined;
  };
  // New data: the focus stays on the same item (by id), else the nearest at its day, else the first.
  createEffect(model, (m) => {
    const f = untrack(focus);
    const kept = f?.item && m.byId.get(f.item.id);
    let next: TimeFocus<Placed<E>> | undefined;
    if (kept) next = { row: kept.row, item: kept, anchor: f!.anchor };
    else if (f && f.row < m.schedule.rows)
      next =
        moveLaneFocus(m.schedule, { row: f.row, item: undefined, anchor: f.anchor }, "down") ?? firstFocus(m, f.anchor);
    else next = firstFocus(m, from + Math.max(0, today) * DAY);
    setFocus(next);
    // The view stays where it is; it shows the first focus once, at the start.
    if (!f && next?.item) {
      // Today a quarter of a day in from the view's start, unless the first item lies past the view.
      tx = clamp(
        revealTime(next.item, sc, sc.toPx(from + Math.max(0, today) * DAY) - L.dayWidth / 4, gridW, L.margin),
        0,
        maxX(),
      );
      ty = clamp(m.layout.top(next.row), 0, maxY());
      stop();
      put(tx, ty);
    } else put(sx, sy);
  });
  const focusedEntry = () => focus()?.item?.entry;
  createEffect(
    () => focus()?.item?.id,
    () => {
      untrack(() => props.onFocusItem?.(focusedEntry()));
    },
  );

  // --- motion: the scroll eases to its target on the adapter's frames ---
  let stopMotion: (() => void) | undefined;
  const stop = () => {
    stopMotion?.();
    stopMotion = undefined;
  };
  onCleanup(stop);
  const frames = (fn: (time: number) => void): (() => void) => {
    if (host.frames) return host.frames(fn);
    let id = requestAnimationFrame(function tick(t) {
      id = requestAnimationFrame(tick);
      fn(t);
    });
    return () => cancelAnimationFrame(id);
  };
  // How fast the scroll catches its target: a time constant, shorter while a key is held.
  let tau = 80;
  const ease = () => {
    if (untrack(reduced)) {
      stop();
      put(tx, ty);
      return;
    }
    if (stopMotion) return;
    let last: number | undefined;
    stopMotion = frames((time) => {
      const dt = last === undefined ? 16 : Math.min(50, time - last);
      last = time;
      const k = 1 - Math.exp(-dt / tau);
      let x = sx + (tx - sx) * k;
      let y = sy + (ty - sy) * k;
      if (Math.abs(tx - x) < 0.5) x = tx;
      if (Math.abs(ty - y) < 0.5) y = ty;
      put(x, y);
      if (x === tx && y === ty) stop();
    });
  };
  const reveal = (f: TimeFocus<Placed<E>>, instant = false) => {
    const m = untrack(model);
    if (f.item) tx = clamp(revealTime(f.item, sc, tx, gridW, L.margin), 0, maxX());
    // The focused lane in view, with the row's band above it.
    const top = m.layout.top(f.row);
    const laneTop = top + L.band + (f.item?.lane ?? 0) * L.laneHeight;
    const laneBottom = laneTop + L.laneHeight;
    const rowTop = f.item && (f.item.lane ?? 0) === 0 ? top : laneTop;
    if (rowTop < ty) ty = rowTop;
    else if (laneBottom > ty + gridH) ty = laneBottom - gridH;
    ty = clamp(ty, 0, maxY());
    if (instant) {
      stop();
      put(tx, ty);
    } else ease();
  };

  const rowOf = (row: number) => props.rows[row];
  const labelOf = (item: E) =>
    props.itemLabel
      ? props.itemLabel(item, rowOf(item.row))
      : [rowOf(item.row)?.title, item.title, item.subtitle].filter(Boolean).join(", ");

  const go = (dir: Direction): boolean => {
    const f = focus();
    if (!f) return false;
    const next = moveLaneFocus(untrack(model).schedule, f, dir);
    if (!next) return false;
    setFocus(next);
    reveal(next);
    if (next.item) announce(labelOf(next.item.entry));
    return true;
  };
  const choose = () => {
    const item = focusedEntry();
    if (item) props.onSelect?.(item);
  };
  const onKeyDown = (e: HostKeyEvent): boolean => {
    tau = e.repeat ? 45 : 80;
    switch (e.key) {
      case "ArrowLeft":
        return go("left");
      case "ArrowRight":
        return go("right");
      case "ArrowUp":
        return go("up");
      case "ArrowDown":
        return go("down");
      case "Enter":
        if (!focusedEntry()) return false;
        choose();
        return true;
      default:
        return false;
    }
  };

  // --- the pointer: hover, drag both ways, fling, tap, wheel ---
  /** The item under a point of the grid (the grid's own coordinates), if any. */
  const hit = (x: number, y: number): Placed<E> | undefined => {
    if (x < -bleed.start || y < 0 || x >= gridW + bleed.end || y >= gridH) return undefined;
    const m = untrack(model);
    const cy = sy + y;
    const row = m.layout.rowAt(cy);
    const inLanes = cy - m.layout.top(row) - L.band;
    if (inLanes < 0) return undefined;
    const lane = Math.floor(inLanes / L.laneHeight);
    const t = sc.toTime(sx + x);
    return m.schedule.inRange(row, t, t + 1).find((i) => (i.lane ?? 0) === lane);
  };
  const focusOn = (item: Placed<E>) => {
    setFocus({ row: item.row, item, anchor: item.start });
    tx = sx;
    ty = sy;
  };
  const tap = (item: Placed<E> | undefined) => {
    if (!item) return;
    const same = untrack(focus)?.item?.id === item.id;
    focusOn(item);
    if (same || props.press === "select") props.onSelect?.(item.entry);
  };
  interface Press {
    id: number;
    touch: boolean;
    x0: number;
    y0: number;
    sx0: number;
    sy0: number;
    xs: DragSample[];
    ys: DragSample[];
    moved: boolean;
    /** The axis this gesture scrolls; `"both"` without the lock; undefined until its movement tells. */
    axis: Axis | "both" | undefined;
  }
  const locks = untrack(() => props.axisLock) !== false;
  const wheelLock = wheelAxisLock();
  let press: Press | undefined;
  let follow: (() => void) | undefined;
  const clock = () => performance.now();
  const dragTo = (p: Press, x: number, y: number) => {
    p.axis ??= chooseAxis(x - p.x0, y - p.y0);
    if (!p.axis) return;
    tx = p.axis === "y" ? p.sx0 : clamp(p.sx0 - (x - p.x0), 0, maxX());
    ty = p.axis === "x" ? p.sy0 : clamp(p.sy0 - (y - p.y0), 0, maxY());
    put(tx, ty);
  };
  const onDown = (e: HostGesturePointer) => {
    if (press) return false;
    stop();
    wheelLock.reset();
    const t = clock();
    press = {
      id: e.id,
      touch: e.pointerType !== "mouse",
      x0: e.x,
      y0: e.y,
      sx0: sx,
      sy0: sy,
      xs: [{ time: t, at: e.x }],
      ys: [{ time: t, at: e.y }],
      moved: false,
      axis: locks ? undefined : "both",
    };
    if (press.touch)
      follow = frames(() => {
        if (!press || !press.moved) return;
        const time = clock();
        dragTo(press, resample(press.xs, time) ?? press.x0, resample(press.ys, time) ?? press.y0);
      });
    return true;
  };
  const onMove = (e: HostGesturePointer) => {
    const p = press;
    if (!p || e.id !== p.id) return;
    const t = clock();
    p.xs.push({ time: t, at: e.x });
    p.ys.push({ time: t, at: e.y });
    if (p.xs.length > 8) {
      p.xs.shift();
      p.ys.shift();
    }
    if (!p.moved && Math.hypot(e.x - p.x0, e.y - p.y0) > (p.touch ? 20 : 6)) {
      p.moved = true;
      setHovered(undefined);
    }
    if (p.moved && !p.touch) dragTo(p, e.x, e.y);
  };
  const onUp = (e: HostGesturePointer, canceled: boolean) => {
    const p = press;
    if (!p || e.id !== p.id) return;
    press = undefined;
    follow?.();
    follow = undefined;
    if (canceled) return;
    // The point is the grid box's, which starts `bleed.start` before the days' box.
    if (!p.moved) return tap(hit(e.x - bleed.start, e.y));
    const rested = clock() - p.xs[p.xs.length - 1]!.time > 50;
    // The fling goes on along the drag's axis alone.
    const vx = rested || p.axis === "y" || !p.axis ? 0 : -releaseVelocity(p.xs);
    const vy = rested || p.axis === "x" || !p.axis ? 0 : -releaseVelocity(p.ys);
    if ((!vx && !vy) || untrack(reduced)) return;
    const tauG = p.touch ? TOUCH_INERTIA_TIME : INERTIA_TIME;
    const gx = vx ? inertia(vx, sx, tauG) : undefined;
    const gy = vy ? inertia(vy, sy, tauG) : undefined;
    const x0 = sx;
    const y0 = sy;
    const ms = Math.max(gx?.duration ?? 0, gy?.duration ?? 0);
    stop();
    let start: number | undefined;
    stopMotion = frames((time) => {
      start ??= time;
      const t = time - start;
      put(x0 + (gx ? gx.at(Math.min(t, gx.duration)) : 0), y0 + (gy ? gy.at(Math.min(t, gy.duration)) : 0));
      tx = sx;
      ty = sy;
      if (t >= ms || ((sx === 0 || sx === maxX()) && (sy === 0 || sy === maxY()))) stop();
    });
  };
  const onWheel = (e: HostWheelEvent) => {
    stop();
    // The wheel runs along the days when it has nowhere to go down the rows, or with Shift.
    const across = e.shift || maxY() === 0;
    let dx = e.deltaX || (across ? e.deltaY : 0);
    let dy = across && !e.deltaX ? 0 : e.deltaY;
    if (locks) {
      ({ dx, dy } = wheelLock.wheel(dx, dy, clock()));
      // Its first small deltas are kept until they tell the axis: the timeline takes them meanwhile.
      if (!wheelLock.axis()) return true;
    }
    const x = sx;
    const y = sy;
    put(sx + dx, sy + dy);
    tx = sx;
    ty = sy;
    return sx !== x || sy !== y || (dx !== 0 && Math.abs(dx) >= Math.abs(dy));
  };
  let endTarget: (() => void) | undefined;
  onCleanup(() => endTarget?.());
  let grid: HostNode | undefined;
  const target = (node: HostNode) => {
    grid = node;
    endTarget = host.gestureTarget?.(node, {
      onDown,
      onMove,
      onUp,
      onWheel,
      get cursor() {
        return press?.moved ? "grabbing" : hovered() !== undefined ? "pointer" : "grab";
      },
    });
  };
  const onHover = (e: HostPointerEvent | null) => {
    if (press?.moved) return;
    setHovered(e ? hit(e.x - gridX, e.y - gridY)?.id : undefined);
  };

  // --- looks ---
  const c = theme.colors;
  // The item's padding, the same on every side: around the picture, between it and the text, after the text.
  const pad = itemPadding(theme);
  // A poster's shape (2:3) as tall as the item's inside, at most a third of a day's width, so a title beside it
  // keeps room for whole words; a narrower picture is centered top to bottom.
  const itemH = L.laneHeight - 2 * L.gap;
  const pictureW = Math.min(Math.round(((itemH - 2 * pad) * 2) / 3), Math.round(L.dayWidth / 3));
  const pictureH = Math.round((pictureW * 3) / 2);
  const radius = () => theme.radius.md;

  function Item(p: { item: Placed<E> }): Element {
    // Read where it draws: new data (another language) gives the same item a new object, and this node stays.
    const item = () => p.item;
    const x = () => sc.toPx(item().start) + L.gap;
    const w = () => sc.width(item().end - item().start) - 2 * L.gap;
    const y = () => model().layout.top(item().row) + L.band + (item().lane ?? 0) * L.laneHeight + L.gap;
    const h = itemH;
    const hasPicture = () => !!item().entry.image;
    const textX = () => (hasPicture() ? pad + pictureW + pad : pad);
    const textW = () => Math.max(0, w() - textX() - pad);
    const isHovered = () => hovered() === item().id;
    // The item the focus is on shows the ring while the timeline holds the focus with its look showing,
    // and a step lighter fill otherwise, so the item an app shows beside the timeline stays marked.
    const marked = () => focus()?.item?.id === item().id && !(hasFocus() && focusVisible());
    const fill = () => {
      const base = marked() ? c.secondary : c.surface;
      return isHovered() ? hoverTint(base, c.foreground, c.background, HOVER_FILL_TINT) : base;
    };
    const small = () => ({
      fontFamily: theme.typography.fontFamily,
      fontSize: theme.typography.sm.fontSize,
      lineHeight: theme.typography.sm.lineHeight,
    });
    const title: TimelineItemTitle = {
      get text() {
        return item().entry.title;
      },
      get width() {
        return textW();
      },
      get lines() {
        return item().entry.subtitle ? 2 : 3;
      },
      get color() {
        return isHovered() ? linkHoverColor(theme) : c.foreground;
      },
      get active() {
        return isHovered() || (focus()?.item?.id === item().id && hasFocus() && focusVisible());
      },
    };
    const drawTitle = untrack(() => props.itemTitle);
    return (
      <Box x={x()} y={y()} width={w()} height={h} radius={radius()} color={fill()} clip>
        <Show when={item().entry.image}>
          {(src) => (
            <Image
              src={src()}
              x={pad}
              y={Math.round((h - pictureH) / 2)}
              width={pictureW}
              height={pictureH}
              radius={theme.radius.sm}
              showFallback={false}
            />
          )}
        </Show>
        {/* The title and its line under it, inside the padding and centered top to bottom in the item. */}
        <Box
          x={textX()}
          y={pad}
          width={textW()}
          height={h - 2 * pad}
          direction="column"
          justify="center"
          gap={theme.spacing.xs}
        >
          {drawTitle ? (
            untrack(() => drawTitle(title))
          ) : (
            <Text {...small()} color={title.color} width={title.width} maxLines={title.lines}>
              {title.text}
            </Text>
          )}
          <Show when={item().entry.subtitle}>
            <Text {...small()} color={c.mutedForeground} width={textW()} maxLines={1}>
              {item().entry.subtitle}
            </Text>
          </Show>
        </Box>
      </Box>
    );
  }

  function Row(p: { row: number }): Element {
    const items = createMemo(() => {
      const w = win();
      return model().schedule.inRange(p.row, w.from, w.to);
    });
    return (
      <For each={items()} keyed={(i) => i.id}>
        {(item) => <Item item={item()} />}
      </For>
    );
  }

  const ringBox = createMemo(() => {
    const item = focus()?.item;
    if (!item) return undefined;
    return {
      x: sc.toPx(item.start) + L.gap,
      y: model().layout.top(item.row) + L.band + (item.lane ?? 0) * L.laneHeight + L.gap,
      width: sc.width(item.end - item.start) - 2 * L.gap,
      height: L.laneHeight - 2 * L.gap,
    };
  });

  const sm = () => ({
    fontFamily: theme.typography.fontFamily,
    fontSize: theme.typography.sm.fontSize,
    lineHeight: theme.typography.sm.lineHeight,
  });
  const md = () => ({
    fontFamily: theme.typography.fontFamily,
    fontSize: theme.typography.md.fontSize,
    lineHeight: theme.typography.md.lineHeight,
  });
  const dayAt = (d: number) => addDays(from, d);
  // The month the view starts in, held at the ruler's left; a month that starts in view shows at its day.
  const viewMonth = createMemo(() => monthText(dayAt(clamp(Math.floor(scrollX() / L.dayWidth), 0, days - 1))));
  const monthY = theme.spacing.xs;
  const weekY = monthY + theme.typography.md.lineHeight + theme.spacing.xs;
  const todayX = () => today * L.dayWidth;

  props.control?.({
    scrollToDay: (t, instant) => {
      tx = clamp(dayIndex(from, t) * L.dayWidth, 0, maxX());
      if (instant) {
        stop();
        put(tx, ty);
      } else ease();
    },
    focusItem: (id, instant) => {
      const item = untrack(model).byId.get(numberOf(id));
      if (!item) return;
      const f = { row: item.row, item, anchor: item.start };
      setFocus(f);
      reveal(f, instant);
    },
    focused: () => untrack(focusedEntry),
    itemAt: (x, y) => {
      const box = grid && host.bounds?.(grid);
      // The grid's box starts `bleed.start` before the days' box.
      return box ? hit(x - box.x - bleed.start, y - box.y)?.entry : undefined;
    },
    scroll: () => ({ x: sx, y: sy, maxX: maxX(), maxY: maxY() }),
  });

  return (
    <Focusable
      ref={(node: HostNode) => props.ref?.(node)}
      width={W}
      height={H}
      autofocus={props.autofocus}
      label={[props.label, focusedEntry() ? labelOf(focusedEntry()!) : undefined].filter(Boolean).join(", ")}
      // A timeline holds the focus but is no control: no hover look of its own (its items show theirs).
      style={{ $hover: {} }}
      cursor="default"
      onKeyDown={onKeyDown}
      onFocusChange={(f) => setHasFocus(f)}
      onHover={onHover}
    >
      {/* The ruler: the month, then each day's weekday and date; today's in the accent. */}
      <Box x={clipX} width={clipW} height={L.ruler} clip>
        <Box x={bleed.start - scrollX()}>
          <For each={shownDays()}>
            {(d) => (
              <>
                <Show when={new Date(dayAt(d)).getDate() === 1 && d * L.dayWidth > scrollX() + L.dayWidth}>
                  <Text {...md()} x={d * L.dayWidth + theme.spacing.sm} y={monthY} color={c.foreground} maxLines={1}>
                    {monthText(dayAt(d))}
                  </Text>
                </Show>
                <Box
                  x={d * L.dayWidth + L.gap}
                  y={weekY}
                  width={L.dayWidth - 2 * L.gap}
                  height={L.ruler - weekY - L.gap}
                  radius={theme.radius.md}
                  color={d === today ? c.primary : withAlpha(c.surface, 0)}
                  direction="column"
                  justify="center"
                  align="center"
                >
                  <Text {...sm()} color={d === today ? c.primaryForeground : c.mutedForeground} maxLines={1}>
                    {dayText(dayAt(d)).weekday}
                  </Text>
                  <Text {...md()} color={d === today ? c.primaryForeground : c.foreground} maxLines={1}>
                    {dayText(dayAt(d)).day}
                  </Text>
                </Box>
              </>
            )}
          </For>
        </Box>
        <Text {...md()} x={bleed.start + theme.spacing.sm} y={monthY} color={c.foreground} maxLines={1}>
          {viewMonth()}
        </Text>
      </Box>
      {/* The rows' names: a column at the left, each name at the top of its row, beside its first lane's items. */}
      <Show when={L.labelWidth > 0}>
        <Box y={gridY} width={L.labelWidth} height={gridH} clip>
          <Box y={-scrollY()}>
            <For each={shownRows()}>
              {(row) => (
                <>
                  <Show when={row > 0}>
                    <Box y={model().layout.top(row)} width={L.labelWidth} height={1} color={c.border} />
                  </Show>
                  <Box
                    y={model().layout.top(row) + L.gap + theme.spacing.xs}
                    width={L.labelWidth - theme.spacing.md}
                    direction="column"
                    gap={theme.spacing.xs}
                  >
                    <Text {...md()} color={c.foreground} width={L.labelWidth - theme.spacing.md} maxLines={3}>
                      {rowOf(row)?.title ?? ""}
                    </Text>
                    <Show when={rowOf(row)?.subtitle}>
                      <Text {...sm()} color={c.mutedForeground} width={L.labelWidth - theme.spacing.md} maxLines={1}>
                        {rowOf(row)?.subtitle}
                      </Text>
                    </Show>
                  </Box>
                </>
              )}
            </For>
          </Box>
        </Box>
      </Show>
      {/* The items, the day lines, today's column and the ring. */}
      <Box ref={target} x={clipX} y={gridY} width={clipW} height={gridH} clip>
        <Box x={bleed.start - scrollX()} y={-scrollY()}>
          <Show when={today >= 0 && today < days}>
            <Box x={todayX()} y={scrollY()} width={L.dayWidth} height={gridH} color={withAlpha(c.primary, 0.05)} />
          </Show>
          <For each={shownDays()}>
            {(d) => <Box x={d * L.dayWidth} y={scrollY()} width={1} height={gridH} color={withAlpha(c.border, 0.6)} />}
          </For>
          <Show when={today >= 0 && today < days}>
            <Box x={todayX()} y={scrollY()} width={2} height={gridH} color={c.primary} />
          </Show>
          {/* A line between rows, under the items. */}
          <For each={shownRows()}>
            {(row) => (
              <Show when={row > 0}>
                <Box
                  x={scrollX() - bleed.start}
                  y={model().layout.top(row)}
                  width={clipW}
                  height={1}
                  color={c.border}
                />
              </Show>
            )}
          </For>
          {/* A band over each row with its name, held at the view's left as the days scroll. */}
          <Show when={L.band > 0}>
            <For each={shownRows()}>
              {(row) => (
                <Text
                  {...md()}
                  x={scrollX() + theme.spacing.sm}
                  y={model().layout.top(row) + Math.round(theme.spacing.sm / 2)}
                  color={c.foreground}
                  width={gridW - 2 * theme.spacing.sm}
                  maxLines={1}
                >
                  {[rowOf(row)?.title, rowOf(row)?.subtitle].filter(Boolean).join(" · ")}
                </Text>
              )}
            </For>
          </Show>
          <For each={shownRows()}>{(row) => <Row row={row} />}</For>
          <Show when={hasFocus() && focusVisible() && ringBox()}>
            {(r) => (
              <Box
                x={r().x}
                y={r().y}
                width={r().width}
                height={r().height}
                radius={radius()}
                border={imageRing(theme)}
              />
            )}
          </Show>
        </Box>
      </Box>
    </Focusable>
  );
}

export interface TimelineSkeletonProps {
  /** How many rows to draw, with `lanes` lanes each. Default 3 rows of 2 lanes. */
  rows?: number;
  lanes?: number;
  /** As the timeline's: the same layout, so nothing moves when it comes. Read once. */
  from: Time;
  to: Time;
  now?: Time;
  width: number;
  height: number;
  dayWidth?: number;
  laneHeight?: number;
  labelWidth?: number;
  bleed?: TimelineBleed;
  dayText?: (day: Time) => DayText;
  monthText?: (day: Time) => string;
  locale?: string;
}

/**
 * A timeline on its way: the ruler as the timeline draws it (its days are known), the rows' names and a
 * few items as still fills in the skeleton color, laid out by the timeline's own layout.
 */
export function TimelineSkeleton(props: TimelineSkeletonProps): Element {
  const theme = useTheme();
  const L = untrack(() => timelineLayout(theme, props));
  const W = untrack(() => props.width);
  const H = untrack(() => props.height);
  const from = untrack(() => startOfDay(props.from));
  const now = untrack(() => props.now ?? Date.now());
  const today = dayIndex(from, now);
  const days = untrack(() => Math.max(1, dayCount(from, props.to)));
  const rows = untrack(() => props.rows ?? 3);
  const lanes = untrack(() => props.lanes ?? 2);
  const dayText = untrack(() => props.dayText ?? defaultDayText(props.locale));
  const monthText = untrack(() => props.monthText ?? defaultMonthText(props.locale));
  const gridW = W - L.labelWidth;
  const bleed = untrack(() => bleedOf(props.bleed, L.labelWidth));
  const start = clamp(today, 0, days - 1);
  const layout = rowLayout(
    Array.from({ length: rows }, () => lanes),
    L.laneHeight,
    L.band,
  );
  const c = theme.colors;
  const monthY = theme.spacing.xs;
  const weekY = monthY + theme.typography.md.lineHeight + theme.spacing.xs;
  const firstX = Math.max(0, Math.min(start * L.dayWidth - L.dayWidth / 4, days * L.dayWidth - gridW));
  // The days that show at rest, in the box and the bleed on either side, as the timeline draws them.
  const first = Math.max(0, Math.floor((firstX - bleed.start) / L.dayWidth));
  const shown = Math.min(days - first, Math.ceil((firstX + gridW + bleed.end) / L.dayWidth) + 1 - first);
  const sm = {
    fontFamily: theme.typography.fontFamily,
    fontSize: theme.typography.sm.fontSize,
    lineHeight: theme.typography.sm.lineHeight,
  };
  const md = {
    fontFamily: theme.typography.fontFamily,
    fontSize: theme.typography.md.fontSize,
    lineHeight: theme.typography.md.lineHeight,
  };
  const dayList = Array.from({ length: shown }, (_, i) => first + i);
  // Items on every other day, alternating lanes: a timeline's look, not its data.
  const cells: { row: number; lane: number; day: number }[] = [];
  for (let r = 0; r < rows; r++)
    for (let i = 0; i < shown; i++)
      // Counted from the first day at rest, so the cells in the box are where they were without a bleed.
      if ((((first + i - start + r) % 2) + 2) % 2 === 0)
        cells.push({ row: r, lane: (Math.abs(first + i - start) >> 1) % lanes, day: first + i });
  return (
    <Box width={W} height={H}>
      <Box x={L.labelWidth - bleed.start} width={gridW + bleed.start + bleed.end} height={L.ruler} clip>
        <Box x={bleed.start - firstX}>
          <For each={dayList}>
            {(d) => (
              <Box
                x={d * L.dayWidth + L.gap}
                y={weekY}
                width={L.dayWidth - 2 * L.gap}
                height={L.ruler - weekY - L.gap}
                radius={theme.radius.md}
                color={d === today ? c.primary : withAlpha(c.surface, 0)}
                direction="column"
                justify="center"
                align="center"
              >
                <Text {...sm} color={d === today ? c.primaryForeground : c.mutedForeground} maxLines={1}>
                  {dayText(addDays(from, d)).weekday}
                </Text>
                <Text {...md} color={d === today ? c.primaryForeground : c.foreground} maxLines={1}>
                  {dayText(addDays(from, d)).day}
                </Text>
              </Box>
            )}
          </For>
        </Box>
        <Text {...md} x={bleed.start + theme.spacing.sm} y={monthY} color={c.foreground} maxLines={1}>
          {monthText(addDays(from, Math.floor(firstX / L.dayWidth)))}
        </Text>
      </Box>
      <Box x={-bleed.start} y={L.ruler} width={W + bleed.start + bleed.end} height={H - L.ruler} clip>
        <For each={Array.from({ length: rows }, (_, r) => r)}>
          {(r) => (
            <>
              <Show when={r > 0}>
                <Box y={layout.top(r)} width={W + bleed.start + bleed.end} height={1} color={c.border} />
              </Show>
              <Show when={L.labelWidth > 0}>
                <Box
                  x={bleed.start}
                  y={
                    layout.top(r) +
                    L.gap +
                    theme.spacing.xs +
                    Math.round((theme.typography.md.lineHeight - theme.typography.md.fontSize) / 2)
                  }
                  width={Math.round((L.labelWidth - theme.spacing.md) * 0.7)}
                  height={theme.typography.md.fontSize}
                  radius={theme.radius.sm}
                  color={skeletonColor(theme)}
                />
              </Show>
              <Show when={L.band > 0}>
                <Box
                  x={bleed.start + theme.spacing.sm}
                  y={layout.top(r) + Math.round((L.band - theme.typography.md.fontSize) / 2)}
                  width={Math.round(gridW * 0.35)}
                  height={theme.typography.md.fontSize}
                  radius={theme.radius.sm}
                  color={skeletonColor(theme)}
                />
              </Show>
            </>
          )}
        </For>
        <Box x={bleed.start + L.labelWidth - firstX}>
          <For each={cells}>
            {(cell) => (
              <Box
                x={cell.day * L.dayWidth + L.gap}
                y={layout.top(cell.row) + L.band + cell.lane * L.laneHeight + L.gap}
                width={L.dayWidth - 2 * L.gap}
                height={L.laneHeight - 2 * L.gap}
                radius={theme.radius.md}
                color={skeletonColor(theme)}
              />
            )}
          </For>
        </Box>
      </Box>
    </Box>
  );
}
