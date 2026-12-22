import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { tvApp } from "@tv-ui/app/vite";
import { oldTv } from "@tv-ui/app/old-tv";

// The TimeFlow bench: @tv-ui/app's preset for @tv-ui/adapter-viestack, on the built packages. One page
// per build, so an old TV's build (`TV=1`, lowered by oldTv() to one classic script) works for each:
// `PAGE=dom` builds the DOM guide into dist/dom, else the canvas guide into dist/canvas (dist/tv-* with TV=1).
const page = process.env.PAGE === "dom" ? "dom" : "index";
const tv = process.env.TV === "1";
export default defineConfig({
  plugins: [tvApp({ adapter: "viestack", html: page === "index" }), ...(tv ? [oldTv()] : [])],
  // One solid-js: the linked tv-ui packages (vendor/tv-ui) would otherwise bring their own copy.
  resolve: { dedupe: ["solid-js", "@solidjs/signals", "@solidjs/universal", "@solidjs/web"] },
  build: {
    outDir: `dist/${tv ? "tv-" : ""}${page === "dom" ? "dom" : "canvas"}`,
    emptyOutDir: true,
    rolldownOptions: {
      input: fileURLToPath(new URL(`./${page}.html`, import.meta.url)),
    },
  },
});
