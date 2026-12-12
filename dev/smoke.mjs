// fork: smoke test. Opens the dev page (dev/index.html with the mock Home Assistant) in a headless Chrome and visits every
// page, every settings tab and a few popups, on a desktop and a phone screen. Fails on an uncaught error, a console error or
// a page that draws nothing. No dependencies: a small static server here, Chrome through its DevTools protocol (WebSocket).
//   npm run smoke            (builds dev/build first)
//   CHROME=/path/to/chrome npm run smoke
import { createServer } from "node:http";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { spawn } from "node:child_process";

const ROOT = resolve(import.meta.dirname, "..");
const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(existsSync);
if (!CHROME) { console.error("smoke: no Chrome found, set CHROME=/path/to/chrome"); process.exit(2); }
const sleep = ms => new Promise(r => setTimeout(r, ms));

// static files from the repository (dev/index.html loads ./mock-hass.js and ./build/hacasa-nova.js); missing room photos are plain 404s
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".css": "text/css" };
const server = createServer(async (req, res) => {
  const path = join(ROOT, decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (!path.startsWith(ROOT)) { res.writeHead(403).end(); return; }
  try { const b = await readFile(path); res.writeHead(200, { "content-type": TYPES[extname(path)] || "application/octet-stream" }).end(b); } catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const BASE = `http://127.0.0.1:${server.address().port}/dev/index.html`;

const profile = await mkdtemp(join(tmpdir(), "hcn-smoke-"));
const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--lang=en-US", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
const wsUrl = await new Promise((ok, no) => { let buf = ""; chrome.stderr.on("data", d => { buf += d; const m = buf.match(/DevTools listening on (ws:\/\/\S+)/); if (m) ok(m[1]); }); setTimeout(() => no(new Error("Chrome did not start")), 15000); });
const port = new URL(wsUrl).port;
const page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === "page");

// a minimal DevTools client
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(r => ws.addEventListener("open", r, { once: true }));
let seq = 0; const waiting = new Map(), problems = [];
ws.addEventListener("message", ev => {
  const m = JSON.parse(ev.data);
  if (m.id && waiting.has(m.id)) { const { ok, no } = waiting.get(m.id); waiting.delete(m.id); m.error ? no(new Error(m.error.message)) : ok(m.result); return; }
  if (m.method === "Runtime.exceptionThrown") problems.push("exception: " + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).split("\n").slice(0, 3).join(" | "));
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") problems.push("console.error: " + m.params.args.map(a => a.value ?? a.description ?? "").join(" ").slice(0, 300));
  if (m.method === "Log.entryAdded" && m.params.entry.level === "error" && m.params.entry.source !== "network") problems.push("log: " + m.params.entry.text.slice(0, 300));
});
const send = (method, params = {}) => new Promise((ok, no) => { const id = ++seq; waiting.set(id, { ok, no }); ws.send(JSON.stringify({ id, method, params })); });
const evaluate = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
await send("Runtime.enable"); await send("Log.enable"); await send("Page.enable");

// what a page has to show: the panel, something drawn in it, and no dev error box
const CHECK = sel => `(async () => {
  for (let i = 0; i < 40; i++) { const el = document.querySelector("hacasa-nova"); if (el?.renderRoot?.querySelector(${JSON.stringify(sel)})) break; await new Promise(r => setTimeout(r, 100)); }
  const el = document.querySelector("hacasa-nova"), R = el?.renderRoot;
  if (!R) return "no panel";
  if ([...document.body.children].some(n => n.tagName === "PRE" && /error|Error/.test(n.textContent))) return "dev error box: " + [...document.body.children].find(n => n.tagName === "PRE").textContent.slice(0, 200);
  if (!R.querySelector(${JSON.stringify(sel)})) return "missing ${sel.replace(/"/g, "'")}";
  if ((R.textContent || "").trim().length < 40) return "page nearly empty";
  return "";
})()`;

let failed = 0, ran = 0;
async function step(name, fn) {
  problems.length = 0; ran++;
  let why = "";
  try { why = await fn(); } catch (e) { why = "threw: " + e.message; }
  await sleep(150);
  const all = [...new Set([why, ...problems].filter(Boolean))];
  if (all.length) { failed++; console.log(`✗ ${name}\n    ${all.join("\n    ")}`); } else console.log(`✓ ${name}`);
}
async function open(hash, sel) {
  await send("Page.navigate", { url: `${BASE}?smoke=${Date.now()}#${hash}` });
  await sleep(1200);
  return evaluate(CHECK(sel));
}

const ROUTES = [["/", ".strip"], ["/living_room", ".strip"], ["/-/media", ".mltitle, section.title"], ["/-/music", ".mltitle"], ["/-/photos", ".mltitle, section.title"],
  ["/-/sensors", "section"], ["/-/energy", "section"], ["/-/security", "section"], ["/-/system", "section"], ["/-/automations", "section"], ["/-/settings", "nav.tabs"]];
for (const [label, w, h, mobile] of [["desktop", 1280, 860, false], ["phone", 390, 844, true]]) {
  await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: mobile ? 3 : 1, mobile });
  for (const [hash, sel] of ROUTES) await step(`${label} ${hash}`, () => open(hash, sel));
  // every settings tab, by its button
  await open("/-/settings", "nav.tabs");
  const tabs = await evaluate(`[...document.querySelector("hacasa-nova").renderRoot.querySelectorAll("nav.tabs button")].length`);
  for (let i = 0; i < tabs; i++) await step(`${label} settings tab ${i + 1}/${tabs}`, async () => {
    const name = await evaluate(`(() => { const b = document.querySelector("hacasa-nova").renderRoot.querySelectorAll("nav.tabs button")[${i}]; b.click(); return b.textContent.trim(); })()`);
    await sleep(500);
    const n = await evaluate(`document.querySelector("hacasa-nova").renderRoot.querySelectorAll(".scontent .sgrp, .scontent .pcard").length`);
    return n ? "" : `tab "${name}" shows no section`;
  });
  // a few popups, opened the way the panel does (from the start page: next to the settings they open inside the preview)
  await open("/", ".strip");
  for (const pop of [{ type: "diag" }, { type: "mlhelp" }, { type: "people" }, { type: "weather" }]) await step(`${label} popup ${pop.type}`, async () => {
    await evaluate(`(() => { const el = document.querySelector("hacasa-nova"); el.openPopup(${JSON.stringify(pop)}); })()`);
    await sleep(pop.type === "diag" ? 1500 : 500);
    const ok = await evaluate(`!!document.querySelector("hacasa-nova").renderRoot.querySelector(".popup")`);
    await evaluate(`document.querySelector("hacasa-nova").popup = null`);
    return ok ? "" : "no popup drawn";
  });
}

ws.close(); chrome.kill(); server.close();
await sleep(300); await rm(profile, { recursive: true, force: true }).catch(() => {});
console.log(`\n${ran - failed}/${ran} passed`);
process.exit(failed ? 1 : 0);
