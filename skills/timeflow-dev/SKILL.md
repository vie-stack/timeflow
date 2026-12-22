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

In `packages/timeflow/src/<name>/`, on `@tv-ui/component`'s host components. Focus: one ring, outer and
tight, no scale. An optional part goes behind a subpath in `package.json`'s `exports`.

Before a PR: `pnpm format:check && pnpm license:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build`.
