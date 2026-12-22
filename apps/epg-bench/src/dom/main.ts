// The TimeFlow bench, DOM side: the same guide, the same data and the same core (windowing, loading,
// navigation), drawn with plain elements in a native scroll box: what a simple DOM TV guide does. A
// 1920x1080 page scaled to the window, as the canvas stage is. Programs are made and dropped as the
// window (an hour, four rows) changes; the scroll is the browser's (its wheel, touch and fling).
import {
  ZOOM_LEVELS,
  MINUTE,
  anchorFor,
  clamp,
  createRangeLoader,
  createSchedule,
  drawWindow,
  moveFocus,
  revealRow,
  revealTime,
  rowLayout,
  sameWindow,
  ticks,
  timeScale,
  type Direction,
  type DrawWindow,
  type TimeFocus,
  type TimeItem,
} from "@js-stack/timeflow";
import { createGuide } from "@js-stack/timeflow/sample";
import { bench, guideOrigin, guideParams, sendKey } from "../bench/harness";

const started = performance.now();
const W = 1920;
const H = 1080;
const HEADER = 200;
const RULER = 56;
const CHANNELS = 260;
const LANE = 88;
const GAP = 4;
const gridW = W - CHANNELS;
const gridH = H - HEADER - RULER;

const p = guideParams();
const guide = createGuide({
  channels: p.channels,
  days: p.days,
  origin: guideOrigin(),
  seed: p.seed,
  latency: p.latency,
});
const now = p.now;
const rows = guide.channels.length;
const scale = timeScale(guide.from, ZOOM_LEVELS[2]!.pxPerMinute);
const layout = rowLayout(new Uint8Array(rows).fill(1), LANE);
const schedule = createSchedule(rows);

const css = `
@font-face{font-family:Geist;src:url(fonts/Geist-Regular.woff)}
html,body{margin:0;height:100%;overflow:hidden;background:#0a0a0a;font-family:Geist,sans-serif;color:#fafafa}
#stage{position:absolute;left:0;top:0;width:${W}px;height:${H}px;transform-origin:0 0}
.title{position:absolute;left:${CHANNELS}px;top:32px;font-size:40px;line-height:52px;white-space:nowrap;overflow:hidden;width:${gridW - 360}px}
.sub{position:absolute;left:${CHANNELS}px;top:92px;font-size:24px;line-height:32px;color:#a3a3a3}
.clock{position:absolute;left:${W - 300}px;top:32px;font-size:40px;line-height:52px}
#ruler{position:absolute;left:${CHANNELS}px;top:${HEADER}px;width:${gridW}px;height:${RULER}px;overflow:hidden}
#chans{position:absolute;left:0;top:${HEADER + RULER}px;width:${CHANNELS}px;height:${gridH}px;overflow:hidden}
#grid{position:absolute;left:${CHANNELS}px;top:${HEADER + RULER}px;width:${gridW}px;height:${gridH}px;overflow:auto;scrollbar-width:none}
#grid::-webkit-scrollbar{display:none}
.inner{position:relative}
.tick{position:absolute;top:8px;font-size:20px;line-height:28px;color:#a3a3a3;padding-left:8px;border-left:2px solid #404040;height:48px;box-sizing:border-box}
.ch{position:absolute;left:24px;width:${CHANNELS - 36}px;height:${LANE - GAP}px;border-radius:8px;background:#171717;overflow:hidden}
.ch b{position:absolute;left:16px;top:10px;font:400 20px/28px Geist,sans-serif;color:#a3a3a3}
.ch span{position:absolute;left:16px;top:42px;font-size:24px;line-height:32px;white-space:nowrap}
.p{position:absolute;height:${LANE - GAP}px;border-radius:8px;background:#171717;overflow:hidden;box-sizing:border-box}
.p.past{opacity:.5}.p.cur{background:#262626}
.p .t{position:absolute;left:14px;right:14px;top:10px;font-size:24px;line-height:32px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.p .h{position:absolute;left:14px;right:14px;top:46px;font-size:20px;line-height:28px;color:#a3a3a3;white-space:nowrap;overflow:hidden}
.p .bar{position:absolute;left:0;bottom:0;height:4px;background:#3b82f6}
.p.f{outline:4px solid #3b82f6;outline-offset:0}
.now{position:absolute;top:0;width:2px;background:#dc2626}
.skel{position:absolute;background:rgba(51,51,51,.4)}
`;
const style = document.createElement("style");
style.textContent = css;
document.head.appendChild(style);
const el = (tag: string, cls?: string, parent?: HTMLElement) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (parent) parent.appendChild(e);
  return e;
};
const stage = el("div", undefined, document.body);
stage.id = "stage";
const fit = () => {
  const k = Math.min(innerWidth / W, innerHeight / H);
  stage.style.transform = `scale(${k})`;
};
fit();
addEventListener("resize", fit);
const title = el("div", "title", stage);
const sub = el("div", "sub", stage);
const clockEl = el("div", "clock", stage);
const ruler = el("div", undefined, stage);
ruler.id = "ruler";
const rulerInner = el("div", "inner", ruler);
const chans = el("div", undefined, stage);
chans.id = "chans";
const chansInner = el("div", "inner", chans);
const grid = el("div", undefined, stage);
grid.id = "grid";
grid.tabIndex = -1;
const inner = el("div", "inner", grid);
inner.style.width = `${scale.toPx(guide.to)}px`;
inner.style.height = `${layout.total}px`;
const nowLine = el("div", "now", inner);
nowLine.style.left = `${scale.toPx(now) - 1}px`;
nowLine.style.height = `${layout.total}px`;
const rulerNow = el("div", "now", rulerInner);
rulerNow.style.left = `${scale.toPx(now) - 2}px`;
rulerNow.style.width = "4px";
rulerNow.style.height = `${RULER}px`;

const two = (n: number) => (n < 10 ? "0" : "") + n;
const clock = (t: number) => {
  const d = new Date(t);
  return `${two(d.getHours())}:${two(d.getMinutes())}`;
};
clockEl.textContent = clock(now);

let made = 0;
const cards = new Map<number, HTMLElement>();
const chanEls = new Map<number, HTMLElement>();
const skels = new Map<number, HTMLElement>();
const tickEls = new Map<number, HTMLElement>();
let win: DrawWindow = { rowFrom: 0, rowTo: 0, from: 0, to: 0 };
let focus: TimeFocus = { row: 0, item: undefined, anchor: now };
let focusedEl: HTMLElement | undefined;

const card = (item: TimeItem) => {
  const c = el("div", "p");
  const x = scale.toPx(item.start) + GAP / 2;
  const w = Math.max(2, scale.width(item.end - item.start) - GAP);
  c.style.left = `${x}px`;
  c.style.top = `${layout.top(item.row) + GAP / 2}px`;
  c.style.width = `${w}px`;
  if (item.end <= now) c.className = "p past";
  else if (item.start <= now) {
    c.className = "p cur";
    el("div", "bar", c).style.width = `${(w * (now - item.start)) / (item.end - item.start)}px`;
  }
  if (w >= 56) {
    el("div", "t", c).textContent = item.title;
    el("div", "h", c).textContent = `${clock(item.start)} – ${clock(item.end)}`;
  }
  return c;
};

/** Makes what the window holds and drops the rest. */
const draw = () => {
  const keep = new Set<number>();
  for (let r = win.rowFrom; r < win.rowTo; r++) {
    const items = schedule.inRange(r, win.from, win.to);
    for (const item of items) {
      keep.add(item.id);
      if (!cards.has(item.id)) {
        const c = card(item);
        cards.set(item.id, c);
        inner.appendChild(c);
        made++;
      }
    }
    const sk = skels.get(r);
    if (!items.length && !sk) {
      const s = el("div", "skel", inner);
      s.style.cssText = `left:${scale.toPx(win.from)}px;top:${layout.top(r) + GAP / 2}px;width:${scale.width(win.to - win.from)}px;height:${LANE - GAP}px`;
      skels.set(r, s);
    } else if (items.length && sk) {
      sk.remove();
      skels.delete(r);
    }
    if (!chanEls.has(r)) {
      const c = el("div", "ch", chansInner);
      c.style.top = `${layout.top(r) + GAP / 2}px`;
      el("b", undefined, c).textContent = `${guide.channels[r]!.number}`;
      el("span", undefined, c).textContent = guide.channels[r]!.name;
      chanEls.set(r, c);
    }
  }
  cards.forEach((c, id) => {
    if (!keep.has(id)) {
      c.remove();
      cards.delete(id);
      made--;
    }
  });
  chanEls.forEach((c, r) => {
    if (r < win.rowFrom || r >= win.rowTo) {
      c.remove();
      chanEls.delete(r);
    }
  });
  skels.forEach((s, r) => {
    if (r < win.rowFrom || r >= win.rowTo) {
      s.remove();
      skels.delete(r);
    }
  });
  const ts = new Set(ticks(win.from, win.to, ZOOM_LEVELS[2]!.tick, guide.from));
  ts.forEach((t) => {
    if (tickEls.has(t)) return;
    const e = el("div", "tick", rulerInner);
    e.style.left = `${scale.toPx(t)}px`;
    e.textContent = clock(t);
    tickEls.set(t, e);
  });
  tickEls.forEach((e, t) => {
    if (!ts.has(t)) {
      e.remove();
      tickEls.delete(t);
    }
  });
  showFocus();
};

const loader = createRangeLoader({
  source: guide,
  schedule,
  origin: guide.from,
  onLoad: () => draw(),
});

const onScroll = () => {
  const x = grid.scrollLeft;
  const y = grid.scrollTop;
  rulerInner.style.transform = `translate3d(${-x}px,0,0)`;
  chansInner.style.transform = `translate3d(0,${-y}px,0)`;
  const next = drawWindow(
    { scrollX: x, scrollY: y, width: gridW, height: gridH },
    scale,
    layout,
    guide.from,
    guide.to,
    { overscan: 0.25 },
  );
  if (sameWindow(next, win)) return;
  win = next;
  loader.ensure(win);
  draw();
};
grid.addEventListener("scroll", onScroll);

const focusedItem = () => focus.item ?? schedule.at(focus.row, focus.anchor);
const showFocus = () => {
  const item = focusedItem();
  const c = item ? cards.get(item.id) : undefined;
  if (c !== focusedEl) {
    if (focusedEl) focusedEl.classList.remove("f");
    if (c) c.classList.add("f");
    focusedEl = c;
  }
  title.textContent = item ? item.title : "";
  sub.textContent = item
    ? `${guide.channels[item.row]!.name} · ${clock(item.start)} – ${clock(item.end)} · ${Math.round((item.end - item.start) / MINUTE)} min`
    : "";
};

// The scroll after the focus, eased on the frames as the canvas guide does.
let tx = 0;
let ty = 0;
let easing = 0;
let tau = 70;
const ease = () => {
  if (easing) return;
  let last = performance.now();
  const tick = (time: number) => {
    const dt = Math.min(50, time - last);
    last = time;
    const k = 1 - Math.exp(-dt / tau);
    let x = grid.scrollLeft + (tx - grid.scrollLeft) * k;
    let y = grid.scrollTop + (ty - grid.scrollTop) * k;
    if (Math.abs(tx - x) < 0.5) x = tx;
    if (Math.abs(ty - y) < 0.5) y = ty;
    grid.scrollLeft = x;
    grid.scrollTop = y;
    if (x === tx && y === ty) easing = 0;
    else easing = requestAnimationFrame(tick);
  };
  easing = requestAnimationFrame(tick);
};
const go = (dir: Direction, step = 1) => {
  const next = moveFocus(schedule, { ...focus, item: focusedItem() }, dir, scale.toTime(tx), step);
  if (!next) return;
  focus = next;
  if (next.item) tx = clamp(revealTime(next.item, scale, tx, gridW, 48), 0, grid.scrollWidth - gridW);
  ty = clamp(revealRow(layout, next.row, ty, gridH, 1), 0, grid.scrollHeight - gridH);
  showFocus();
  ease();
};
document.addEventListener("keydown", (e) => {
  tau = e.repeat ? 40 : 70;
  const k =
    e.key ||
    (
      {
        37: "ArrowLeft",
        38: "ArrowUp",
        39: "ArrowRight",
        40: "ArrowDown",
      } as Record<number, string>
    )[e.keyCode];
  const dirs: Record<string, Direction> = {
    ArrowLeft: "left",
    ArrowRight: "right",
    ArrowUp: "up",
    ArrowDown: "down",
  };
  if (dirs[k!]) {
    e.preventDefault();
    tx = grid.scrollLeft === tx || !easing ? grid.scrollLeft : tx;
    ty = grid.scrollTop === ty || !easing ? grid.scrollTop : ty;
    go(dirs[k!]!);
  } else if (k === "PageDown" || k === "PageUp") {
    e.preventDefault();
    go(k === "PageUp" ? "up" : "down", Math.floor(gridH / LANE) - 1);
  }
});
grid.addEventListener("click", (e) => {
  const r = grid.getBoundingClientRect();
  const k = r.width / gridW;
  const x = (e.clientX - r.left) / k + grid.scrollLeft;
  const y = (e.clientY - r.top) / k + grid.scrollTop;
  const row = layout.rowAt(y);
  const item = schedule.at(row, scale.toTime(x));
  if (item) {
    focus = {
      row,
      item,
      anchor: anchorFor(item, scale.toTime(grid.scrollLeft)),
    };
    showFocus();
  }
});

let resolveReady!: () => void;
const ready = new Promise<void>((r) => (resolveReady = r));
tx = clamp(scale.toPx(now) - gridW / 4, 0, inner.offsetWidth - gridW);
grid.scrollLeft = tx;
onScroll();
const checkReady = () => {
  if (loader.loaded(win.rowFrom, win.from) && loader.loaded(Math.min(rows - 1, win.rowTo - 1), win.to - 1))
    requestAnimationFrame(() => resolveReady());
  else setTimeout(checkReady, 4);
};
checkReady();

void bench({
  name: "dom (plain elements, native scroll)",
  ready,
  frames: (fn) => {
    let id = requestAnimationFrame(function tick(t) {
      id = requestAnimationFrame(tick);
      fn(t);
    });
    return () => cancelAnimationFrame(id);
  },
  scrollTo: (x, y) => {
    grid.scrollLeft = x;
    grid.scrollTop = y;
    tx = grid.scrollLeft;
    ty = grid.scrollTop;
    // The scroll event comes after the frame; the window follows at once, as the canvas guide's does.
    onScroll();
  },
  scroll: () => ({
    x: grid.scrollLeft,
    y: grid.scrollTop,
    maxX: grid.scrollWidth - gridW,
    maxY: grid.scrollHeight - gridH,
  }),
  cards: () => made,
  focus: () => {
    const f = focusedItem();
    return f ? `row ${f.row} at ${new Date(f.start).toTimeString().slice(0, 5)}` : "none";
  },
  key: sendKey,
  start: { moduleStart: Math.round(started) },
});
