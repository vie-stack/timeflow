---
name: timeflow-dev
description: Set up the TimeFlow repo, update the vendored tv-ui and renderer, and add a core module or a component.
---

# TimeFlow development

## Set up

```bash
git submodule update --init --recursive
pnpm vendor
pnpm install
```

`pnpm vendor` installs and builds `vendor/tv-ui` (its `vendor/stack` renderer and `packages/*`). The
root `pnpm-workspace.yaml` links `@js-stack/renderer` and `@tv-ui/*` to those folders by package name.

## Update tv-ui

```bash
cd vendor/tv-ui && git fetch && git checkout <commit> && git submodule update --init --recursive && cd ../..
pnpm vendor && pnpm install && pnpm typecheck && pnpm test
git add vendor/tv-ui
```

A new `@tv-ui/*` package used here needs a line in `pnpm-workspace.yaml`'s `overrides`.

## Add a core module

1. `packages/core/src/<topic>.ts`: plain functions, no framework, no DOM (owner rule 3), Chromium 53
   built-ins only (rule 6).
2. `packages/core/src/<topic>.test.ts` beside it (Vitest).
3. Export it from `packages/core/src/index.ts`; JSDoc every export.

## Add a component

In `packages/timeflow/src/<name>/` (`Name.tsx`, `index.ts`, `Name.test.tsx`), on `@tv-ui/component`'s
host components, exported from `src/index.ts` and as the subpath `./<name>` in `package.json`'s `exports`.
Focus: one ring, outer and tight (`imageRing`), no scale, drawn only while `useFocusVisible()`. A component
that takes the arrows itself (the day timeline) returns `false` for one it cannot use, so the list around it
moves on. Read sizes that the screen gives once (`untrack`, "Read once." in the JSDoc), colors and texts
where they draw (a live theme, a language switch in place). Test on `@tv-ui/adapter-test`: `mount(() => …,
host)`, `host.key("down")`, `host.focused()`, `host.spoken`. The day timeline (`src/timeline/Timeline.tsx`)
is the model: one Focusable for the keys, a `gestureTarget` for drag, fling and wheel, the core's window
for what is made. Since its items are no nodes of their own to press, its control says which one is at a point
of the stage (`itemAt`), for an app's right-click menu.

Before a PR: `pnpm format:check && pnpm license:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build`.
