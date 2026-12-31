// @ts-nocheck -- throwaway e2e proof, #69984: the same screens with the stylesheet before and after, compared pixel by pixel
import * as CP from "node:child_process"; import * as Crypto from "node:crypto"; import * as FS from "node:fs"; import * as P from "node:path"; import * as Z from "node:zlib"; import { DatabaseSync } from "node:sqlite"; import { it } from "vite-plus/test";
import { out as raw, sleep, freePort, startServer } from "./e2eSrv.ts"; import * as D from "./e2eDesk.ts"; import * as K from "./e2eKit.ts"; import * as W from "./e2eWs.ts"; import { begin, info, MAC, WIN } from "./e2eReal.ts";
// label: <system>-<desk|web|old>
const L = D.LABEL, KIND = L.split("-")[1], OUT = process.env.E2E_OUT, out = (s) => raw(`${L} ${s}`), BASE_BLOB = "2675d8036070e07058ba11780834699929e98dd7", HEAD_BLOB = "80182a7db5d9088cf0ca794a4b33100ec634b84b";
const save = async (n, buf) => { if (OUT) { FS.mkdirSync(OUT, { recursive: true }); FS.writeFileSync(P.join(OUT, `${L}-${n}.png`), buf); } else await D.png(`${L}-${n}`, buf); };
const css = P.join(D.repo, "apps/web/src/index.css"), blob = (s) => Crypto.createHash("sha1").update(`blob ${Buffer.byteLength(s)}\0`).update(s).digest("hex");
/** PNG to rows of pixels, 8 bits a channel. */
const decode = (b) => {
  let p = 8, w, h, depth, type; const parts = []; while (p < b.length) { const n = b.readUInt32BE(p), t = b.toString("latin1", p + 4, p + 8), d = b.subarray(p + 8, p + 8 + n); if (t === "IHDR") { w = d.readUInt32BE(0); h = d.readUInt32BE(4); depth = d[8]; type = d[9]; if (d[12]) throw new Error("interlaced"); } else if (t === "IDAT") parts.push(d); p += n + 12; }
  const ch = { 2: 3, 6: 4 }[type]; if (!ch) throw new Error(`png type ${type}`); const step = depth / 8, bpp = ch * step, line = w * bpp, z = Z.inflateSync(Buffer.concat(parts)), px = Buffer.alloc(line * h);
  for (let y = 0; y < h; y++) { const f = z[y * (line + 1)], s = y * (line + 1) + 1, o = y * line; for (let x = 0; x < line; x++) { const a = x >= bpp ? px[o + x - bpp] : 0, u = y ? px[o + x - line] : 0, c = x >= bpp && y ? px[o + x - line - bpp] : 0; let v = 0; if (f === 1) v = a; else if (f === 2) v = u; else if (f === 3) v = (a + u) >> 1; else if (f === 4) { const q = a + u - c, i = Math.abs(q - a), j = Math.abs(q - u), k = Math.abs(q - c); v = i <= j && i <= k ? a : j <= k ? u : c; } px[o + x] = z[s + x] + v; } }
  return { w, h, at: (i, c) => px[i * bpp + c * step] };
};
const diff = (a, b) => { if (a.equals(b)) { const p = decode(a); return { n: 0, max: 0, box: null, size: `${p.w}x${p.h}` }; } const x = decode(a), y = decode(b); if (x.w !== y.w || x.h !== y.h) return { n: -1, size: `${x.w}x${x.h} and ${y.w}x${y.h}` }; let n = 0, max = 0, l = 1e9, t = 1e9, r = -1, d = -1; for (let i = 0; i < x.w * x.h; i++) { let m = 0; for (let c = 0; c < 3; c++) m = Math.max(m, Math.abs(x.at(i, c) - y.at(i, c))); if (m) { n++; max = Math.max(max, m); const u = i % x.w, v = (i - u) / x.w; l = Math.min(l, u); r = Math.max(r, u); t = Math.min(t, v); d = Math.max(d, v); } } return { n, max, box: n ? [l, t, r, d] : null, size: `${x.w}x${x.h}` }; };
const colors = (b) => { const p = decode(b), s = new Set(); let blue = 0; for (let i = 0; i < p.w * p.h; i++) { const r = p.at(i, 0), g = p.at(i, 1), u = p.at(i, 2); s.add((r << 16) | (g << 8) | u); if (u - Math.max(r, g) > 40) blue++; } return { distinct: s.size, blue, share: ((blue * 100) / (p.w * p.h)).toFixed(1) }; };
const say = (d) => (d.n === 0 ? `0 pixels differ (${d.size})` : `${d.n} PIXELS DIFFER, at most ${d.max}, box ${JSON.stringify(d.box)} (${d.size})`);
const MD = `Here is the plan for the soup calculator.

## What changes

The portion count moves from the page into \`portions.ts\`, so the *shopping list* and the **timer** read the same number. See the [recipe notes](https://example.com/notes).

\`\`\`ts
// scale every ingredient to the number of guests
export function scale(items: Item[], guests: number): Item[] {
  const factor = guests / 4;
  return items.map((item) => ({ ...item, grams: Math.round(item.grams * factor) }));
}
\`\`\`

> Keep the salt below 6 g per person.

| Step | Minutes | Done |
| --- | --- | --- |
| Chop | 10 | yes |
| Simmer | 25 | no |

\`\`\`bash
npm run build && npm test -- --run "portions"
\`\`\`

\`\`\`diff
-const guests = 4;
+const guests = readGuests() ?? 4;
\`\`\`

1. Chop the onions
2. Heat the oil
   - low flame
   - no lid
`;
const THEME = [{ id: "harbor-lamp", label: "Harbor Lamp", appearance: "dark", colors: { canvas: "#10231c", surface: "#173127", surfaceRaised: "#1d3b30", accent: "#e0a458" }, variants: { light: { canvas: "#f4efe4", surface: "#fbf7ee", surfaceRaised: "#fffaf0", accent: "#8a4b12" } } }];
const VARIANTS = [["dark", "dark", 100], ["light", "light", 100], ["dark-contrast", "dark", 160], ["light-contrast", "light", 160], ["custom-dark", "dark", 100, "harbor-lamp"], ["custom-light", "light", 100, "harbor-lamp"], ["custom-dark-contrast", "dark", 160, "harbor-lamp"]].map(([name, mode, contrast, theme]) => ({ name, mode, contrast, theme })).filter((v) => !process.env.E2E_VARIANTS || process.env.E2E_VARIANTS.split(",").includes(v.name));
const PAGES = [["thread", null, "npm run build"], ["thread-top", null, "npm run build"], ["general", "/settings/general", "General"], ["appearance", "/settings/appearance", "Contrast"], ["chat", "/settings/chat", "Chat"], ["keybindings", "/settings/keybindings", "Keybindings"]];
it("colors", async () => {
  info(); W.dropGitEnv(); const root = K.tmp("col"), R = (n) => P.join(root, n), proj = K.repo(R("recipes")), ctl = R("ctl"), md = R("reply.md"), home = R("home"); FS.writeFileSync(md, MD); FS.mkdirSync(P.join(home, "userdata"), { recursive: true });
  // two real builds of one checkout: the head's stylesheet, then the same file without the pull request's lines
  const env = { ...process.env }; delete env.VITEST; delete env.NODE_ENV; const dir = KIND === "desk" ? P.join(D.server, "dist/client") : P.join(D.repo, "apps/web/dist"), make = () => (KIND === "desk" ? D.build(L) : D.sh("vp", ["run", "--filter", "@t3tools/web", "build"], { shell: true, env }));
  const now = FS.readFileSync(css, "utf8").replace(/\r\n/g, "\n"), before = now.replace(/ {2}\/\* Tailwind's greys have[^\n]*\n(?: {2}--color-(?:zinc|neutral)-\d+: [^\n]*\n){4}/, ""); if (blob(now) !== HEAD_BLOB || blob(before) !== BASE_BLOB) throw new Error(`stylesheet ${blob(now)} ${blob(before)}`);
  const built = process.env.E2E_BUILT; if (built) { for (const n of ["head", "base"]) FS.cpSync(P.join(built, n), R(n), { recursive: true }); } else { make(); FS.cpSync(dir, R("head"), { recursive: true }); FS.writeFileSync(css, before); make(); FS.cpSync(dir, R("base"), { recursive: true }); FS.writeFileSync(css, now); }
  // one folder holds both builds, their file names carry a content hash. index.html picks the build.
  const list = (d) => FS.readdirSync(d, { recursive: true }).map(String).filter((f) => FS.statSync(P.join(d, f)).isFile()); let shared = 0; const clash = [], only = { head: 0, base: 0 }, heads = new Set(list(R("head")));
  for (const f of list(R("base"))) { if (!heads.has(f)) { only.base++; FS.mkdirSync(P.dirname(P.join(dir, f)), { recursive: true }); continue; } heads.delete(f); if (FS.readFileSync(P.join(R("head"), f)).equals(FS.readFileSync(P.join(R("base"), f)))) shared++; else clash.push(f); } only.head = heads.size;
  FS.cpSync(R("head"), dir, { recursive: true }); for (const f of list(R("base"))) if (!FS.existsSync(P.join(dir, f))) FS.copyFileSync(P.join(R("base"), f), P.join(dir, f));
  out(`builds: ${shared} files the same, only in head ${only.head}, only in base ${only.base}, same name but other content ${JSON.stringify(clash.slice(0, 12))}`); if (clash.some((f) => /^assets/.test(f.replace(/\\/g, "/")))) throw new Error("builds cannot share a folder");
  const pick = (which) => FS.copyFileSync(P.join(R(which), "index.html"), P.join(dir, "index.html"));
  const settings = { automaticGitFetchInterval: 0, providerInstances: D.acp(md, ctl), defaultModelSelection: { instanceId: "e2e", model: "reply-1" } };
  const db = (q) => { const d = new DatabaseSync(P.join(home, "userdata/statev2.sqlite"), { readOnly: true }); try { return d.prepare(q).all(); } finally { d.close(); } };
  const prepare = async () => { D.addProject(home, proj); const id = await D.thread(home, proj, "Plan the soup calculator and show me `portions.ts`, the build command and the change.", "Soup calculator"); await K.until(() => db("select payload_json p from orchestration_v2_projection_runs").some((x) => JSON.parse(x.p).status === "completed"), 60_000, "turn over"); return id; };
  /** t: { name, ev, set(variant), open(route), reload, shot }. One screen at a time: base, head, and once more when they differ. */
  const walk = async (t, id, envId, { compare = true, variants = VARIANTS, pages = PAGES } = {}) => {
    const shots = {}; let same = 0, bad = 0;
    const load = async (which, page) => { pick(which); await t.reload(); await K.until(() => t.ev(`return document.body.innerText.includes(${JSON.stringify(page[2])})&&!document.fonts.status.includes("loading")`), 40_000, `${page[0]} shows`); await sleep(1500);
      await t.ev(`document.activeElement?.blur?.();for(const e of document.querySelectorAll('main *,[data-slot="sidebar-inset"] *'))if(e.scrollHeight>e.clientHeight+80&&/auto|scroll/.test(getComputedStyle(e).overflowY))e.scrollTop=${page[0] === "thread" ? "e.scrollHeight" : page[0] === "thread-top" ? "0" : "e.scrollTop"};`); await sleep(500);
      const grey = await t.ev(`return getComputedStyle(document.documentElement).getPropertyValue("--color-neutral-950").trim()`); if (/none/.test(grey) !== (which === "base")) throw new Error(`wrong build: ${which} has ${grey}`);
      let last = await t.shot(); for (let i = 0; i < 8; i++) { await sleep(350); const next = await t.shot(); if (next.equals(last)) break; last = next; } return { buf: last, grey }; };
    if (L.split("-")[3]) { // <system>-web-ctl-<look>: 12 loads of each build, then pixel by pixel: does head ever paint a value main never paints?
      const v = VARIANTS.find((x) => x.name === L.split("-").slice(3).join("-")); await t.set(v); for (const page of PAGES.slice(0, 2)) { await t.open(`/${envId}/${encodeURIComponent(id)}`); const got = { base: [], head: [] }, hashes = { base: new Set(), head: new Set() };
        for (let i = 0; i < 24; i++) { const which = [0, 3].includes(i % 4) ? "base" : "head", { buf } = await load(which, page), p = decode(buf); hashes[which].add(Crypto.createHash("sha1").update(buf).digest("hex").slice(0, 8)); got[which].push(p); if (i < 2) await save(`${v.name}-${page[0]}-${which}`, buf); }
        const { w, h } = got.base[0], pick3 = (p, i) => (p.at(i, 0) << 16) | (p.at(i, 1) << 8) | p.at(i, 2); let onlyHead = 0, onlyBase = 0, moveBase = 0, moveHead = 0; const where = []; for (let i = 0; i < w * h; i++) { const x = i % w, y = (i - x) / w; if (x >= 200 && x < 245 && y >= 108 && y < 130) continue; const a = new Set(got.base.map((p) => pick3(p, i))), b = new Set(got.head.map((p) => pick3(p, i))); if (a.size > 1) moveBase++; if (b.size > 1) moveHead++; if ([...b].some((c) => !a.has(c))) { onlyHead++; where.push([x, y, [...a].map((c) => c.toString(16)), [...b].map((c) => c.toString(16))]); } if ([...a].some((c) => !b.has(c))) onlyBase++; }
        out(`CONTROL ${v.name} ${page[0]} | 12 loads each, time label left out | pictures main ${hashes.base.size} head ${hashes.head.size} | pixels that change between loads of main alone ${moveBase}, of head alone ${moveHead} | values only head painted ${onlyHead}, only main ${onlyBase} | ${JSON.stringify(where.slice(0, 6))}`); }
      return {}; }
    if (L.split("-")[2] === "ctl") { // the same build against itself: which pictures does each build make?
      for (const v of VARIANTS.filter((x) => ["light", "light-contrast"].includes(x.name))) { await t.set(v); await t.open("/settings/keybindings"); const seen = new Map(), bufs = []; for (const which of ["base", "base", "head", "head", "base", "head", "head", "base", "base", "base", "head", "head", "base", "head", "base", "head"]) { const { buf } = await load(which, PAGES[5]), h = Crypto.createHash("sha1").update(buf).digest("hex").slice(0, 8); if (!seen.has(h)) { seen.set(h, { base: 0, head: 0 }); bufs.push(buf); } seen.get(h)[which]++; }
        out(`CONTROL ${v.name} keybindings | ${JSON.stringify([...seen])} | pictures against the first: ${bufs.slice(1).map((b) => say(diff(bufs[0], b))).join("; ")}`); }
      return {}; }
    for (const v of variants) { await t.set(v); for (const page of pages) { const name = `${t.name}-${v.name}-${page[0]}`; try {
      await t.open(page[1] ?? `/${envId}/${encodeURIComponent(id)}`); let a, b, d; const tries = [];
      for (let i = 0; i < (compare ? 4 : 1); i++) { a = await load("base", page); b = await load("head", page); d = diff(a.buf, b.buf); tries.push(d); if (!d.n) break; }
      const c = colors(b.buf), ca = colors(a.buf); shots[`${v.name}-${page[0]}`] = b.buf; if (d.n) bad++; else same++;
      const state = await t.ev(`const r=document.documentElement;return [r.classList.contains("dark")?"dark":"light",r.dataset.themeId??"standard",r.style.getPropertyValue("--appearance-contrast-boost")].join(" ")`);
      out(`${compare ? "SCREEN" : "OLD"} ${name} | ${say(d)}${tries.length > 1 ? ` | earlier tries ${tries.slice(0, -1).map(say).join("; ")}` : ""} | ${state} | ${c.distinct} colors | blue pixels base ${ca.share}% head ${c.share}% | ${a.grey} -> ${b.grey}`);
      if (c.distinct < 20) out(`BLANK? ${name}`); await save(`${name}-head`, b.buf); if (d.n || (v.name === "dark" && page[0] === "thread")) await save(`${name}-base`, a.buf);
    } catch (e) { bad++; out(`STOPPED ${name}: ${String(e.stack ?? e).slice(0, 500).replace(/\n/g, " / ")}`); try { await save(`${name}-stopped`, await t.shot()); } catch {} } } }
    out(`TOTAL ${t.name}: ${same} screens the same, ${bad} not`); return shots;
  };
  const store = (v) => `localStorage.setItem("t3code:themes:v1",${JSON.stringify(JSON.stringify(THEME))});localStorage.setItem("t3code:theme",${JSON.stringify(v.theme ?? v.mode)});localStorage.setItem("t3code:theme-appearance-mode",${JSON.stringify(v.mode)});localStorage.setItem("t3code:theme-follow-system","false");`;
  if (KIND === "desk") {
    pick("head"); const a = await D.launch(root, settings), { app, page } = a; try {
      const id = await prepare(); await begin(a); await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(1280, 800)); if (MAC) out(`network prompt ${D.declineNetwork()}`); await sleep(1000);
      out(`electron ${await app.evaluate(() => `${process.versions.electron} chromium ${process.versions.chrome}`)}, window ${await page.evaluate(() => `${innerWidth}x${innerHeight} at ${devicePixelRatio}`)}`);
      await walk({ name: "app", ev: (c) => page.evaluate(`(async()=>{${c}})()`), set: async (v) => { await page.evaluate(store(v)); await D.client(page, { appearanceContrast: v.contrast }); await page.reload(); await sleep(1500); }, open: (r) => a.go(`#${r}`), reload: () => page.reload(), shot: () => page.screenshot({ caret: "hide" }) }, id, a.environmentId);
    } finally { await a.close(); } out("DONE"); return;
  }
  FS.writeFileSync(P.join(home, "userdata/settings.json"), JSON.stringify(settings)); pick("head"); const s = await startServer(home, { T3CODE_AUTO_BOOTSTRAP_PROJECT_FROM_CWD: "false" }), id = await prepare(), { environmentId } = await (await fetch(`${s.origin}/.well-known/t3/environment`)).json(), token = () => /#token=([^\s\x1b]+)/.exec(K.must(home, ["pair"]))[1];
  const client = (v) => `${store(v)}const k="t3code:client-settings:v1",o=JSON.parse(localStorage.getItem(k)||"{}");localStorage.setItem(k,JSON.stringify({...o,onboardingCompletedAt:o.onboardingCompletedAt??new Date().toISOString(),appearanceContrast:${v.contrast}}));`, start = `const b=[...document.querySelectorAll("button")].find(e=>["Start without an agent","Start"].includes(e.textContent.trim()));b?.click();return !!b`;
  const chrome = async (name, opt, more) => { const b = await D.pw().chromium.launch({ headless: process.platform === "linux", args: ["--use-mock-keychain", "--no-sandbox"], ...opt }), page = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage(); try {
      out(`browser ${name} ${b.version()} ${await page.evaluate(() => navigator.userAgent)}`); await page.goto(`${s.origin}/pair#token=${token()}`); await sleep(6000); const ev = (c) => page.evaluate(`(async()=>{${c}})()`); for (let i = 0; i < 4 && (await ev(start)); i++) await sleep(1500);
      return await walk({ name, ev, set: (v) => ev(client(v)), open: async (r) => { await page.goto(`${s.origin}${r}`); }, reload: () => page.reload(), shot: () => page.screenshot({ caret: "hide" }) }, id, environmentId, more);
    } finally { await b.close(); } };
  try {
    if (KIND === "old") {
      const fresh = await chrome("current", { executablePath: process.env.E2E_NEW }), old = await chrome("chrome133", { executablePath: process.env.E2E_OLD }, { compare: false });
      for (const k of Object.keys(old)) if (fresh[k]) out(`HEAD 133 NEXT TO CURRENT ${k} | ${say(diff(old[k], fresh[k]))}`); out("DONE"); return;
    }
    if (MAC && !L.includes("ctl")) { const sw = R("mode.swift"); FS.writeFileSync(sw, `import CoreGraphics\nlet d = CGMainDisplayID()\nlet o = [kCGDisplayShowDuplicateLowResolutionModes as String: true] as CFDictionary\nlet all = (CGDisplayCopyAllDisplayModes(d, o) as! [CGDisplayMode]).sorted { $0.width < $1.width }\nif let m = all.first(where: { $0.width >= 1440 && $0.height >= 860 }) { var c: CGDisplayConfigRef?; CGBeginDisplayConfiguration(&c); CGConfigureDisplayWithDisplayMode(c, d, m, nil); print("set", CGCompleteDisplayConfiguration(c, .forSession).rawValue, m.width, m.height) }\n`); out(`display ${CP.spawnSync("swift", [sw], { encoding: "utf8", timeout: 120_000 }).stdout?.trim()}`);
      for (const k of ["useGPUProcessForDOMRenderingEnabled", "acceleratedDrawingEnabled"]) CP.spawnSync("defaults", ["write", "com.apple.Safari", `WebKitPreferences.${k}`, "-bool", "false"]); CP.spawnSync("open", ["-a", "Safari"]); await sleep(6000); CP.spawnSync("osascript", ["-e", 'tell application "Safari" to quit'], { timeout: 20_000 }); await sleep(2000); out(`safaridriver --enable ${CP.spawnSync("sudo", ["-n", "safaridriver", "--enable"]).status}`);
      const port = await freePort(), drv = CP.spawn("safaridriver", ["-p", String(port)], { stdio: "ignore" }); await sleep(2500); let se;
      const call = async (method, p, b) => { const r = await fetch(`http://127.0.0.1:${port}${p}`, { method, signal: AbortSignal.timeout(90_000), headers: { "content-type": "application/json" }, ...(method === "POST" ? { body: JSON.stringify(b ?? {}) } : {}) }), j = await r.json(); if (j.value?.error) throw new Error(`${p.split("/").slice(3).join("/")}: ${j.value.error} ${String(j.value.message).slice(0, 300)}`); return j.value; };
      try { for (let i = 1; !se; i++) try { se = await call("POST", "/session", { capabilities: { alwaysMatch: { browserName: "safari" } } }); } catch (e) { out(`session try ${i}: ${String(e).slice(0, 300)}`); if (i > 3) throw e; await sleep(3000); }
        const S = `/session/${se.sessionId}`; out(`browser ${se.capabilities.browserName} ${se.capabilities.browserVersion} ${se.capabilities.platformName}`); const ev = (c) => call("POST", `${S}/execute/async`, { script: `const done=arguments[arguments.length-1];(async()=>{${c}})().then((v)=>done(v??null),e=>done({failed:String(e)}))`, args: [] }).then((v) => { if (v?.failed) throw new Error(v.failed); return v; }), go = (url) => call("POST", `${S}/url`, { url });
        await call("POST", `${S}/window/rect`, { x: 0, y: 30, width: 1280, height: 850 }); await go(`${s.origin}/pair#token=${token()}`); await sleep(6000); for (let i = 0; i < 4 && (await ev(start)); i++) await sleep(1500); out(`safari page ${await ev('return innerWidth+"x"+innerHeight+" at "+devicePixelRatio')}`);
        const driver = async () => Buffer.from(await call("GET", `${S}/screenshot`), "base64"), screen = async () => { const [x, y, w, h] = await ev("return [screenX,screenY+outerHeight-innerHeight,innerWidth,innerHeight]"), f = R("safari.png"); CP.spawnSync("screencapture", ["-x", "-R", `${x},${y},${w},${h}`, f]); return FS.readFileSync(f); };
        await go(`${s.origin}/settings/general`); await sleep(3000); const probe = colors(await driver()).distinct, way = probe > 20 ? driver : screen; out(`safari picture by ${way === driver ? "webdriver" : "screen capture"}, ${probe} colors in the webdriver one`);
        await walk({ name: "safari", ev, set: (v) => ev(client(v)), open: (r) => go(`${s.origin}${r}`), reload: () => call("POST", `${S}/refresh`), shot: way }, id, environmentId);
      } catch (e) { out(`STOPPED safari: ${String(e.stack ?? e).slice(0, 900).replace(/\n/g, " / ")}`); } finally { if (se) await call("DELETE", `/session/${se.sessionId}`).catch(() => {}); drv.kill(); }
    }
    await chrome("chrome", { channel: "chrome" }); out("DONE");
  } finally { await s.stop(); }
}, 2_700_000);
