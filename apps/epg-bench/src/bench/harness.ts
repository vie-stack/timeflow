// The bench, the same for both guides (the canvas one and the DOM one): with `?bench=1` it runs once
// the first screen is drawn, shows its numbers over the page and posts them to `?report=<url>` (what
// scripts/bench.mjs reads). Plain code that runs on an old TV's browser: no newer built-ins.

/** What a guide gives the bench. */
export interface BenchTarget {
  name: string;
  /** Resolves once the first screen's programs are drawn. */
  ready: Promise<void>;
  /** The frame clock the guide draws on: its callback runs before each frame is drawn. */
  frames(fn: (time: number) => void): () => void;
  scrollTo(x: number, y: number): void;
  scroll(): { x: number; y: number; maxX: number; maxY: number };
  /** Program nodes made now. */
  cards(): number;
  /** Sends a key as a remote's would (a keydown on the document). */
  key(key: string, keyCode: number, repeat?: boolean): void;
  /** Where the focus is (row and program start), to check that held keys moved it as far as they were sent. */
  focus?(): string;
  /** What the guide measured about its start (data, first screen). */
  start: Record<string, number>;
}

interface FrameStats {
  frames: number;
  fps: number;
  /** Mean, 95th percentile and worst frame interval, ms. */
  mean: number;
  p95: number;
  worst: number;
  /** Intervals over 1.5 frames of the screen's (counted as dropped frames). */
  dropped: number;
  /** Most programs made at once while it ran. */
  cards: number;
  /**
   * The main thread's time per frame, ms (mean, p95): from the frame's callback to the first task after
   * it, so the guide's script, the renderer's draw calls or the page's style, layout and paint.
   */
  busy: number;
  busyP95: number;
}

// A task as soon as the frame's work is done (Chrome 53 has MessageChannel, not scheduler APIs).
const after = (() => {
  const queue: (() => void)[] = [];
  const channel = new MessageChannel();
  channel.port1.addEventListener("message", () => queue.shift()?.());
  channel.port1.start();
  return (fn: () => void) => {
    queue.push(fn);
    channel.port2.postMessage(0);
  };
})();

const params = new URLSearchParams(location.search);
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const pct = (sorted: number[], p: number) =>
  sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))]! : 0;
const times = (n: number, key: [string, number]): [string, number][] => Array.from({ length: n }, () => key);
const round = (n: number, d = 1) => Math.round(n * 10 ** d) / 10 ** d;

/** Runs `step(dt, elapsed)` on each of the guide's frames for `ms`, and times the frames. */
function runFrames(
  t: BenchTarget,
  ms: number,
  step: (dt: number, elapsed: number) => void,
  refresh: number,
): Promise<FrameStats> {
  return new Promise((resolve) => {
    const gaps: number[] = [];
    let first: number | undefined;
    let last: number | undefined;
    let cards = 0;
    const busy: number[] = [];
    const end = t.frames((time) => {
      const t0 = performance.now();
      after(() => busy.push(performance.now() - t0));
      if (first === undefined) first = last = time;
      const dt = time - last!;
      if (dt > 0) gaps.push(dt);
      last = time;
      step(dt || 16.7, time - first);
      cards = Math.max(cards, t.cards());
      if (time - first < ms) return;
      end();
      const sorted = gaps.slice().sort((a, b) => a - b);
      const total = time - first;
      const work = busy.slice().sort((a, b) => a - b);
      resolve({
        frames: gaps.length,
        fps: round((gaps.length * 1000) / total),
        mean: round(total / Math.max(1, gaps.length), 2),
        p95: round(pct(sorted, 0.95), 2),
        worst: round(sorted[sorted.length - 1] ?? 0, 2),
        dropped: gaps.filter((g) => g > refresh * 1.5).length,
        cards,
        busy: round(work.reduce((a, b) => a + b, 0) / Math.max(1, work.length), 2),
        busyP95: round(pct(work, 0.95), 2),
      });
    });
  });
}

/** The screen's frame interval: the median of a second of idle frames. */
function refreshInterval(t: BenchTarget): Promise<number> {
  return new Promise((resolve) => {
    const gaps: number[] = [];
    let last: number | undefined;
    const end = t.frames((time) => {
      if (last !== undefined) gaps.push(time - last);
      last = time;
      if (gaps.length < 30) return;
      end();
      gaps.sort((a, b) => a - b);
      resolve(gaps[15]!);
    });
  });
}

/** Back and forth along an axis at `speed` px/s from where the scroll is. */
const sweep = (t: BenchTarget, axis: "x" | "y", speed: number) => {
  let dir = 1;
  return (dt: number) => {
    const s = t.scroll();
    const max = axis === "x" ? s.maxX : s.maxY;
    let v = (axis === "x" ? s.x : s.y) + (dir * speed * dt) / 1000;
    if (v >= max) {
      v = max;
      dir = -1;
    }
    if (v <= 0) {
      v = 0;
      dir = 1;
    }
    if (axis === "x") t.scrollTo(v, s.y);
    else t.scrollTo(s.x, v);
  };
};

/**
 * Per key: the time from the key to the end of the main thread's work on the frame that draws its move
 * (`drawn`: the guide's script and the draw or the page's layout and paint), and to the start of the
 * frame after it (`next`), ms (median and p95).
 */
async function keyLatency(
  t: BenchTarget,
  keys: [string, number][],
): Promise<{ median: number; p95: number; next: number; nextP95: number }> {
  const drawn: number[] = [];
  const next: number[] = [];
  for (const [key, code] of keys) {
    const t0 = performance.now();
    t.key(key, code);
    await new Promise<void>((resolve) => {
      let n = 0;
      const end = t.frames(() => {
        if (++n === 1) after(() => drawn.push(performance.now() - t0));
        if (n < 2) return;
        end();
        next.push(performance.now() - t0);
        resolve();
      });
    });
    await wait(60);
  }
  drawn.sort((a, b) => a - b);
  next.sort((a, b) => a - b);
  return {
    median: round(pct(drawn, 0.5), 2),
    p95: round(pct(drawn, 0.95), 2),
    next: round(pct(next, 0.5), 2),
    nextP95: round(pct(next, 0.95), 2),
  };
}

/** A key held down: repeats every `every` ms for `ms`, frames timed meanwhile. */
function heldKey(
  t: BenchTarget,
  key: string,
  code: number,
  ms: number,
  every: number,
  refresh: number,
): Promise<FrameStats> {
  let next = 0;
  let first = true;
  return runFrames(
    t,
    ms,
    (_dt, elapsed) => {
      while (elapsed >= next) {
        t.key(key, code, !first);
        first = false;
        next += every;
      }
    },
    refresh,
  );
}

function memory(): number | undefined {
  const w = window as unknown as { gc?: () => void };
  w.gc?.();
  const m = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
  return m ? round(m.usedJSHeapSize / 1048576, 1) : undefined;
}

function webgl(): string {
  try {
    const gl = document.createElement("canvas").getContext("webgl") as WebGLRenderingContext | null;
    if (!gl) return "none";
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    return ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
  } catch {
    return "none";
  }
}

export type BenchResult = Record<string, unknown>;

/** Runs every measure once the guide is ready (with `?bench=1`), shows and posts the result. */
export async function bench(t: BenchTarget): Promise<BenchResult | undefined> {
  if (params.get("bench") !== "1") return undefined;
  await t.ready;
  const firstScreen = performance.now();
  await wait(500);
  const refresh = await refreshInterval(t);
  const heapStart = memory();
  t.scrollTo(t.scroll().x, 0);
  const time = await runFrames(t, 4000, sweep(t, "x", 1500), refresh);
  const channels = await runFrames(t, 4000, sweep(t, "y", 1200), refresh);
  const fast = await runFrames(t, 3000, sweep(t, "x", 6000), refresh);
  const heapScrolled = memory();
  t.scrollTo(t.scroll().x, 0);
  await wait(300);
  const keys = await keyLatency(t, [
    ...times(10, ["ArrowRight", 39]),
    ...times(10, ["ArrowDown", 40]),
    ...times(10, ["ArrowLeft", 37]),
    ...times(10, ["ArrowUp", 38]),
  ]);
  const focusBefore = t.focus?.();
  const heldDown = await heldKey(t, "ArrowDown", 40, 3000, 33, refresh);
  const focusAfterDown = t.focus?.();
  const heldRight = await heldKey(t, "ArrowRight", 39, 3000, 33, refresh);
  const focusAfterRight = t.focus?.();
  await wait(500);
  const result: BenchResult = {
    name: t.name,
    userAgent: navigator.userAgent,
    gpu: webgl(),
    screen: `${screen.width}x${screen.height}@${window.devicePixelRatio}`,
    refresh: round(refresh, 2),
    ...t.start,
    firstScreen: round(firstScreen),
    heapStartMB: heapStart,
    heapScrolledMB: heapScrolled,
    heapEndMB: memory(),
    scrollTime: time,
    scrollChannels: channels,
    scrollFast: fast,
    keys,
    heldDown,
    heldRight,
    focusBefore,
    focusAfterDown,
    focusAfterRight,
  };
  const pre = document.createElement("pre");
  pre.textContent = JSON.stringify(result, null, 1);
  pre.setAttribute(
    "style",
    "position:fixed;left:0;top:0;z-index:9;margin:0;padding:12px;max-height:100%;overflow:auto;background:rgba(0,0,0,.85);color:#fff;font:12px monospace",
  );
  document.body.appendChild(pre);
  const report = params.get("report");
  if (report) {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", report);
    xhr.setRequestHeader("Content-Type", "text/plain");
    xhr.send(JSON.stringify(result));
  }
  (window as unknown as { __bench: BenchResult }).__bench = result;
  return result;
}

/** Sends a keydown and a keyup on the document, as a remote does. */
export function sendKey(key: string, keyCode: number, repeat = false): void {
  for (const type of ["keydown", "keyup"]) {
    if (type === "keyup" && repeat) continue;
    const e = new KeyboardEvent(type, {
      key,
      bubbles: true,
      cancelable: true,
      repeat,
    });
    // An old engine reads keyCode only.
    try {
      Object.defineProperty(e, "keyCode", { get: () => keyCode });
    } catch {
      /* read-only on some engines */
    }
    document.dispatchEvent(e);
  }
}

/** The URL's options of the guide. */
export function guideParams(): {
  channels: number;
  days: number;
  latency: number;
  lanes: boolean;
  now: number;
  seed: number;
} {
  const num = (k: string, d: number) => (params.has(k) ? Number(params.get(k)) : d);
  // A fixed "now" for the bench (today's 20:30, the guide's fourth day), so every run draws the same; else the clock.
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const benchNow = params.get("bench") === "1" && !params.has("now");
  return {
    channels: num("channels", 200),
    days: num("days", 7),
    latency: num("latency", 0),
    lanes: params.get("lanes") === "1",
    now: params.has("now") ? Number(params.get("now")) : benchNow ? today.getTime() + 20.5 * 3_600_000 : Date.now(),
    seed: num("seed", 1),
  };
}

/** The guide's first midnight: three days before today's (a week from then). */
export function guideOrigin(): number {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime() - 3 * 86_400_000;
}
