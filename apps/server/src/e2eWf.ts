// @ts-nocheck -- throwaway e2e proof, workflow files and readers
import * as FS from "node:fs"; import * as P from "node:path"; import { DatabaseSync } from "node:sqlite"; import { sleep } from "./e2eSrv.ts";
const wf = (tries, name, body, extra = "") => `const { workflow, step } = T3;
import { appendFileSync, existsSync } from "node:fs";
const TRIES = ${JSON.stringify(tries)};
const tried = (n) => appendFileSync(TRIES, n + " " + Date.now() + "\\n");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (n, f) => step(n, { returns: Schema.Unknown }, Effect.tryPromise({ try: () => { tried(n); return f(); }, catch: (e) => e }));
export default workflow("${name}", { version: 1, payload: Schema.Struct({})${extra} }, Effect.fn(function* () {
${body}
}));
`;
export const files = (tries) => ({
  "nightly-report": wf(tries, "nightly-report", 'yield* run("collect", async () => 1); yield* run("build", async () => { while (!existsSync(TRIES + ".go")) await wait(100); return 1; });'),
  "late-throw": wf(tries, "late-throw", 'yield* run("read", () => new Promise((resolve) => { setTimeout(() => resolve(JSON.parse("not json")), 3000); }));'),
  waits: wf(tries, "waits", 'yield* T3.wait("verdict", { returns: Schema.String });'),
  tidy: wf(tries, "tidy", 'yield* run("tidy", async () => 1);'),
});
export const lab = (home, tries, only) => { FS.mkdirSync(P.join(home, "workflows"), { recursive: true }); FS.writeFileSync(tries, ""); for (const [n, t] of Object.entries(files(tries))) if (!only || only.includes(n)) FS.writeFileSync(P.join(home, "workflows", `${n}.ts`), t);
  const sql = (q) => { try { const d = new DatabaseSync(P.join(home, "userdata/statev2.sqlite"), { readOnly: true }); try { return d.prepare(q).all(); } finally { d.close(); } } catch { return []; } };
  const o = { sql, count: (s) => FS.readFileSync(tries, "utf8").split("\n").filter((l) => l.startsWith(s + " ")).length, row: (n) => sql(`select run_id id, status, held, detail from workflow_runs where workflow = '${n}'`)[0], starts: () => sql("select count from workflow_marks where run_id = '' and name = 'engine/starts'")[0]?.count ?? 0, go: () => FS.writeFileSync(tries + ".go", ""), show: (n) => { const r = o.row(n); return r ? `${n} ${r.status}${r.held ? " held" : ""}${r.detail ? ` "${r.detail}"` : ""}` : `${n} none`; },
    /** Prints every change of the stored number, so a stop and the start after it are both seen. */
    watch: (log) => { let was = null, on = true; (async () => { while (on) { const n = o.sql("select count(*) n from workflow_runs").length ? o.starts() : null; if (n !== null && n !== was) { log(`stored early ends ${was} -> ${n}`); was = n; } await sleep(60); } })(); return () => { on = false; }; } }; return o; };
