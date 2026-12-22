import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { transformAsync } from "@solidjs/compiler";

/** The JSX runtime of tv-ui's renderer-agnostic packages: components only, no renderer. */
export const KIT_JSX = "@tv-ui/base/jsx-runtime";

// Rolldown config for one workspace package: ESM in dist, its deps, peers and own subpaths external,
// Solid JSX compiled for tv-ui's runtime. Every entry point is an export of package.json
// (`./dist/<path>.js` built from `src/<path>.ts` or `.tsx`), and modules are kept one file each, so an
// app's bundler drops what the app does not import (an opt-in subpath costs nothing until imported).
export function packageConfig(dir) {
  const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  const deps = [...Object.keys({ ...pkg.dependencies, ...pkg.peerDependencies }), pkg.name];
  const source = (built) => {
    const path = built.replace(/^\.\/dist\//, "src/").replace(/\.js$/, "");
    return [".ts", ".tsx"].map((ext) => path + ext).find((f) => existsSync(join(dir, f)));
  };
  const input = Object.values(pkg.exports)
    .filter((e) => typeof e === "object" && e.import)
    .map((e) => source(e.import))
    .filter(Boolean);
  return {
    input: input.map((f) => join(dir, f)),
    output: {
      dir: join(dir, "dist"),
      format: "esm",
      sourcemap: true,
      preserveModules: true,
      preserveModulesRoot: join(dir, "src"),
    },
    external: (id) => id.startsWith("node:") || deps.some((d) => id === d || id.startsWith(d + "/")),
    plugins: [solidJsx()],
  };
}

/** Compiles .tsx/.jsx in Solid's universal mode against tv-ui's runtime: the builds and Vitest. */
export function solidJsx(id = /\.[jt]sx$/) {
  return {
    name: "solid-jsx",
    enforce: "pre",
    transform: {
      filter: { id },
      async handler(code, id) {
        const out = await transformAsync(code, {
          filename: id,
          moduleName: KIT_JSX,
          generate: "universal",
          sourceMap: true,
        });
        return { code: out.code, map: out.map };
      },
    },
  };
}
