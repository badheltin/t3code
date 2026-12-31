// @ts-nocheck -- throwaway e2e proof
import * as CP from "node:child_process"; import * as FS from "node:fs"; import * as P from "node:path";
import { sleep } from "./e2eSrv.ts"; import * as D from "./e2eDesk.ts"; import * as K from "./e2eKit.ts";
/** A fresh Windows user: empty profile, AppData and LocalAppData. */
export const user = (root) => { delete process.env.PSModulePath; const u = P.join(root, "user"), e = { USERPROFILE: u, HOME: u, APPDATA: P.join(u, "AppData", "Roaming"), LOCALAPPDATA: P.join(u, "AppData", "Local") }; for (const d of [e.APPDATA, e.LOCALAPPDATA]) FS.mkdirSync(d, { recursive: true }); return e; };
export const npmWork = () => CP.spawnSync("powershell", ["-NoProfile", "-Command", "@(Get-CimInstance Win32_Process | Where-Object { $_.Name -ne 'powershell.exe' -and $_.CommandLine -match '@opencode/cli' }).Count"], { encoding: "utf8" }).stdout.trim();
export const welcome = async (a) => { const { page } = a; await K.size(a, 1200, 1000); await K.until(async () => /Set up your agents|You.re set/.test(await K.text(page)), 90_000, "welcome page"); await sleep(4000); };
export const near = async (page, n = 6) => { const l = (await K.text(page)).split("\n").map((x) => x.trim()).filter(Boolean), i = l.findIndex((x) => x === "OpenCode"); return i < 0 ? "OpenCode is not on the page" : l.slice(i, i + n).join(" / "); };
export const setUp = (page) => page.getByRole("button", { name: "Set up OpenCode" }).filter({ visible: true }).first();
