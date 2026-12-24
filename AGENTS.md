# AGENTS.md

Shared guidance for coding agents in this repository. `CLAUDE.md` imports this file.

## Project overview

TimeFlow is a timeline library for TV apps and the web: a TV guide (channels by time) first, then a
calendar and a resource scheduler on the same core. It is drawn on a canvas by tv-ui on
`@js-stack/renderer`, driven by a remote control (arrow keys, OK, Back), with a mouse and a finger too.

| Package              | Folder              | What it holds                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| -------------------- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@js-stack/timeflow` | `packages/core`     | The framework-agnostic core: time scale, days (`days.ts`: local midnights, day indexes and spans that count a day one whatever its length, `parseDay`), the schedule index, lane packing and row layout (a header band per row: `rowLayout(lanes, laneHeight, header)`), 2D windowing, focus moves (`moveFocus` for a guide, `moveLaneFocus` for rows with lanes), the axis lock (`axis-lock.ts`: `chooseAxis`, `wheelAxisLock`). Plain functions and plain data. It imports no UI framework, no DOM and no renderer. |
| `@tv-ui/timeflow`    | `packages/timeflow` | The components, on the tv-ui kit (`@tv-ui/component`, Solid 2): the day timeline (`src/timeline`: `Timeline`, `TimelineSkeleton`, `timelineLayout`; also the subpath `./timeline`). It draws only through the kit's host components, never a renderer of its own.                                                                                                                                                                                                                                                     |

The day timeline: one `Focusable` takes the keys (arrows through `moveLaneFocus`, OK `onSelect`; an arrow it
cannot use returns `false`, so the list around it moves on), its ring is one box drawn with the kit's
`imageRing` while it holds the focus and `useFocusVisible()` is true (the focused item keeps a `secondary`
fill otherwise), and the scroll eases after the focus on the adapter's `frames` (at once under reduced
motion). The pointer goes through the adapter's `gestureTarget` (drag both ways, a finger's moves resampled
on the frames, a fling with core's `inertia`, a tap focusing an item and a second one choosing it, or
choosing at once with `press="select"`, the wheel; each drag, fling and wheel gesture locked to the axis its
first movement takes, by core's `chooseAxis` and `wheelAxisLock`, until it lifts or the wheel rests 180 ms,
`axisLock` on by default) and the focusable's `onHover` (the item under the mouse
takes the kit's hover tint and `linkHoverColor` title; the timeline itself takes no hover look). Days are
evenly spaced on the core's scale (a day `DAY` wide whatever its real length), the window snaps to weeks
and four rows. `bleed` (a number, or `{ start, end }`) lets the days scroll past the box on each side: the ruler's
and the days' clip boxes reach that far and the drawn window with them, the scroll's range, the reveal of the
focused item and the box's own layout stay the box's (a page puts it inside its inset and the days run under the
inset to the screen's edges); with a names' column only `end` applies, and the skeleton takes it too. Sizes left unset follow the theme's text (`timelineLayout`): the names' column 7 times the body text, each name
at the top of its row with no card behind it and a `border` line between rows, a row as tall as its stacked lanes. An item keeps `itemPadding` (`spacing.sm`) on every side: its picture at its left (2:3, at most a
third of a day wide, centered top to bottom), then its title (three lines, two over a `subtitle`, a word wider than the column cut
between characters by the kit's `truncate`; an app draws it itself with `itemTitle`, given the text, its room, color and `active`:
focused with the look showing, or under the mouse, as a card's scrolling title) and its subtitle (one muted line), centered top to bottom in what is left. Spec
`packages/timeflow/src/timeline/Timeline.test.tsx` on tv-ui's headless `@tv-ui/adapter-test`.

Other folders:

- Apps that run TimeFlow from source (LinkFim vendors this repo as `vendor/timeflow` and aliases
  `@js-stack/timeflow` and `@tv-ui/timeflow` to `packages/*/src`, its own tv-ui serving the `@tv-ui/*`
  imports) need nothing built: keep every import of tv-ui by package name.
- `vendor/tv-ui`: a git submodule of vie-stack/tv-ui (with its own `vendor/stack`, @js-stack/renderer).
  Neither the renderer nor the `@tv-ui/*` packages are on npm yet, so `pnpm vendor` builds them there and
  `pnpm-workspace.yaml`'s `overrides` link each one by package name (`link:`), `@tv-ui/adapter-test` (the
  headless adapter of the component tests, source only) too. The packages here depend on
  them by name (`"@tv-ui/component": "*"`), never on a source path into `vendor/`, so the day they are
  published only the overrides go. To move to a newer tv-ui, check out the commit in `vendor/tv-ui`, run
  `git submodule update --init --recursive` and `pnpm vendor`, and commit the submodule.
- `scripts/vendor.mjs` (`pnpm vendor`), `scripts/license-check.mjs` (`pnpm license:check`).
- `.github/workflows/ci.yml`: format, license, lint, typecheck, tests and build on every pull request.

## Owner rules

1. **Names left out.** Never name another timeline, guide or UI library or product, in code, comments,
   docs, commits or PRs. A product used as a private reference stays private.
2. **No assistant attribution.** Commits and PRs never mention the AI assistant that helped write them:
   no `Co-Authored-By` line for it and no "Generated with" footer.
3. **The core is framework-agnostic.** `@js-stack/timeflow` imports no UI framework, DOM API or renderer.
   Bindings go in `@tv-ui/timeflow` (or an optional subpath of it).
4. **Opt-in costs nothing.** An optional feature (drag to move or resize, a now-line clock, a
   calendar's views) is its own module behind its own subpath; every package is `"sideEffects": false`.
5. **tv-ui's focus rules hold.** A focused item never scales. A program card or a cell is content: an
   outer ring tight to it; a button-like control changes its fill. A finger and the mouse never move the
   remote's focus by hovering.
6. **Old TVs.** Shipped code runs on Chromium 53 with no polyfill: no `globalThis`, `queueMicrotask`,
   `.at()`, `flat`, `Object.entries`/`values`/`fromEntries`, `padStart`, `finally` or newer built-ins.
7. **oxlint** with the shared vie-stack config (`.oxlintrc.json`); Prettier formats (`printWidth` 120).
8. **Guidance moves with the code.** A change to a command, a package or a rule updates this file and
   the skills in the same PR.

## Commands

pnpm 10 and Node 22.23 or later (CI uses 24). From the repo root:

```bash
git submodule update --init --recursive
pnpm vendor          # build @js-stack/renderer and @tv-ui/* inside vendor/tv-ui
pnpm install
pnpm format:check    # pnpm format to fix
pnpm license:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

## Conventions

- One plain file per topic in `packages/core/src/<topic>.ts`, with `<topic>.test.ts` beside it (the first
  modules share `core.test.ts`), exported from `src/index.ts`. Times are milliseconds since the epoch (`Time`); pixels are stage pixels.
- Every exported function, type and prop has a JSDoc comment in plain sentences.
- `@tv-ui/timeflow` reads the core from source when it typechecks (`paths` in `packages/timeflow/tsconfig.json`,
  emptied by `tsconfig.build.json`, which reads the core's `dist`) and in Vitest (`alias` in
  `vitest.config.js`), so `pnpm typecheck` and `pnpm test` need no build. Component tests are
  `.test.tsx` on `@tv-ui/adapter-test` (`mount`, `host.key`).
- Components follow tv-ui's conventions (its AGENTS.md, in `vendor/tv-ui`): never destructure props, read
  colors from the theme where they draw (a live theme), keep derived lists' identity.
- Commit messages are short plain sentences, no `feat:` prefix, signed off (`git commit -s`, see
  CONTRIBUTING.md). Branches: `<user>/<topic>`, or `bench/<topic>` for a benchmark that is not merged.

## Skills

- **timeflow-dev** (`skills/timeflow-dev/SKILL.md`): set up the repo, update the vendored tv-ui, add a
  core module or a component.
