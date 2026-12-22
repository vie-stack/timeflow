// Runs the TimeFlow bench in Chrome and prints a table: the canvas guide and the DOM guide, each in a
// fresh browser, on the same data. Serves the built pages (run `pnpm --filter epg-bench build`
// first, or `build:tv` with `--tv`), drives Chrome over its DevTools protocol (Node's own WebSocket, no
// driver), and reads the result the page posts.
//
//   node scripts/bench.mjs [--runs 3] [--throttle 4] [--tv] [--headed] [--pages canvas,dom]
//                          [--shot <folder>] [--out <file.json>] [--query "channels=200&days=7"]
//
// `--throttle N` slows the CPU N times (DevTools' CPU throttling): with `--tv` (the build lowered for
// Chrome 53) the nearest a desktop gets to an old TV. CHROME_PATH if Chrome is not in a usual place.
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? def : process.argv[i + 1];
};
const flag = (name) => process.argv.includes(`--${name}`);
const runs = Number(arg("runs", "1"));
const throttle = Number(arg("throttle", "1"));
const tv = flag("tv");
const headed = flag("headed");
const pages = arg("pages", "canvas,dom").split(",");
const shot = arg("shot");
const out = arg("out");
const query = arg("query", "");

const CHROME = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].find((p) => p && existsSync(p));
if (!CHROME) throw new Error("No Chrome found: set CHROME_PATH.");
const dist = fileURLToPath(new URL("../dist/", import.meta.url));
for (const page of pages)
  if (!existsSync(join(dist, `${tv ? "tv-" : ""}${page}`)))
    throw new Error(
      `No dist/${tv ? "tv-" : ""}${page}: run pnpm --filter epg-bench ${tv ? "build:tv" : "build"} first.`,
    );

const TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".png": "image/png",
  ".woff": "font/woff",
};
let onReport;
const server = createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  if (req.method === "POST" && url.pathname === "/report") {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      res.end("ok");
      onReport?.(JSON.parse(body));
    });
    return;
  }
  const file = normalize(join(dist, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
  if (!file.startsWith(dist) || !existsSync(file)) {
    res.statusCode = 404;
    return res.end();
  }
  res.setHeader("Content-Type", TYPES[extname(file)] ?? "application/octet-stream");
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const origin = `http://127.0.0.1:${server.address().port}`;

/** A minimal DevTools client over Node's WebSocket. */
async function devtools(ws) {
  const socket = new WebSocket(ws);
  await new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve);
    socket.addEventListener("error", reject);
  });
  let id = 0;
  const waiting = new Map();
  socket.addEventListener("message", (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && waiting.has(msg.id)) {
      waiting.get(msg.id)(msg);
      waiting.delete(msg.id);
    }
  });
  return {
    send: (method, params = {}) =>
      new Promise((resolve, reject) => {
        const n = ++id;
        waiting.set(n, (msg) =>
          msg.error ? reject(new Error(`${method}: ${msg.error.message}`)) : resolve(msg.result),
        );
        socket.send(JSON.stringify({ id: n, method, params }));
      }),
    close: () => socket.close(),
  };
}

/** The resident memory of Chrome's processes under `pid`, MB, by kind (browser, renderer, gpu, other). */
function rss(pid) {
  const ps = execFileSync("ps", ["-ax", "-o", "pid=,ppid=,rss=,command="], {
    encoding: "utf8",
  });
  const procs = ps
    .split("\n")
    .map((l) => /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(.*)$/.exec(l))
    .filter(Boolean)
    .map((m) => ({ pid: +m[1], ppid: +m[2], rss: +m[3], cmd: m[4] }));
  const out = { browser: 0, renderer: 0, gpu: 0, other: 0 };
  const walk = (p, depth) => {
    const kind =
      depth === 0
        ? "browser"
        : /--type=renderer/.test(p.cmd)
          ? "renderer"
          : /--type=gpu-process/.test(p.cmd)
            ? "gpu"
            : "other";
    out[kind] += p.rss / 1024;
    for (const c of procs.filter((q) => q.ppid === p.pid)) walk(c, depth + 1);
  };
  const root = procs.find((p) => p.pid === pid);
  if (root) walk(root, 0);
  for (const k of Object.keys(out)) out[k] = Math.round(out[k]);
  out.total = out.browser + out.renderer + out.gpu + out.other;
  return out;
}

async function runOne(page, run) {
  const profile = mkdtempSync(join(tmpdir(), "epg-bench-"));
  const chrome = spawn(
    CHROME,
    [
      ...(headed ? [] : ["--headless=new"]),
      `--user-data-dir=${profile}`,
      "--remote-debugging-port=0",
      "--window-size=1920,1080",
      "--force-device-scale-factor=1",
      "--js-flags=--expose-gc",
      "--enable-precise-memory-info",
      "--disable-background-timer-throttling",
      "--disable-renderer-backgrounding",
      "--disable-backgrounding-occluded-windows",
      "--no-first-run",
      "--no-default-browser-check",
      "about:blank",
    ],
    { stdio: "ignore" },
  );
  try {
    const portFile = join(profile, "DevToolsActivePort");
    for (let i = 0; i < 200 && !existsSync(portFile); i++) await new Promise((r) => setTimeout(r, 50));
    const port = readFileSync(portFile, "utf8").split("\n")[0];
    let target;
    for (let i = 0; i < 50 && !target; i++) {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      target = list.find((t) => t.type === "page");
      if (!target) await new Promise((r) => setTimeout(r, 100));
    }
    const dt = await devtools(target.webSocketDebuggerUrl);
    await dt.send("Page.enable");
    await dt.send("Emulation.setDeviceMetricsOverride", {
      width: 1920,
      height: 1080,
      deviceScaleFactor: 1,
      mobile: false,
    });
    if (throttle > 1) await dt.send("Emulation.setCPUThrottlingRate", { rate: throttle });
    const result = new Promise((resolve, reject) => {
      onReport = resolve;
      setTimeout(() => reject(new Error(`${page}: no result in 180 s`)), 180_000);
    });
    const url = `${origin}/${tv ? "tv-" : ""}${page}/${page === "dom" ? "dom" : "index"}.html?bench=1&report=${encodeURIComponent(`${origin}/report`)}${query ? `&${query}` : ""}`;
    await dt.send("Page.navigate", { url });
    const r = await result;
    r.rss = rss(chrome.pid);
    if (shot) {
      mkdirSync(shot, { recursive: true });
      // Without the result panel.
      await dt.send("Runtime.evaluate", {
        expression: "document.querySelector('pre') && document.querySelector('pre').remove()",
      });
      await new Promise((res) => setTimeout(res, 300));
      const { data } = await dt.send("Page.captureScreenshot", {
        format: "png",
      });
      writeFileSync(join(shot, `${tv ? "tv-" : ""}${page}-${run}.png`), Buffer.from(data, "base64"));
    }
    dt.close();
    return r;
  } finally {
    chrome.kill();
    await new Promise((r) => setTimeout(r, 300));
    rmSync(profile, { recursive: true, force: true });
  }
}

const results = [];
for (let run = 0; run < runs; run++)
  for (const page of pages) {
    const r = await runOne(page, run);
    r.page = page;
    r.run = run;
    r.throttle = throttle;
    r.tv = tv;
    results.push(r);
    process.stderr.write(`${page} run ${run}: done\n`);
  }
server.close();

const median = (xs) => {
  const s = xs.filter((x) => typeof x === "number").sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : undefined;
};
const get = (r, path) => path.split(".").reduce((o, k) => (o == null ? o : o[k]), r);
const ROWS = [
  ["first screen (ms from navigation)", "firstScreen"],
  ["scroll time 1500 px/s: fps", "scrollTime.fps"],
  ["  p95 frame (ms)", "scrollTime.p95"],
  ["  dropped frames", "scrollTime.dropped"],
  ["  main thread per frame: mean / p95 (ms)", "scrollTime.busy", "scrollTime.busyP95"],
  ["  most programs made", "scrollTime.cards"],
  ["scroll channels 1200 px/s: fps", "scrollChannels.fps"],
  ["  p95 frame (ms)", "scrollChannels.p95"],
  ["  dropped frames", "scrollChannels.dropped"],
  ["  main thread per frame: mean / p95 (ms)", "scrollChannels.busy", "scrollChannels.busyP95"],
  ["fast time scroll 6000 px/s: fps", "scrollFast.fps"],
  ["  p95 frame (ms)", "scrollFast.p95"],
  ["  dropped frames", "scrollFast.dropped"],
  ["  main thread per frame: mean / p95 (ms)", "scrollFast.busy", "scrollFast.busyP95"],
  ["focus move, key to its frame drawn: median / p95 (ms)", "keys.median", "keys.p95"],
  ["  key to the next frame's start: median / p95 (ms)", "keys.next", "keys.nextP95"],
  ["held Down (30 keys/s): fps", "heldDown.fps"],
  ["  dropped frames", "heldDown.dropped"],
  ["  main thread per frame: mean / p95 (ms)", "heldDown.busy", "heldDown.busyP95"],
  ["held Right (30 keys/s): fps", "heldRight.fps"],
  ["  dropped frames", "heldRight.dropped"],
  ["  main thread per frame: mean / p95 (ms)", "heldRight.busy", "heldRight.busyP95"],
  ["JS heap after start (MB)", "heapStartMB"],
  ["JS heap after scrolling (MB)", "heapScrolledMB"],
  ["JS heap at end (MB)", "heapEndMB"],
  ["renderer process RSS at end (MB)", "rss.renderer"],
  ["GPU process RSS at end (MB)", "rss.gpu"],
  ["all Chrome processes RSS (MB)", "rss.total"],
];
const header = `| measure (median of ${runs}${throttle > 1 ? `, CPU ${throttle}x slower` : ""}${tv ? ", Chrome 53 build" : ""}) | ${pages.join(" | ")} |`;
console.log(header);
console.log(`|${"---|".repeat(pages.length + 1)}`);
const cell = (p, path) => median(results.filter((r) => r.page === p).map((r) => get(r, path))) ?? "–";
for (const [label, path, path2] of ROWS)
  console.log(
    `| ${label} | ${pages.map((p) => (path2 ? `${cell(p, path)} / ${cell(p, path2)}` : cell(p, path))).join(" | ")} |`,
  );
console.log(`\nrefresh ${median(results.map((r) => r.refresh))} ms, GPU: ${results[0]?.gpu}`);
if (out) writeFileSync(out, JSON.stringify(results, null, 1));
