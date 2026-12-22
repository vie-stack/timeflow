// The TV guide drawn by the kit (prototype): a channel column, a time ruler, the now line and the
// programs of the rows and the hours that show (2D windowing from the core), past programs dimmed, the
// current one with its progress. One Focusable takes the keys: the arrows move the focus with the core's
// navigation (Up and Down keep the time), the ring is one box that follows the focused program, and the
// scroll eases after it on the adapter's frames. A finger or the mouse drags the guide in both
// directions and flings it (the core's inertia); the wheel scrolls it, Ctrl and the wheel zoom.
//
// Per frame while it scrolls, three boxes move (the programs, the ruler, the channels); programs are
// made and dropped only when the window crosses an hour or four rows.
import { For, Show, createEffect, createMemo, createSignal, onCleanup, untrack, type Accessor } from "solid-js";
import {
  Box,
  Focusable,
  Text,
  useAnnounce,
  useFocusVisible,
  useHost,
  useTheme,
  type HostKeyEvent,
  type HostNode,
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
import { withAlpha } from "@tv-ui/core";
import {
  ZOOM_LEVELS,
  MINUTE,
  anchorFor,
  clamp,
  createRangeLoader,
  createSchedule,
  drawWindow,
  moveFocus,
  packLanes,
  revealRow,
  revealTime,
  rowLayout,
  sameWindow,
  ticks,
  timeScale,
  zoomAbout,
  type Direction,
  type DrawWindow,
  type RangeSource,
  type RowLayout,
  type TimeFocus,
  type TimeItem,
} from "@js-stack/timeflow";
import type { Channel } from "@js-stack/timeflow/sample";

/** What the bench drives (see ../bench/harness.ts). */
export interface EpgControl {
  /** Puts the scroll at `x`, `y` at once (clamped), returning the clamped place. */
  scrollTo(x: number, y: number): { x: number; y: number };
  scroll(): { x: number; y: number; maxX: number; maxY: number };
  /** Programs made now. */
  cards(): number;
  /** Resolves once the first screen's rows are in and drawn. */
  ready: Promise<void>;
  focused(): TimeItem | undefined;
}

export interface EpgProps {
  channels: readonly Channel[];
  source: RangeSource;
  /** The guide's first and last times. */
  from: number;
  to: number;
  /** The time it is (a signal: the now line and the progress follow it). */
  now: Accessor<number>;
  width: number;
  height: number;
  /** Rows several lanes tall where items overlap. Read once. */
  lanes?: boolean;
  /** Receives the bench's control. */
  control?: (control: EpgControl) => void;
  /** Called with the program OK or a tap chose. */
  onChoose?: (item: TimeItem) => void;
}

const two = (n: number) => (n < 10 ? "0" : "") + n;
const clock = (t: number) => {
  const d = new Date(t);
  return `${two(d.getHours())}:${two(d.getMinutes())}`;
};

const HEADER = 200;
const RULER = 56;
const CHANNELS = 260;
const LANE = 88;
const GAP = 4;
/** Below this width a program shows no text. */
const TEXT_MIN = 56;

export function Epg(props: EpgProps) {
  const theme = useTheme();
  const host = useHost();
  const announce = useAnnounce();
  const focusVisible = useFocusVisible();
  const c = theme.colors;
  const W = untrack(() => props.width);
  const H = untrack(() => props.height);
  const gridW = W - CHANNELS;
  const gridH = H - HEADER - RULER;
  const rows = untrack(() => props.channels.length);
  const from = untrack(() => props.from);
  const to = untrack(() => props.to);

  const schedule = createSchedule(rows);
  const [rev, setRev] = createSignal(0);
  const lanes = new Uint8Array(rows).fill(1);
  // The current layout and scale: plain values the handlers read (a signal written in a handler reads its
  // old value until Solid flushes), and signals the boxes read.
  let rl = rowLayout(lanes, LANE);
  const [layout, setLayout] = createSignal<RowLayout>(rl, { equals: false });
  const loader = createRangeLoader({
    source: untrack(() => props.source),
    schedule,
    origin: from,
    onLoad: (range) => {
      if (untrack(() => props.lanes)) {
        let changed = false;
        for (let r = range.rowFrom; r < range.rowTo; r++) {
          const n = Math.min(255, packLanes(schedule.items(r)));
          if (n !== lanes[r]) {
            lanes[r] = n;
            changed = true;
          }
        }
        if (changed) setLayout((rl = rowLayout(lanes, LANE)));
      }
      setRev((n) => n + 1);
    },
  });

  let lv = 2;
  let sc = timeScale(from, ZOOM_LEVELS[lv]!.pxPerMinute);
  const [zoom, setZoom] = createSignal(lv);
  const [scale, setScale] = createSignal(sc);
  const contentW = () => sc.toPx(to);

  // The scroll: plain numbers, the truth, and signals the boxes read.
  let sx = 0;
  let sy = 0;
  let tx = 0;
  let ty = 0;
  const [scrollX, setScrollX] = createSignal(0);
  const [scrollY, setScrollY] = createSignal(0);
  const maxX = () => Math.max(0, contentW() - gridW);
  const maxY = () => Math.max(0, rl.total - gridH);
  const put = (x: number, y: number) => {
    sx = clamp(x, 0, maxX());
    sy = clamp(y, 0, maxY());
    setScrollX(sx);
    setScrollY(sy);
  };

  const win = createMemo<DrawWindow>(
    () =>
      drawWindow({ scrollX: scrollX(), scrollY: scrollY(), width: gridW, height: gridH }, scale(), layout(), from, to, {
        overscan: 0.25,
      }),
    { equals: sameWindow },
  );
  // Asks for the window's chunks whenever it changes.
  const shownRows = createMemo(() => {
    const w = win();
    loader.ensure(w);
    const out: number[] = [];
    for (let r = w.rowFrom; r < w.rowTo; r++) out.push(r);
    return out;
  });

  // --- the focus ---
  const [focus, setFocus] = createSignal<TimeFocus>({
    row: 0,
    item: undefined,
    anchor: untrack(props.now),
  });
  const viewFrom = () => sc.toTime(sx);
  // A focus on a row not in yet lands on its program once the row comes.
  const focusedItem = createMemo(() => {
    rev();
    const f = focus();
    return f.item ?? schedule.at(f.row, f.anchor);
  });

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
  let tau = 70;
  const ease = () => {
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
  const scrollToFocus = (item: TimeItem | undefined, row: number, instant = false) => {
    const t = item ? revealTime(item, sc, tx, gridW, 48) : tx;
    tx = clamp(t, 0, maxX());
    ty = clamp(revealRow(rl, row, ty, gridH, 1), 0, maxY());
    if (instant) {
      stop();
      put(tx, ty);
    } else ease();
  };

  const go = (dir: Direction, step = 1) => {
    const f = focus();
    const cur = { ...f, item: focusedItem() };
    const next = moveFocus(schedule, cur, dir, sc.toTime(tx), step);
    if (!next) return;
    setFocus(next);
    scrollToFocus(next.item, next.row);
    if (next.item)
      announce(
        `${props.channels[next.row]!.name}, ${next.item.title}, ${clock(next.item.start)} to ${clock(next.item.end)}`,
      );
  };
  const zoomTo = (level: number, t: number, at: number) => {
    level = clamp(level, 0, ZOOM_LEVELS.length - 1);
    if (level === lv) return;
    lv = level;
    sc = timeScale(from, ZOOM_LEVELS[level]!.pxPerMinute);
    setZoom(level);
    setScale(sc);
    stop();
    tx = clamp(zoomAbout(sc, t, at), 0, maxX());
    ty = sy;
    put(tx, sy);
    announce(`Zoom ${ZOOM_LEVELS[level]!.name}`);
  };
  const visibleRows = () => Math.max(1, Math.floor(gridH / LANE) - 1);
  const onKeyDown = (e: HostKeyEvent): boolean => {
    tau = e.repeat ? 40 : 70;
    switch (e.key) {
      case "ArrowLeft":
        go("left");
        return true;
      case "ArrowRight":
        go("right");
        return true;
      case "ArrowUp":
        go("up");
        return true;
      case "ArrowDown":
        go("down");
        return true;
      case "PageUp":
      case "ChannelUp":
        go("up", visibleRows());
        return true;
      case "PageDown":
      case "ChannelDown":
        go("down", visibleRows());
        return true;
      case "+":
      case "=": {
        const item = focusedItem();
        const t = item ? anchorFor(item, viewFrom()) : viewFrom();
        zoomTo(lv - 1, t, sc.toPx(t) - sx);
        scrollToFocus(focusedItem(), focus().row, true);
        return true;
      }
      case "-": {
        const item = focusedItem();
        const t = item ? anchorFor(item, viewFrom()) : viewFrom();
        zoomTo(lv + 1, t, sc.toPx(t) - sx);
        scrollToFocus(focusedItem(), focus().row, true);
        return true;
      }
      case "Home": {
        // Back to now on the focused channel.
        const f = focus();
        const t = props.now();
        const item = schedule.at(f.row, t);
        setFocus({ row: f.row, item, anchor: t });
        tx = clamp(sc.toPx(t) - gridW / 4, 0, maxX());
        ease();
        return true;
      }
      case "Enter": {
        const item = focusedItem();
        if (item) props.onChoose?.(item);
        return true;
      }
      default:
        return false;
    }
  };

  // --- the pointer: drag in both directions, fling, tap, wheel ---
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
  }
  let press: Press | undefined;
  let follow: (() => void) | undefined;
  const now = () => performance.now();
  const dragTo = (p: Press, x: number, y: number) => {
    const nx = p.sx0 - (x - p.x0);
    const ny = p.sy0 - (y - p.y0);
    tx = clamp(nx, 0, maxX());
    ty = clamp(ny, 0, maxY());
    put(tx, ty);
  };
  const onDown = (e: HostGesturePointer) => {
    if (press) return false;
    stop();
    const t = now();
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
    };
    if (press.touch)
      follow = frames(() => {
        if (!press || !press.moved) return;
        const time = now();
        dragTo(press, resample(press.xs, time) ?? press.x0, resample(press.ys, time) ?? press.y0);
      });
    return true;
  };
  const onMove = (e: HostGesturePointer) => {
    const p = press;
    if (!p || e.id !== p.id) return;
    const t = now();
    p.xs.push({ time: t, at: e.x });
    p.ys.push({ time: t, at: e.y });
    if (p.xs.length > 8) {
      p.xs.shift();
      p.ys.shift();
    }
    if (!p.moved && Math.hypot(e.x - p.x0, e.y - p.y0) > (p.touch ? 20 : 6)) p.moved = true;
    if (p.moved && !p.touch) dragTo(p, e.x, e.y);
  };
  const hit = (x: number, y: number): TimeFocus | undefined => {
    const L = rl;
    const row = L.rowAt(sy + y);
    const t = sc.toTime(sx + x);
    const lane = Math.floor((sy + y - L.top(row)) / LANE);
    const item = schedule.inRange(row, t, t + 1).find((i) => (i.lane ?? 0) === lane) ?? schedule.at(row, t);
    return item ? { row, item, anchor: anchorFor(item, viewFrom()) } : undefined;
  };
  const onUp = (e: HostGesturePointer, canceled: boolean) => {
    const p = press;
    if (!p || e.id !== p.id) return;
    press = undefined;
    follow?.();
    follow = undefined;
    if (canceled) return;
    if (!p.moved) {
      const f = hit(e.x, e.y);
      if (f) {
        // A tap focuses the program where it shows (no scroll), and a tap on the focused one chooses it.
        if (f.item && f.item.id === focusedItem()?.id) props.onChoose?.(f.item);
        setFocus(f);
        tx = sx;
        ty = sy;
      }
      return;
    }
    const rested = now() - p.xs[p.xs.length - 1]!.time > 50;
    const vx = rested ? 0 : -releaseVelocity(p.xs);
    const vy = rested ? 0 : -releaseVelocity(p.ys);
    if (!vx && !vy) return;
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
    if (e.ctrl) {
      const t = sc.toTime(sx + e.x);
      zoomTo(lv + (e.deltaY > 0 ? 1 : -1), t, e.x);
      return true;
    }
    stop();
    const dx = e.shift && !e.deltaX ? e.deltaY : e.deltaX;
    const dy = e.shift && !e.deltaX ? 0 : e.deltaY;
    put(sx + dx, sy + dy);
    tx = sx;
    ty = sy;
    return true;
  };
  let endTarget: (() => void) | undefined;
  onCleanup(() => endTarget?.());
  const target = (node: HostNode) => {
    endTarget = host.gestureTarget?.(node, {
      onDown,
      onMove,
      onUp,
      onWheel,
      cursor: "grab",
    });
  };

  // --- looks ---
  const ring = () => ({
    width: theme.focus.ringWidth,
    color: c.ring,
    offset: 0,
  });
  const nowX = () => sc.toPx(props.now());
  let cardsMade = 0;

  function Program(p: { item: TimeItem; row: number }) {
    const item = p.item;
    cardsMade++;
    onCleanup(() => cardsMade--);
    const x = () => scale().toPx(item.start) + GAP / 2;
    const w = () => Math.max(2, scale().width(item.end - item.start) - GAP);
    const y = () => layout().top(p.row) + (item.lane ?? 0) * LANE + GAP / 2;
    const state = createMemo(() => {
      const n = props.now();
      return item.end <= n ? 0 : item.start <= n ? 1 : 2;
    });
    const showText = () => w() >= TEXT_MIN;
    return (
      <Box
        x={x()}
        y={y()}
        width={w()}
        height={LANE - GAP}
        radius={theme.radius.sm}
        color={state() === 1 ? c.muted : c.surface}
        alpha={state() === 0 ? 0.5 : 1}
        clip
      >
        <Show when={showText()}>
          <Text x={14} y={10} width={w() - 28} maxLines={1} fontSize={24} lineHeight={32} color={c.foreground}>
            {item.title}
          </Text>
          <Text x={14} y={46} width={w() - 28} maxLines={1} fontSize={20} lineHeight={28} color={c.mutedForeground}>
            {`${clock(item.start)} – ${clock(item.end)}`}
          </Text>
        </Show>
        <Show when={state() === 1}>
          <Box
            x={0}
            y={LANE - GAP - 4}
            width={w() * clamp((props.now() - item.start) / (item.end - item.start), 0, 1)}
            height={4}
            color={c.ring}
          />
        </Show>
      </Box>
    );
  }

  function Row(p: { row: number }) {
    const items = createMemo(() => {
      rev();
      const w = win();
      return schedule.inRange(p.row, w.from, w.to);
    });
    // A placeholder where the row's hours are not in yet.
    const missing = createMemo(() => {
      rev();
      const w = win();
      return !loader.loaded(p.row, w.from) || !loader.loaded(p.row, w.to - 1);
    });
    return (
      <>
        <Show when={missing() && items().length === 0}>
          <Box
            x={scale().toPx(win().from)}
            y={layout().top(p.row) + GAP / 2}
            width={scale().width(win().to - win().from)}
            height={layout().height(p.row) - GAP}
            color={withAlpha(c.secondary, 0.4)}
          />
        </Show>
        <For each={items()}>{(item) => <Program item={item} row={p.row} />}</For>
      </>
    );
  }

  const ringBox = createMemo(() => {
    const item = focusedItem();
    const f = focus();
    const L = layout();
    if (!item)
      return {
        x: scale().toPx(f.anchor),
        y: L.top(f.row),
        width: 120,
        height: LANE - GAP,
      };
    return {
      x: scale().toPx(item.start) + GAP / 2,
      y: L.top(f.row) + (item.lane ?? 0) * LANE + GAP / 2,
      width: Math.max(2, scale().width(item.end - item.start) - GAP),
      height: LANE - GAP,
    };
  });

  const tickTimes = createMemo(() => {
    const w = win();
    return ticks(w.from, w.to, ZOOM_LEVELS[zoom()]!.tick, from);
  });

  const focused = createMemo(() => focusedItem());
  let resolveReady!: () => void;
  const ready = new Promise<void>((r) => (resolveReady = r));
  // Ready once the first screen's rows are in: the next frame draws them.
  const firstIn = createMemo(() => {
    rev();
    const w = win();
    return loader.loaded(w.rowFrom, w.from) && loader.loaded(Math.min(rows - 1, w.rowTo - 1), w.to - 1);
  });
  let readyDone = false;
  createEffect(firstIn, (inNow) => {
    if (inNow && !readyDone) {
      readyDone = true;
      const end = frames(() => {
        end();
        resolveReady();
      });
    }
  });

  // Start: the focus on now, the view a quarter before it.
  untrack(() => {
    const t = props.now();
    tx = clamp(sc.toPx(t) - gridW / 4, 0, maxX());
    put(tx, 0);
  });
  props.control?.({
    scrollTo: (x, y) => {
      stop();
      put(x, y);
      tx = sx;
      ty = sy;
      return { x: sx, y: sy };
    },
    scroll: () => ({ x: sx, y: sy, maxX: maxX(), maxY: maxY() }),
    cards: () => cardsMade,
    ready,
    focused: () => untrack(focusedItem),
  });

  return (
    <Box width={W} height={H} color={c.background}>
      {/* The focused program's details. */}
      <Box x={CHANNELS} y={32} width={gridW - 64} height={HEADER - 48}>
        <Text fontSize={40} lineHeight={52} color={c.foreground} width={gridW - 360} maxLines={1}>
          {focused()?.title ?? ""}
        </Text>
        <Text y={60} fontSize={24} lineHeight={32} color={c.mutedForeground} width={gridW - 360} maxLines={1}>
          {focused()
            ? `${props.channels[focused()!.row]!.name} · ${clock(focused()!.start)} – ${clock(focused()!.end)} · ${Math.round((focused()!.end - focused()!.start) / MINUTE)} min`
            : ""}
        </Text>
        <Text x={gridW - 300} width={236} fontSize={40} lineHeight={52} color={c.foreground}>
          {clock(props.now())}
        </Text>
        <Text x={gridW - 300} y={60} width={236} fontSize={20} lineHeight={28} color={c.mutedForeground}>
          {ZOOM_LEVELS[zoom()]!.name}
        </Text>
      </Box>
      {/* The ruler. */}
      <Box x={CHANNELS} y={HEADER} width={gridW} height={RULER} clip>
        <Box x={-scrollX()}>
          <For each={tickTimes()}>
            {(t) => (
              <>
                <Box x={scale().toPx(t)} y={RULER - 16} width={2} height={16} color={c.border} />
                <Text x={scale().toPx(t) + 8} y={8} fontSize={20} lineHeight={28} color={c.mutedForeground}>
                  {clock(t)}
                </Text>
              </>
            )}
          </For>
          <Box x={nowX() - 2} y={0} width={4} height={RULER} color={c.destructive} />
        </Box>
      </Box>
      {/* The channels. */}
      <Box x={0} y={HEADER + RULER} width={CHANNELS} height={gridH} clip>
        <Box y={-scrollY()}>
          <For each={shownRows()}>
            {(row) => (
              <Box
                x={24}
                y={layout().top(row) + GAP / 2}
                width={CHANNELS - 36}
                height={layout().height(row) - GAP}
                radius={theme.radius.sm}
                color={c.surface}
              >
                <Text x={16} y={10} fontSize={20} lineHeight={28} color={c.mutedForeground}>
                  {`${props.channels[row]!.number}`}
                </Text>
                <Text
                  x={16}
                  y={42}
                  width={CHANNELS - 68}
                  maxLines={1}
                  fontSize={24}
                  lineHeight={32}
                  color={c.foreground}
                >
                  {props.channels[row]!.name}
                </Text>
              </Box>
            )}
          </For>
        </Box>
      </Box>
      {/* The programs. */}
      <Focusable
        x={CHANNELS}
        y={HEADER + RULER}
        width={gridW}
        height={gridH}
        autofocus
        label="TV guide"
        onKeyDown={onKeyDown}
      >
        <Box ref={target} width={gridW} height={gridH} clip>
          <Box x={-scrollX()} y={-scrollY()}>
            <For each={shownRows()}>{(row) => <Row row={row} />}</For>
            <Box x={nowX() - 1} y={scrollY()} width={2} height={gridH} color={c.destructive} />
            <Show when={focusVisible()}>
              <Box
                x={ringBox().x}
                y={ringBox().y}
                width={ringBox().width}
                height={ringBox().height}
                radius={theme.radius.sm}
                border={ring()}
              />
            </Show>
          </Box>
        </Box>
      </Focusable>
    </Box>
  );
}
