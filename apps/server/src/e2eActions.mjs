// throwaway: made-up GitHub Actions jobs for the repo's fake GitHub host
import fs from "node:fs";
const LOG = process.env.E2E_ACTIONS_LOG, RUN = 20_000, O = "/repos/acme/widgets/";
const jobs = [[5001, 500, "CI 500", "Build", "success"], [5002, 500, "CI 500", "Test", "failure"], [5003, 500, "CI 500", "Deploy", "cancelled"], [5011, 501, "CI 501", "Test", "failure"], [5012, 501, "CI 501", "Lint", "failure"]].map(([id, run, wf, name, end]) => ({ id, run, wf, name, end, n: 1, since: 0 }));
const iso = (t) => new Date(t).toISOString(), busy = (j) => Date.now() - j.since < RUN, T0 = Date.now() - 600_000;
const again = (j) => { j.id += 10_000; j.n++; j.since = Date.now(); };
globalThis.e2eNodes = (host) => jobs.map((j) => ({ __typename: "CheckRun", id: `CR${j.id}`, databaseId: j.id, pendingDeploymentRequest: null, name: j.name, status: busy(j) ? "IN_PROGRESS" : "COMPLETED", conclusion: busy(j) ? null : j.end.toUpperCase(), startedAt: iso(j.since || T0), completedAt: busy(j) ? null : iso(j.since ? j.since + RUN : T0 + 60_000), detailsUrl: `https://${host}/acme/widgets/actions/runs/${j.run}/job/${j.id}`, isRequired: false, checkSuite: { id: `CS${j.run}`, workflowRun: { id: `WR${j.run}`, databaseId: j.run, runAttempt: 1, createdAt: iso(T0), url: `https://${host}/acme/widgets/actions/runs/${j.run}`, event: "pull_request", runNumber: j.run, workflow: { id: `W${j.run}`, name: j.wf } } } }));
const text = (j) => Array.from({ length: 400 }, (_, i) => `2026-12-23T10:00:00.0000000Z ${j.wf} ${j.name} attempt ${j.n} line ${i + 1}`).join("\n") + `\n\u001b[31mFAILED ${j.wf} / ${j.name}, attempt ${j.n}\u001b[0m\n`;
globalThis.e2eActions = (method, path) => {
  if (!path.startsWith(O)) return; const p = path.slice(O.length); let m; const J = (status, o) => ({ status, type: "application/json", text: JSON.stringify(o) });
  if (/^actions\/(jobs|runs\/)/.test(p) || p.startsWith("check-runs/")) fs.appendFileSync(LOG, `${Date.now()} ${method} ${p}\n`); const by = (id) => jobs.find((j) => j.id === +id);
  if ((m = /^actions\/jobs\/(\d+)\/logs$/.exec(p))) { const j = by(m[1]); return !j || busy(j) || j.end === "cancelled" ? J(404, { message: "Not Found" }) : { status: 200, type: "text/plain", text: text(j) }; }
  if ((m = /^actions\/jobs\/(\d+)\/rerun$/.exec(p)) && method === "POST") { const j = by(m[1]); if (!j) return J(404, {}); again(j); return J(201, {}); }
  if ((m = /^actions\/jobs\/(\d+)$/.exec(p))) { const j = by(m[1]); return j ? J(200, { id: j.id, run_id: j.run }) : J(404, {}); }
  if ((m = /^actions\/runs\/(\d+)\/jobs$/.exec(p))) { const l = jobs.filter((j) => j.run === +m[1]); return J(200, { total_count: l.length, jobs: l.map((j) => ({ id: j.id, conclusion: busy(j) ? null : j.end })) }); }
  if ((m = /^actions\/runs\/(\d+)\/rerun-failed-jobs$/.exec(p)) && method === "POST") { jobs.filter((j) => j.run === +m[1] && j.end !== "success" && !busy(j)).forEach(again); return J(201, {}); }
  if (p === "actions/runs") return { ...J(200, { total_count: 0, workflow_runs: [], e2e: jobs.map((j) => `${j.id}${busy(j)}`) }), etag: true };
  if ((m = /^check-runs\/(\d+)(\/annotations)?$/.exec(p))) { const j = by(m[1]); return !j ? J(404, {}) : m[2] ? J(200, [{ annotation_level: "failure", message: "The run was canceled by @someone." }]) : J(200, { conclusion: busy(j) ? null : j.end, output: { title: "Canceled before it started", summary: null } }); }
};
