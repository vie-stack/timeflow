# TimeFlow step 1: investigation and bench

TimeFlow is a planned timeline library: a TV guide (EPG) first, then a calendar and a resource
scheduler. This step built a prototype on `@js-stack/renderer` with tv-ui, a plain DOM guide on the
same data and core, and a bench for both. Then it proposes the MVP's API and where the library should
live. It lives in vie-stack/timeflow on the branch `bench/epg`: the core in `packages/core`
(`@js-stack/timeflow`), the guides and the bench in `apps/epg-bench`, whose README says how to run it.

## What was built

- **Core** (`packages/core/src`, framework-agnostic, no dependencies, 2.0 KB gzip in all):
  - `time-scale`: time ↔ px, five zoom levels (15 min to 6 h), `zoomAbout` keeps a time in place
    across a zoom, ruler `ticks`.
  - `schedule`: a row index. Items sorted by start, binary search. Overlaps are allowed: the search
    looks back by the row's longest item.
  - `lanes`: `packLanes` (interval partitioning) and `rowLayout`, rows of different heights found by
    prefix sums and binary search.
  - `window`: 2D windowing. The rows and the stretch of time to draw are snapped to buckets (an hour,
    four rows) with a 25 % overscan, so the window changes only when the view crosses a bucket's edge.
  - `loader`: `createRangeLoader({ source: { loadRange({ from, to, rowFrom, rowTo }) } })`. Chunks of
    20 rows × 6 h are each asked for once, with in-flight requests deduped, the middle of the window
    first and one chunk ahead. A failed chunk can be asked for again. No AbortController, since
    Chrome 53 has none.
  - `navigation`: `moveFocus`. Left and Right go to the item before or after. Up and Down keep the
    anchor time, so a held Down runs down one column of time. `revealTime` and `revealRow` scroll as
    little as it takes.
  - 12 unit tests (`packages/core/src/core.test.ts`, run by the root `pnpm test`); the generated
    guide is the opt-in subpath `@js-stack/timeflow/sample`.
- **Guide on the kit** (`src/epg/Epg.tsx`, `@tv-ui/adapter-viestack` with `@tv-ui/app` defaults plus
  `motion` and `gestures`):
  - Layout: a channel column, a time ruler, the now line, and program cards. Past programs are at
    50 % alpha; the current one has a progress bar.
  - Focus: one `Focusable` takes the keys. The ring is one box: the theme's ring, tight and outside
    the card, never scaled, and hidden under the pointer through `useFocusVisible`. The scroll eases
    to the focus on the adapter's frames. A held key shortens the ease, so the view keeps up at
    30 keys/s.
  - Keys: PageUp/Down and ChannelUp/Down page the channels. `+`/`-` zoom about the focus. Home goes
    back to now. OK chooses.
  - Pointer: a mouse or a finger drags in 2D and flings with the kit's `inertia` and `resample`; a
    tap focuses. The wheel scrolls, Shift+wheel scrolls time, Ctrl+wheel zooms about the pointer.
  - Announcements: channel, title and times through `useAnnounce`.
  - Per frame while scrolling, three boxes move. Programs are made or dropped only at bucket
    crossings.
- **DOM guide** (`src/dom/main.ts`): the same core, data and look. Elements sit in a native scroll box,
  with the browser's own wheel, touch and fling. Elements are made and dropped as the window changes,
  and the focus is an outline.
- **Dataset**: 200 channels × 7 days, **43,819 programs**, seeded and deterministic. A channel's week
  is made only when a range asks for it. All of it is generated in 9 ms and indexed in 6.5 ms, and one
  window query takes about 2 µs (Node, M2). `?lanes=1` adds overlapping items on every tenth channel.
- **Bench** (`src/bench/harness.ts` in the page, `scripts/bench.mjs` driving Chrome over DevTools with
  no driver): it runs the same measures on both pages and prints a table.
  - First screen.
  - Scrolling: time at 1500 px/s, channels at 1200 px/s, and time at 6000 px/s (new chunks all the way).
  - Key → frame latency.
  - Held Down and held Right at 30 keys/s.
  - JS heap, and the RSS of each Chrome process.
  - For each scroll run: frame intervals, dropped frames, and main-thread time per frame (from the
    frame callback to the first task after it).

## Numbers

All runs are headless Chrome 159 on an Apple M2 (GPU ANGLE Metal), 1920×1080 at ratio 1 and 60 Hz,
median of 3 runs. "TV build" means the `build:tv` pages, lowered by `oldTv()` to one classic Chrome 53
script, run with DevTools CPU throttling.

| Measure                                         | Canvas, desktop | DOM, desktop    | Canvas, TV build, CPU 4× | DOM, TV build, CPU 4× | Canvas, TV build, CPU 10× | DOM, TV build, CPU 10× |
| ----------------------------------------------- | --------------- | --------------- | ------------------------ | --------------------- | ------------------------- | ---------------------- |
| First screen, ms from navigation                | 203             | 41              | 323                      | 98                    | 637                       | 214                    |
| Scroll time 1500 px/s: fps / dropped            | 60 / 0          | 60 / 0          | 60 / 0                   | 60 / 0                | 59.8 / 1                  | 60 / 0                 |
| Main thread per frame, mean / p95 ms            | 0.7 / 1.7       | 0.9 / 2.9       | 1.4 / 4.6                | 0.8 / 3.7             | 3.4 / 10.9                | 2.1 / 8.8              |
| Scroll channels 1200 px/s: fps / dropped        | 60 / 0          | 60 / 0          | 60 / 0                   | 60 / 0                | 59.8 / 1                  | 59.8 / 1               |
| Main thread per frame, mean / p95 ms            | 0.8 / 2.5       | 1.0 / 3.5       | 1.8 / 5.8                | 1.3 / 5.2             | 4.4 / 14.8                | 3.1 / 12.7             |
| Fast time scroll 6000 px/s: fps / dropped       | 60 / 0          | 60 / 0          | 60 / 0                   | 60 / 0                | 60 / 0                    | 60 / 0                 |
| Main thread per frame, mean / p95 ms            | 1.1 / 1.9       | 2.2 / 6.3       | 2.0 / 5.2                | 1.7 / 4.6             | 5.0 / 11.1                | 3.7 / 10.7             |
| Key → its frame drawn, median / p95 ms          | 7.5 / 23.8      | 7.9 / 23.5      | 8.9 / 22.2               | 7.4 / 19.9            | 16.3 / 31.4               | 9.8 / 24.2             |
| Held Down, 30 keys/s: fps / dropped             | 60 / 0          | 60 / 0          | 60 / 0                   | 60 / 0                | 60 / 0                    | 60 / 0                 |
| Held Right, 30 keys/s: fps / dropped            | 60 / 0          | 60 / 0          | 60 / 0                   | 60 / 0                | 60 / 0                    | 60 / 0                 |
| Programs made at once, at most                  | 138             | 138             | 138                      | 138                   | 138                       | 138                    |
| JS heap at start / after scrolling / at end, MB | 4.4 / 7.0 / 8.9 | 1.2 / 2.6 / 3.3 | 4.5 / 7.0 / 8.9          | 1.2 / 2.6 / 3.3       | 4.5 / 7.0 / 8.9           | 1.2 / 2.6 / 3.3        |
| Renderer process RSS, MB                        | 692             | 629             | 692                      | 631                   | 694                       | 631                    |
| GPU process RSS, MB                             | 122             | 108             | 124                      | 110                   | 125                       | 110                    |

Held keys keep up on both pages: 3 s of Down at 30 keys/s moves the focus from row 0 to row 92, and
both pages end on the same program after held Right.

Size, minified and gzipped (`scripts/size.mjs`):

| Entry                                                                               | min, B  | gzip, B |
| ----------------------------------------------------------------------------------- | ------- | ------- |
| Core, everything                                                                    | 4,370   | 2,007   |
| What an EPG uses (scale, schedule, window, loader, navigation)                      | 3,615   | 1,683   |
| Each module (time-scale, schedule, lanes, window, loader, navigation)               | 541–958 | 344–522 |
| Canvas page, the whole app with the renderer, kit, app defaults and the FPS counter | 185,046 | 69,944  |
| Canvas page, TV build                                                               | 247,861 | 88,005  |
| DOM page                                                                            | 17,568  | 7,460   |
| DOM page, TV build                                                                  | 23,825  | 9,344   |

Raw JSON is in `results/*.json` and the tables in `results/*.md`; rerun the bench to make them
again. Screenshots (`--shot results/shots`) are ignored by git.

### How to read them

- **The desktop numbers cannot pick between canvas and DOM.** Both hold 60 fps everywhere. DevTools
  throttling slows only the main thread, so it slows the canvas page's draw calls (encoded there) but
  not the DOM page's raster and compositing. Those run in other threads and the GPU process, which on
  a TV are as weak as its CPU, and they are usually what a DOM guide loses frames on. The real-TV runs
  (handed over next) decide it. The bench is made for them: one URL, results posted or shown on
  screen.
- **Both architectures are cheap while scrolling.** A scroll frame moves three boxes. The cost comes
  in spikes when the window crosses a bucket and about 20–40 cards are made at once (p95 of
  11–15 ms main thread at 10×). On a slow TV that is the first thing to work on.
- **Canvas first screen is 3 to 5 times the DOM's.** On the desktop (median run) the script starts
  at 36 ms. The start (the web font loaded, which the DOM page does not wait for, and the renderer)
  ends at 61 ms, and the mount at 72 ms. The remaining 130 ms go from the mount to the first screen
  drawn: the first chunks come in on a microtask, 138 cards with 276 text lines are made and cut (the
  `truncate` extension measures each), and the first frame rasterizes the text. At 10× those steps are
  130, 204, 330 and 637 ms, so the cards and their text are again about half of it.
- **Memory**: the canvas page uses 5.6 MB more JS heap (kit, renderer, Solid graph) and about 60 MB
  more renderer RSS. RSS on macOS counts shared pages, and the GPU textures are not counted at all,
  so take these as rough.
- **Key latency** is about one frame on both. At 10× the canvas page pays one more frame's work
  (16 ms median against 10 ms) and is still inside two frames.

## What worked

- The core split held. Windowing, loading, navigation and the lane layout are plain functions shared
  unchanged by the Solid view and the plain-DOM view. That is good evidence for a framework-agnostic
  `@js-stack/timeflow`.
- Bucketed windowing with `For` keyed by item identity: a scroll frame writes two signals, and
  programs are made and dropped only at bucket edges.
- One focusable and one ring box for the whole grid, instead of a focusable per program. Focus moves
  allocate nothing, and the ring follows the program in content coordinates, so it scrolls with it.
  This uses the kit's one allowed exception for geometry-driven focus (items of different widths).
- The anchor-time rule for Up and Down. A held Down stays in one column of time, and the unit tests
  pin it.
- The kit's `gestures` extension, with `resample`, `releaseVelocity` and `inertia` from
  `@tv-ui/core/scroll-bar`, gives a 2D drag and fling with no new host contract.
- 80,640 px of content (7 days at 8 px/min) gave neither renderer any trouble.

## Hard parts and open issues

1. **Solid 2 batches writes.** A handler that writes a signal and then reads a memo of it gets the old
   value. A zoom computed the new scroll with the old scale and scrolled past the end, which blanked
   the grid; this was found and fixed. The fix: handlers keep plain variables as the source of truth
   (scroll, scale, row layout) and write signals only for drawing. The public API must hide this:
   a core controller holds the state, and the Solid binding only mirrors it.
2. **Spikes when many cards are made at once** (see above). Three fixes, each to try:
   - Reuse cards the way `ContentRail` and `CardGrid` do (`useRecycler`).
   - Make a row's cards one row per frame, the focused row first.
   - Cut text once per program and cache it, or use MSDF text (the solidtv adapter's path).
3. **First screen**: start the data and the renderer while the font loads, draw the view before the
   overscan, and cache the first chunk.
4. **A title that started before the view** is cut at the left edge. It should stick to the edge, but
   that needs a per-frame place for the few cards that cross it: one memo per row, not per card. Not
   done.
5. **No hover look on programs.** A gesture target gets moves only while pressed, so the mouse's hover
   needs a `pointerTarget`-style hover hook, or each program becomes its own focusable for the
   pointer only. Not done.
6. **Lanes change a row's height when data comes in**, which shifts the rows below. The API needs
   `lanes: "fixed" | "auto"`, or a row height reserved from the source's metadata. The math is in
   `rowLayout` already.
7. **Focus look under a pointer.** The kit hides the ring while the mouse is in use (`focusVisible`)
   and shows it at the next trusted key. The bench sends untrusted keys, so it turns that extension
   off, which is what a TV does.
8. **Not tested yet:**
   - Under `@tv-ui/adapter-solidtv` (owner rule 1: a kit component must run on both adapters).
   - In a real Chrome 53. Only the lowered build was run, in a modern Chrome.
   - Touch on a phone.
   - Focus memory on Back.
   - A live theme or language switch.

## Proposed MVP API

Two packages. Each optional extra is its own subpath export, so an app that does not import it pays
0 B (`"sideEffects": false`, with a size budget per entry as in tv-ui's size check).

### `@js-stack/timeflow`: core, framework-agnostic

```ts
// Data
interface TimeItem {
  id: string | number;
  row: number;
  start: number;
  end: number;
  title: string;
  kind?: number;
}
interface Range {
  from: number;
  to: number;
  rowFrom: number;
  rowTo: number;
}
interface RangeSource<T extends TimeItem> {
  loadRange(range: Range): Promise<readonly T[]>;
}

// The controller every view drives: state, windowing, loading, focus. Plain events, no framework.
function createTimeline<T extends TimeItem>(options: {
  rows: number; // channels / resources
  from: number;
  to: number; // the timeline's extent
  source: RangeSource<T>; // lazy, range-based
  chunk?: { rows: number; ms: number };
  zoomLevels?: readonly ZoomLevel[];
  zoom?: number;
  laneHeight: number;
  lanes?: "single" | "auto" | ((row: number) => number);
  view: { width: number; height: number };
  overscan?: number;
  buckets?: { ms: number; rows: number };
}): Timeline<T>;

interface Timeline<T> {
  // state (read any time; the truth, never stale)
  readonly scroll: { x: number; y: number };
  readonly zoom: number;
  readonly scale: TimeScale;
  readonly layout: RowLayout;
  readonly window: DrawWindow;
  readonly focus: TimeFocus<T>;
  items(row: number): readonly T[];
  itemsIn(row: number, from: number, to: number): T[];
  // commands
  scrollTo(x: number, y: number): void;
  scrollToTime(t: number, at?: number): void;
  setZoom(level: number, about?: { time: number; at: number }): void;
  move(dir: Direction, step?: number): TimeFocus<T> | null; // anchor-time rule
  focusItem(item: T): void;
  focusTime(row: number, t: number): void;
  hit(x: number, y: number): T | undefined; // view coordinates
  reveal(): { x: number; y: number }; // where the scroll should go for the focus
  resize(view: { width: number; height: number }): void;
  // events: what a view redraws
  on(event: "window" | "focus" | "zoom" | "load" | "layout", fn: () => void): () => void;
  dispose(): void;
}

// The pieces stay exported for custom views and tests:
(timeScale,
  zoomAbout,
  ticks,
  createSchedule,
  packLanes,
  rowLayout,
  drawWindow,
  sameWindow,
  createRangeLoader,
  moveFocus,
  revealTime,
  revealRow);
```

Opt-in subpaths, each 0 B unless imported:

- `@js-stack/timeflow/xmltv`: an XMLTV loader, streamed and parsed into a `RangeSource` with channels.
- `@js-stack/timeflow/ics`: ICS export and import, for a program reminder or a calendar.
- `@js-stack/timeflow/edit`: drag and resize math (snapping, collisions, lane changes) for the
  scheduler.
- `@js-stack/timeflow/recurrence`: RRULE, for the calendar phase.
- `@js-stack/timeflow/now`: a clock that ticks at minute edges, for the now line and the progress bar.
- Framework bindings in their own subpaths (owner rule 11), for example `@js-stack/timeflow/solid`:
  signals mirroring the controller's events.

### `@tv-ui/timeflow`: components, on every adapter

```tsx
import { Epg } from "@tv-ui/timeflow/epg";

<Epg
  channels={channels}                 // { id, number, name, logo? }[]
  source={source}                     // RangeSource: loadRange(range)
  from={from} to={to} now={now}       // now: an accessor; the now line and progress follow it
  zoom={zoom} defaultZoom={2} onZoomChange={setZoom}
  focused={id} onFocusChange={(item, channel) => …}
  onChoose={(item) => openDetails(item)}   // OK, a tap on the focused program
  renderProgram={(item, state) => …}       // optional card; state: past | current | future, focused
  channelWidth={260} rowHeight={88}
  dimPast progress scrollBar={…}
/>
```

- Focus follows tv-ui's rules: one focusable, the theme's outer ring (`focusRing` / `imageRing`), no
  scale, hidden under the pointer. Labels are announced, Back is left to the app, and the focus is
  given back through focus memory (`listState`/`restoreList`-style hooks on the grid).
- Opt-in subpaths:
  - `@tv-ui/timeflow/epg/pinch-zoom`: a pinch and Ctrl+wheel zoom, on the `gestures` extension.
  - `@tv-ui/timeflow/epg/drag-resize`: editing, on `@js-stack/timeflow/edit`.
  - `@tv-ui/timeflow/epg/skeleton`: the first view's placeholder.
  - `@tv-ui/timeflow/epg/sticky-titles`.
  - `@tv-ui/timeflow/mini-guide`: the one-row overlay over playback.
  - Later, `@tv-ui/timeflow/calendar` and `@tv-ui/timeflow/scheduler`.
- Each gets a size app and specs in `test/features.tsx` and `test/conformance.tsx`, run on both
  adapters.

## Where it lives

The owner decided: **TimeFlow has its own repository, vie-stack/timeflow** (private, AGPL-3.0-only or a
commercial license, as the other vie-stack repos). Both packages live there:

- **`@js-stack/timeflow`** (`packages/core`): framework-agnostic, no dependencies.
- **`@tv-ui/timeflow`** (`packages/timeflow`): the components, on `@tv-ui/component`.

They depend on `@js-stack/renderer` and `@tv-ui/*` by package name, never on tv-ui's source paths.
Until those are on npm, the repo takes them from a `vendor/tv-ui` submodule (with its own
`vendor/stack`), built by `pnpm vendor` and linked by `pnpm-workspace.yaml`'s overrides; once they are
published, only the overrides go.

What this asks of the two repos:

- tv-ui's shared suites (`test/conformance.tsx`, `test/features.tsx`) do not run here. A guide that
  needs a host-contract change (a hover hook for gesture targets, list-state hooks for focus memory, a
  text cache) lands that change in tv-ui first, on every adapter, then bumps `vendor/tv-ui` here.
- Owner rule 1 (every adapter) still holds for `@tv-ui/timeflow`: its own tests run it on both
  adapters, through tv-ui's built adapters.
- The size, old-TV and legacy checks get their own small copies here (`pnpm size` for the core and the
  component, `oldTv()` from `@tv-ui/app/old-tv` for the TV build).

## Next steps

1. Run the bench on real TVs (webOS, Tizen, Chrome 53-class): `build:tv`, then `?bench=1&report=…`.
2. Fix the spikes: reuse cards, make them a row per frame, cache text. Then measure again.
3. Run the guide under `@tv-ui/adapter-solidtv` with the same bench (owner rule 1).
4. Build `createTimeline` (the controller), port the view onto it, and write the MVP `Epg` with docs,
   specs and size apps.
