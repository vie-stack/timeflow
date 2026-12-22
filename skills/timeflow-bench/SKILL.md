---
name: timeflow-bench
description: Build and run TimeFlow's EPG bench (canvas guide on the tv-ui kit vs a plain DOM guide), on a desktop, with the CPU throttled, or on a TV.
---

# TimeFlow EPG bench

After `pnpm vendor && pnpm install && pnpm build` at the root:

```bash
pnpm --filter epg-bench build       # dist/canvas, dist/dom
pnpm --filter epg-bench build:tv    # dist/tv-canvas, dist/tv-dom: oldTv(), one classic script for Chrome 53
pnpm --filter epg-bench bench -- --runs 3
pnpm --filter epg-bench bench -- --runs 3 --tv --throttle 10 --out results/tv-throttle10.json
pnpm --filter epg-bench size        # the core's size, module by module
```

`bench.mjs` starts a headless Chrome (`CHROME_PATH` if it is elsewhere), serves the built pages, drives
them over the DevTools protocol (no driver) and prints a markdown table; each page POSTs its result.

On a TV: serve `apps/epg-bench/dist`, open `tv-canvas/index.html?bench=1` and `tv-dom/dom.html?bench=1`,
and add `&report=http://<machine>:<port>/report` to POST the JSON. The bench turns the focus-visible
extension off (its keys are synthetic, which the extension ignores).

Record new numbers in `apps/epg-bench/results/` and update REPORT.md's tables. Throttling slows the
scripts only, not the DOM's raster and compositing: say so beside any throttled number.
