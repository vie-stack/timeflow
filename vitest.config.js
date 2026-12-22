import { defineConfig } from "vitest/config";
import { solidJsx } from "./rolldown.shared.js";

export default defineConfig({
  plugins: [solidJsx()],
  resolve: {
    // The core from source, so a component test needs no build first.
    alias: { "@js-stack/timeflow": new URL("./packages/core/src/index.ts", import.meta.url).pathname },
    // Client builds of solid-js; the default node condition picks its server (non-reactive) build.
    conditions: ["browser", "development"],
    // One solid-js: the linked tv-ui packages (vendor/tv-ui) would otherwise load their own copy.
    dedupe: ["solid-js", "@solidjs/signals", "@solidjs/universal", "@solidjs/web"],
  },
  ssr: { resolve: { conditions: ["browser", "development"] } },
  test: {
    include: ["packages/*/src/**/*.test.{ts,tsx}", "apps/*/src/**/*.test.{ts,tsx}"],
    server: { deps: { inline: [/solid-js/, /@solidjs/, /@tv-ui/, /@js-stack/] } },
  },
});
