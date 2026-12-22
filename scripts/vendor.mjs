// Builds what the workspace links from vendor/tv-ui (see pnpm-workspace.yaml): installs tv-ui's own
// dependencies there and builds its packages and @js-stack/renderer from its vendor/stack. Run it once
// after `git submodule update --init --recursive`, and again after the submodule moves to a newer commit.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const tvui = fileURLToPath(new URL("../vendor/tv-ui", import.meta.url));
if (!existsSync(`${tvui}/vendor/stack/packages/renderer/package.json`)) {
  throw new Error("vendor/tv-ui is not checked out: run git submodule update --init --recursive");
}
const run = (args) => execFileSync("pnpm", args, { cwd: tvui, stdio: "inherit" });
run(["install", "--frozen-lockfile"]);
// The renderer and its focus package, then every tv-ui package (not its apps or its docs site).
run(["--filter", "./vendor/stack/packages/*", "--filter", "./packages/*", "build"]);
