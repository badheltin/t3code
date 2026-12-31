// @ts-nocheck -- throwaway e2e proof
import * as CP from "node:child_process"; import * as FS from "node:fs"; import * as P from "node:path"; import { it } from "vite-plus/test";
it("updates", async () => {
  if (process.env.HOME !== "/Users/runner") throw new Error("not a runner");
  const env = { ...process.env }; for (const k of ["VITEST", "NODE_ENV", "NODE_OPTIONS", "VITE_PLUS_CLI_BIN"]) delete env[k];
  if (true) { const b = CP.spawnSync("bash", [P.join(import.meta.dirname, "e2eBuild.sh"), P.resolve(import.meta.dirname, "../../..")], { env, encoding: "utf8", maxBuffer: 1e9 }); const t = b.stdout + b.stderr; FS.writeSync(1, t.split("\n").filter((l) => /^\d+s /.test(l)).concat(b.status ? t.slice(-2500).split("\n") : []).map((l) => "E2E [build] " + l).join("\n") + "\n"); if (b.status) throw new Error("build failed"); }
  for (const c of ["wf"]) {
    await new Promise((r) => CP.spawn(process.execPath, [P.join(import.meta.dirname, "e2eUpd.mjs"), c], { env: { HOME: process.env.HOME, USER: process.env.USER, PATH: process.env.PATH, LAB: "1", LABREL: P.join(process.env.HOME, "rel") }, stdio: ["ignore", 1, 1] }).once("exit", r));
    for (const d of [".t3", "proj", "backup", ".local/bin/t3", "tries", "tries.go"]) FS.rmSync(P.join(process.env.HOME, d), { recursive: true, force: true });
  }
}, 1_800_000);
