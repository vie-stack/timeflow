// The TimeFlow core's size: each module and the whole core bundled alone, minified, and gzipped, as an
// app that imports it would ship it (tree-shaken from one entry). Also the built pages' scripts.
//   node scripts/size.mjs
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { rolldown } from "rolldown";

const core = fileURLToPath(new URL("../../../packages/core/src/", import.meta.url));
const ENTRIES = {
  "core (everything)": `export * from "${core}index.ts";`,
  "time-scale": `export * from "${core}time-scale.ts";`,
  schedule: `export * from "${core}schedule.ts";`,
  lanes: `export * from "${core}lanes.ts";`,
  window: `export * from "${core}window.ts";`,
  loader: `export * from "${core}loader.ts";`,
  navigation: `export * from "${core}navigation.ts";`,
  "an EPG's use (scale, schedule, window, loader, navigation)": `export { timeScale, createSchedule, rowLayout, drawWindow, sameWindow, createRangeLoader, moveFocus, revealTime, revealRow } from "${core}index.ts";`,
};

const virtual = (code) => ({
  name: "entry",
  resolveId: (id) => (id === "entry" ? id : null),
  load: (id) => (id === "entry" ? code : null),
});

async function size(code) {
  const b = await rolldown({
    input: "entry",
    plugins: [virtual(code)],
    platform: "browser",
    logLevel: "silent",
  });
  const { output } = await b.generate({ format: "esm", minify: true });
  await b.close();
  const js = output[0].code;
  return { min: js.length, gzip: gzipSync(js, { level: 9 }).length };
}

console.log("| entry | min (B) | gzip (B) |\n|---|---|---|");
for (const [name, code] of Object.entries(ENTRIES)) {
  const s = await size(code);
  console.log(`| ${name} | ${s.min} | ${s.gzip} |`);
}

const dist = fileURLToPath(new URL("../dist/", import.meta.url));
if (existsSync(dist)) {
  console.log("\n| built page | script min (B) | gzip (B) |\n|---|---|---|");
  for (const page of readdirSync(dist)) {
    const assets = join(dist, page, "assets");
    if (!existsSync(assets)) continue;
    let min = 0;
    let gz = 0;
    for (const f of readdirSync(assets).filter((f) => f.endsWith(".js"))) {
      const js = readFileSync(join(assets, f));
      min += js.length;
      gz += gzipSync(js, { level: 9 }).length;
    }
    console.log(`| ${page} | ${min} | ${gz} |`);
  }
}
