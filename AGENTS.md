# AGENTS.md

Shared guidance for coding agents in this repository. `CLAUDE.md` imports this file.

## Project overview

TimeFlow is a timeline library for TV apps and the web: a TV guide (channels by time) first, then a
calendar and a resource scheduler on the same core. It is drawn on a canvas by tv-ui on
`@js-stack/renderer`, driven by a remote control (arrow keys, OK, Back), with a mouse and a finger too.

| Package              | Folder              | What it holds                                                                                                                                                                                                     |
| -------------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@js-stack/timeflow` | `packages/core`     | The framework-agnostic core: time scale and zoom, the schedule index, lane packing, 2D windowing, range loading, focus moves. Plain functions and plain data. It imports no UI framework, no DOM and no renderer. |
| `@tv-ui/timeflow`    | `packages/timeflow` | The components, on the tv-ui kit (`@tv-ui/component`, Solid 2): the TV guide first. It draws only through the kit's host components, never a renderer of its own.                                                 |

Other folders:

- `apps/epg-bench` (branch `bench/epg`, not merged): a TV guide drawn by the kit on `@tv-ui/adapter-viestack`
  (`src/epg`), a plain DOM guide on the same core (`src/dom`, `dom.html`) and a bench for both (`?bench=1`,
  `scripts/bench.mjs` over Chrome's DevTools, `--tv --throttle N` for the Chrome 53 build). Its README says
  how to run it; REPORT.md holds the numbers and the proposed API. Its data is the core's opt-in subpath
  `@js-stack/timeflow/sample` (a generated guide: channels by days, seeded).
- `vendor/tv-ui`: a git submodule of vie-stack/tv-ui (with its own `vendor/stack`, @js-stack/renderer).
  Neither the renderer nor the `@tv-ui/*` packages are on npm yet, so `pnpm vendor` builds them there and
  `pnpm-workspace.yaml`'s `overrides` link each one by package name (`link:`). The packages here depend on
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

- One plain file per topic in `packages/core/src/<topic>.ts`, with `<topic>.test.ts` beside it, exported
  from `src/index.ts`. Times are milliseconds since the epoch (`Time`); pixels are stage pixels.
- Every exported function, type and prop has a JSDoc comment in plain sentences.
- Components follow tv-ui's conventions (its AGENTS.md, in `vendor/tv-ui`): never destructure props, read
  colors from the theme where they draw (a live theme), keep derived lists' identity.
- Commit messages are short plain sentences, no `feat:` prefix, signed off (`git commit -s`, see
  CONTRIBUTING.md). Branches: `<user>/<topic>`, or `bench/<topic>` for a benchmark that is not merged.

## Skills

- **timeflow-dev** (`skills/timeflow-dev/SKILL.md`): set up the repo, update the vendored tv-ui, add a
  core module or a component.
- **timeflow-bench** (`skills/timeflow-bench/SKILL.md`): build and run the EPG bench, on a desktop, throttled,
  or on a TV.
