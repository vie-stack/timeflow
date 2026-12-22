// The TimeFlow bench, canvas side: the guide drawn by the kit on @js-stack/renderer, started with
// @tv-ui/app's defaults and the adapter's `motion` (the frame clock) and `gestures` (drag, fling and
// the wheel over the grid). `?bench=1` measures it (../bench/harness.ts); `?channels=`, `?days=`,
// `?latency=`, `?lanes=1` and `?now=` change the data; `?fps=1` shows the FPS counter.
const started = performance.now();
import { createSignal } from "solid-js";
import { stage } from "@tv-ui/app";
import { AppFrame } from "@tv-ui/app/frame";
import { FpsMeter, fpsFromUrl } from "@tv-ui/app/fps";
import { startVieStack } from "@tv-ui/app/viestack";
import { motion } from "@tv-ui/adapter-viestack/motion";
import { gestures } from "@tv-ui/adapter-viestack/gestures";
import { darkTheme } from "@tv-ui/component";
import { createGuide } from "@js-stack/timeflow/sample";
import { Epg, type EpgControl } from "./epg/Epg";
import { bench, guideOrigin, guideParams, sendKey } from "./bench/harness";

const p = guideParams();
const guide = createGuide({
  channels: p.channels,
  days: p.days,
  origin: guideOrigin(),
  seed: p.seed,
  latency: p.latency,
  overlap: p.lanes,
});
const [now, setNow] = createSignal(p.now);
if (!new URLSearchParams(location.search).has("now") && new URLSearchParams(location.search).get("bench") !== "1")
  setInterval(() => setNow(Date.now()), 30_000);

// The bench sends its keys from the page (not trusted): the focus look shows from the start, as on a TV.
const benching = new URLSearchParams(location.search).get("bench") === "1";
const { render, renderer } = await startVieStack({
  theme: darkTheme,
  add: [motion, gestures],
  off: benching ? ["focusVisible"] : [],
});
const fontReady = performance.now();
let control!: EpgControl;
const mounted = render(() => (
  <AppFrame theme={darkTheme}>
    <Epg
      channels={guide.channels}
      source={guide}
      from={guide.from}
      to={guide.to}
      now={now}
      width={stage.width}
      height={stage.height}
      lanes={p.lanes}
      control={(c) => (control = c)}
    />
    <FpsMeter enabled={fpsFromUrl()} graph />
  </AppFrame>
));
const mountedAt = performance.now();
// For checks from DevTools: the guide's control.
Object.assign(window, { __epg: control });

void bench({
  name: "canvas (tv-ui on @js-stack/renderer)",
  ready: control.ready,
  frames: (fn) => {
    // The adapter's frame clock: before the renderer draws.
    if (mounted.frames) return mounted.frames(fn);
    let id = requestAnimationFrame(function tick(t) {
      id = requestAnimationFrame(tick);
      fn(t);
    });
    return () => cancelAnimationFrame(id);
  },
  scrollTo: (x, y) => control.scrollTo(x, y),
  scroll: () => control.scroll(),
  cards: () => control.cards(),
  focus: () => {
    const f = control.focused();
    return f ? `row ${f.row} at ${new Date(f.start).toTimeString().slice(0, 5)}` : "none";
  },
  key: sendKey,
  start: {
    moduleStart: Math.round(started),
    fontReady: Math.round(fontReady),
    mounted: Math.round(mountedAt),
  },
});
void renderer;
