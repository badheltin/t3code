// @ts-nocheck -- throwaway e2e proof, #69983: leave a terminal while a command runs, come back and type, in the installed desktop app
import * as CP from "node:child_process"; import * as FS from "node:fs"; import * as P from "node:path"; import { it } from "vite-plus/test";
import { sleep } from "./e2eSrv.ts"; import * as D from "./e2eDesk.ts"; import * as A from "./e2eApp.ts"; import * as I from "./e2eInst.ts"; import * as W from "./e2eWs.ts"; const { out } = A;
const win = process.platform === "win32", REPLY = /\\u001b\[\d+;\d+R/;
it("come back", async () => {
  D.os(); W.dropGitEnv(); D.build(D.LABEL); const root = D.tmp("re"); process.env.E2E_EXE = await I.install(root);
  let pw = "pwsh.exe"; if (!win) { const pd = P.join(root, "psbin"); FS.mkdirSync(pd); D.sh("sh", ["-c", `curl -fsSL https://github.com/PowerShell/PowerShell/releases/download/v7.6.5/powershell-7.6.5-osx-arm64.tar.gz | tar xz -C '${pd}' && chmod +x '${pd}/pwsh'`]); pw = P.join(pd, "pwsh"); }
  out(`pwsh ${CP.spawnSync(pw, ["--version"], { encoding: "utf8" }).stdout?.trim()}`);
  const only = D.LABEL.split("@")[1]?.split("_"); const plain = win ? "cmd" : "zsh"; for (const kind of only ? [only[0] === plain ? plain : "pwsh"] : ["pwsh", plain]) await A.guard(kind, async () => {
    const ps = kind === "pwsh", shell = ps ? pw : win ? "C:\\Windows\\System32\\cmd.exe" : "/bin/zsh", R = P.join(root, kind); FS.mkdirSync(R);
    const a = await A.start(R, { automaticGitFetchInterval: 0, providerInstances: D.acp() }, { ...(win ? (ps ? {} : { T3CODE_TERMINAL_SHELL: shell }) : { SHELL: shell }), POWERSHELL_UPDATECHECK: "Off" }); let ws;
    try {
      let replies = 0, resizes = 0, asked = 0, marks = []; const mark = (n) => marks.push([n, Date.now()]); a.page.on("websocket", (w) => { w.on("framesent", (f) => { const p = String(f.payload); if (p.includes("terminal.write") && REPLY.test(p)) replies++; if (p.includes("terminal.resize")) { resizes++; mark("size"); } if (p.includes("terminal.attach")) mark("attach"); }); w.on("framereceived", (f) => { if (String(f.payload).includes("\\u001b[6n")) { asked++; mark("query"); } }); }); await a.page.reload(); await sleep(3000);
      const dir = D.gitRepo(P.join(R, "acme")); D.addProject(a.home, dir); ws = await W.connect(a.home, a.origin); const pid = W.projectId(a.home, dir); await sleep(2000);
      const type = async (t) => { await a.page.keyboard.type(t, { delay: 20 }); await a.page.keyboard.press("Enter"); };
      const nap = (s) => (ps ? `Start-Sleep ${s}` : win ? `ping -n ${s + 1} 127.0.0.1 >NUL` : `sleep ${s}`), put = (n) => (ps ? `echo ok; Set-Content ${n} ok` : win ? `echo ok& echo ok> ${n}` : `echo ok; echo ok > ${n}`);
      const cases = ["away", "resize", "ctrlc"].flatMap((c) => (ps ? [1, 2, 3] : [1, 2]).map((i) => [c, i])).concat([["early", 1], ["idle", 1]]).concat(ps ? [3.6, 3.75, 3.85, 3.9, 3.95, 4, 4.05, 4.15].map((x) => ["load", x]) : []).filter(([c]) => !only || only[0] === plain || only.includes(c));
      for (const [c, i] of cases) await A.guard(`${kind} ${c} ${i}`, async () => {
        const tag = `${c}${i}`, id = await W.launch(ws, pid, { title: `Tidy the cart ${tag}`, provider: "e2e", model: "reply-1", root: true }); await D.until(() => W.recs(a.home, "runs", id).at(-1)?.status === "completed", 60_000, "agent");
        const view = async () => { await a.go(`#/${a.environmentId}/${id}`); await sleep(1200); const x = a.page.getByRole("textbox", { name: /terminal/i }).last(), b = a.page.getByRole("button", { name: "Toggle terminal drawer" }).filter({ visible: true }).first(); if (!(await x.isVisible().catch(() => false)) && (await b.count())) await b.click(); await sleep(2500); await x.focus(); };
        const ran = async (k, ms = 5000) => { const f = P.join(dir, `${tag}k${k}.txt`), t = Date.now(); await type(put(`${tag}k${k}.txt`)); return (await D.until(() => FS.existsSync(f), ms)) ? `${Date.now() - t} ms` : "NEVER"; };
        const size0 = await a.page.evaluate(() => [innerWidth, innerHeight]); await view(); await sleep(4000); const before = await ran(0, 10_000);
        if (c !== "idle") { await type(nap(4)); } const t0 = Date.now(); if (c !== "idle") await sleep(800); replies = resizes = asked = 0; marks = []; await a.go("#/"); let size = "";
        if (c === "resize") { await sleep(500); await a.page.evaluate(() => window.resizeTo(outerWidth - 180, outerHeight - 120)); await sleep(1000); let s = await a.page.evaluate(() => [innerWidth, innerHeight]); size = `real window ${size0} to ${s}`; if (String(s) === String(size0)) { await a.page.setViewportSize({ width: size0[0] - 180, height: size0[1] - 120 }); s = await a.page.evaluate(() => [innerWidth, innerHeight]); size = `page only ${size0} to ${s}`; } }
        if (c === "load") await sleep(Math.max(0, i * 1000 - (Date.now() - t0))); else await sleep(c === "early" ? 0 : 6000); await view(); if (c === "early" || c === "load") await sleep(3000); const order = marks.slice(0, 5).map(([n, t]) => `${n} ${t - t0}`).join(", "); const got = [];
        if (c === "ctrlc") { await a.page.keyboard.press("Control+c"); await sleep(700); got.push(`after ctrl+c ${await ran(1)}`); await type(nap(60)); await sleep(1500); await a.page.keyboard.press("Control+c"); await sleep(700); got.push(`60 s command stopped with ctrl+c, next ${await ran(2)}`); } else for (const k of [1, 2, 3]) got.push(await ran(k));
        await sleep(500); await D.png(`${D.LABEL}-${kind}-${tag}`, await a.page.screenshot()); const sent = { replies, resizes, asked };
        let text = ""; ws.call("terminal.attach", { threadId: id, terminalId: "term-1", cwd: dir, cols: 120, rows: 30, supportsSnapshotSequenceState: true }, (es) => { for (const e of es) text += e.data ?? e.snapshot?.history ?? ""; }).catch(() => {}); await sleep(1200); const plain = text.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, ""), stray = /\d+;\d+R|\^\[\[/.exec(plain);
        out(`RESULT ${kind} ${tag}: before leaving ${before} | back: ${got.join(", ")} | stray ${stray ? JSON.stringify(plain.slice(Math.max(0, stray.index - 60), stray.index + 30)) : "none"} in ${plain.length} chars | cursor asked ${sent.asked}, replies ${sent.replies}, resizes ${sent.resizes} ${size}${c === "load" ? ` | ms after the command: ${order}` : ""}`);
        if (c === "resize") { await a.page.evaluate(() => window.resizeTo(outerWidth + 180, outerHeight + 120)); if (size.startsWith("page")) await a.page.setViewportSize({ width: size0[0], height: size0[1] }); } await ws.call("terminal.close", { threadId: id, terminalId: "term-1" }).catch(() => {});
      });
      if (ps) out(`shell in use: ${JSON.stringify(CP.spawnSync(win ? "tasklist" : "ps", win ? ["/FI", "IMAGENAME eq pwsh.exe"] : ["-axo", "comm"], { encoding: "utf8" }).stdout.split("\n").filter((l) => /pwsh/.test(l)).length)} pwsh processes`);
    } finally { ws?.close(); await a.close(); }
  }); out("done");
}, 2_400_000);
