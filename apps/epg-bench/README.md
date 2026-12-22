# TimeFlow bench (experimental)

Step 1 of TimeFlow, a timeline library (a TV guide first, then a calendar and a resource scheduler):
a framework-agnostic core, a TV guide drawn by the kit on `@js-stack/renderer`, a plain DOM guide on
the same data and core, and a bench that compares them. Not published. The
report is [REPORT.md](REPORT.md).

| Folder                      | What it holds                                                                                                                                                                                                                                                                                                                                          |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `packages/core` (repo root) | The core, `@js-stack/timeflow`: time to pixels and zoom levels (`time-scale.ts`), the schedule index (`schedule.ts`), lane packing and row layout (`lanes.ts`), 2D windowing (`window.ts`), range loading (`loader.ts`), focus moves (`navigation.ts`), and the generated guide the bench uses (`sample`, an opt-in subpath). Tests in `core.test.ts`. |
| `src/epg`                   | `Epg`, the guide drawn by the kit (one `Focusable`, the core's windowing and navigation, the adapter's `frames` and `gestures`).                                                                                                                                                                                                                       |
| `src/dom`                   | The DOM guide: plain elements in a native scroll box.                                                                                                                                                                                                                                                                                                  |
| `src/bench`                 | The bench (`harness.ts`), the same for both pages.                                                                                                                                                                                                                                                                                                     |
| `scripts`                   | `bench.mjs` (runs the bench in Chrome over DevTools and prints a table), `size.mjs` (the core's size).                                                                                                                                                                                                                                                 |

## Run it

From the repository root, after `git submodule update --init --recursive`, `pnpm vendor`, `pnpm install`
and `pnpm build` (for `@js-stack/timeflow`):

```bash
# Dev server: http://localhost:5176/ (canvas) and http://localhost:5176/dom.html (DOM)
pnpm --filter epg-bench dev

# Unit tests of the core
pnpm vitest run packages/core

# Build both pages for a desktop browser (dist/canvas, dist/dom)
pnpm --filter epg-bench build

# Build both pages for an old TV, lowered by oldTv() to one classic script for Chrome 53 (dist/tv-canvas, dist/tv-dom)
pnpm --filter epg-bench build:tv

# The bench in headless Chrome: both pages, 3 runs each, a markdown table on stdout
pnpm --filter epg-bench bench -- --runs 3
# The Chrome 53 build with the CPU 4 or 10 times slower; --shot saves a screenshot of each run's end
pnpm --filter epg-bench bench -- --runs 3 --tv --throttle 10 --shot results/shots --out results/r.json

# The core's size, minified and gzipped, module by module (and the built pages')
pnpm --filter epg-bench size
```

`bench.mjs` options: `--runs N`, `--throttle N` (DevTools CPU throttling), `--tv` (the `build:tv`
pages), `--headed` (a visible window), `--pages canvas,dom`, `--shot <folder>`, `--out <file.json>`,
`--query "channels=200&days=7"` (passed to the pages). `CHROME_PATH` if Chrome is elsewhere.

## On a TV

Serve `dist/tv-canvas` and `dist/tv-dom` (any static server: `npx serve apps/epg-bench/dist`)
and open, on the TV's browser or in a packaged app:

- `tv-canvas/index.html?bench=1` and `tv-dom/dom.html?bench=1`: the bench runs once the first screen
  is drawn (about 25 s), then shows its numbers over the page as JSON.
- Add `&report=http://<your-machine>:<port>/report` to have the page POST the JSON there (any server
  that accepts a POST; `bench.mjs` runs one while it drives Chrome).
- Without `bench=1` the guide is interactive: arrows, OK, PageUp/PageDown (ChannelUp/Down), `+`/`-`
  to zoom, Home for now; a mouse or a finger drags and flings it, the wheel scrolls it, Ctrl+wheel
  zooms. `?fps=1` shows the FPS counter (canvas page).

Page options: `channels` (200), `days` (7), `latency` (ms per range load, 0), `lanes=1` (every tenth
channel gets overlapping items, packed in lanes), `now` (epoch ms; the bench fixes it to today's
20:30), `seed`.
