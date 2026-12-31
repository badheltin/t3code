// Fake api.github.com / github.com. Logs one line per request with the account it was made for.
import https from 'node:https'; import http from 'node:http'; import fs from 'node:fs';
const DIR = process.env.FAKE_DIR; const LOG = DIR + '/requests.jsonl';
const log = (o) => fs.appendFileSync(LOG, JSON.stringify({ t: Date.now(), ...o }) + '\n');
const state = { reader: { perm: 'READ' }, triage: { perm: 'TRIAGE' } }; // account -> { done, total, perTick }
const streams = {};
const of = (a) => (state[a] ??= { done: 3, total: 3 });
const iso = '2026-12-01T00:00:00Z';
const actor = { __typename: 'User', id: 'U1', login: 'demo', name: 'Demo', avatarUrl: 'https://avatars.githubusercontent.com/u/1' };
const conn = (nodes = []) => ({ nodes, totalCount: nodes.length, filteredCount: 0, pageInfo: { hasNextPage: false, endCursor: null, hasPreviousPage: false, startCursor: null } });
const T = (n) => `2026-12-22T0${n}:00:00Z`;
const bot = (login) => ({ __typename: 'Bot', id: login, login, avatarUrl: 'https://avatars.githubusercontent.com/u/2' });
const rv = (state, who = 'review-bot', writer = true, isMinimized = false) => ({ state, who, writer, isMinimized });
const A = 'APPROVED', C = 'COMMENTED', X = 'CHANGES_REQUESTED', D = 'DISMISSED';
const CASES = { 78: ['Replay missed events after reconnect', []] };
const cm = (id, body) => ({ __typename: 'PullRequestReviewComment', id, databaseId: 1, author: { ...actor, id: 'U2', login: 'sam', name: 'Sam' }, authorAssociation: 'MEMBER', body, createdAt: T(3), updatedAt: T(3), lastEditedAt: null, url: `https://github.com/acme/widgets/pull/78#discussion_${id}`, isMinimized: false, viewerCanUpdate: false, viewerCanDelete: false, viewerCanReact: true, reactionGroups: [], diffHunk: '', path: 'src/sync/replay.ts', pullRequestReview: { url: 'https://github.com/acme/widgets/pull/78#pullrequestreview-1' }, replyTo: null });
const th = (id, line, diffSide, isOutdated, body) => ({ __typename: 'PullRequestReviewThread', id, isResolved: false, isOutdated, path: 'src/sync/replay.ts', line, startLine: null, originalLine: line, originalStartLine: null, diffSide, startDiffSide: null, subjectType: 'LINE', viewerCanResolve: true, viewerCanUnresolve: true, viewerCanReply: true, resolvedBy: null, comments: () => conn([cm('C' + id, body)]) });
const THREADS = [th('T43', 43, 'RIGHT', false, 'This keeps every batch in memory. Can it stream instead?'), th('T34', 34, 'LEFT', false, 'Why is the old guard gone?'), th('T13', 13, 'RIGHT', true, 'This name is confusing.')];
const DIFF = () => fs.readFileSync(DIR + '/pr.diff');
const HEAD = fs.readFileSync(DIR + '/head-oid', 'utf8').trim();
import { spawn } from 'node:child_process';
const reviewsOf = (n) => (CASES[n]?.[1] ?? []).map((r, i) => ({ __typename: 'PullRequestReview', id: `RV${n}-${i}`, state: r.state, isMinimized: r.isMinimized, writer: r.writer, author: bot(r.who), submittedAt: T(i + 1), createdAt: T(i + 1), body: '', url: '', lastEditedAt: null, reactionGroups: [] }));
const newest = (list) => [...new Map(list.map((r) => [r.author.login, r])).values()];
// As observed on github.com: latestReviews is each reviewer's newest review of any state;
// latestOpinionatedReviews is each writer's newest verdict, less a dismissed one.
const reviewFields = (n) => ({
  latestReviews: () => conn(newest(reviewsOf(n))),
  latestOpinionatedReviews: () => conn(newest(reviewsOf(n).filter((r) => r.writer && r.state !== C)).filter((r) => r.state !== D)),
  reviews: (a) => conn(reviewsOf(n).filter((r) => !a.states || a.states.includes(r.state)).slice(-(a.last ?? 100))),
});
const jobs = {}; const jobsOf = (a) => (jobs[a] ??= [
  { id: 9001, run: 500, name: 'Typecheck', conclusion: 'SUCCESS' }, { id: 9002, run: 500, name: 'Test', conclusion: 'FAILURE', shard: 'linux' },
  { id: 9003, run: 501, name: 'Test', conclusion: 'FAILURE', shard: 'windows' }, { id: 9004, run: 502, name: 'Build', conclusion: null }, { id: 9005, run: 503, name: 'Deploy preview', conclusion: 'CANCELLED', noLog: true }]);
const logOf = (j) => (j.run2 ? 'SECOND RUN\n' : 'FIRST RUN\n') + Array.from({ length: 1200 }, (_, i) => `2026-12-01T00:00:00Z \u001b[32m\u2713\u001b[0m ${j.shard ?? j.name} case ${i + 1}`).join('\n') + (j.run2 ? '\nSECOND RUN' : '\nFIRST RUN') + `\n\u001b[2J\u001b[H\u001b[31m\u001b[1mFAIL\u001b[0m src/sync/replay.test.ts > replays missed events on ${j.shard ?? j.name}\n\u001b[31mAssertionError: expected 3 events, got 2\u001b[0m\n    at src/sync/replay.test.ts:42:18\n\u001b[33mTests  1 failed | 1199 passed (1200)\u001b[0m\n##[error]Process completed with exit code 1.\n`;
function pr(acct, owner, name, number) {
  const s = of(acct); const runs = jobsOf(acct).map((j) => j.status ? { __typename: 'StatusContext', id: 'SC1', context: j.name, state: 'FAILURE', description: 'Reported without a link', targetUrl: null, avatarUrl: null, creator: actor, createdAt: iso, isRequired: false, conclusion: 'FAILURE' } : ({ __typename: 'CheckRun', id: 'CR' + j.id, databaseId: j.id, pendingDeploymentRequest: null, name: j.name, status: j.conclusion ? 'COMPLETED' : 'IN_PROGRESS', conclusion: j.conclusion, startedAt: iso, completedAt: j.conclusion ? iso : null, detailsUrl: `https://github.com/acme/widgets/actions/runs/${j.run}/job/${j.id}`, checkSuite: { id: 'CS' + j.run, workflowRun: { id: 'WR' + j.run, databaseId: j.run, runNumber: 1, runAttempt: 1, event: 'pull_request', createdAt: iso, url: `https://github.com/acme/widgets/actions/runs/${j.run}`, workflow: { id: 'W' + j.run, databaseId: j.run, name: 'CI ' + j.run } } }, isRequired: false }));
  const running = runs.filter((r) => !r.conclusion).length, failed = runs.some((r) => ['FAILURE', 'CANCELLED'].includes(r.conclusion));
  const only = runs.filter((r) => r.__typename === 'CheckRun'); const counts = [...new Set(only.map((r) => r.conclusion ?? 'IN_PROGRESS'))].map((state) => ({ state, count: only.filter((r) => (r.conclusion ?? 'IN_PROGRESS') === state).length }));
  const rollup = { state: failed ? 'FAILURE' : running ? 'PENDING' : 'SUCCESS', contexts: { ...conn(runs), checkRunCountsByState: counts.filter((c) => c.count), statusContextCountsByState: jobsOf(acct).some((j) => j.status) ? [{ state: 'FAILURE', count: 1 }] : [] } };
  return { __typename: 'PullRequest', isMergeQueueEnabled: false, potentialMergeCommit: null, repository: { id: 'REPO', name, nameWithOwner: `${owner}/${name}` }, id: `PR${number}`, number, title: CASES[number]?.[0] ?? `Change ${number}`, url: `https://github.com/${owner}/${name}/pull/${number}`, body: '', state: 'OPEN', isDraft: false, mergeable: 'MERGEABLE', mergeStateStatus: 'CLEAN', reviewDecision: null, additions: 60, deletions: 12, changedFiles: 2, createdAt: iso, updatedAt: iso, mergedAt: null, mergeCommit: null, mergedBy: null, closedAt: null, headRefName: 'feat/x', baseRefName: 'main', headRefOid: HEAD, isCrossRepository: false, maintainerCanModify: true, headRepositoryOwner: { __typename: 'User', login: owner }, headRepository: { name, nameWithOwner: `${owner}/${name}`, viewerPermission: of(acct).perm ?? 'WRITE' }, headRef: { id: 'R1' }, author: actor, autoMergeRequest: null, viewerCanUpdate: !of(acct).perm, viewerDidAuthor: !of(acct).perm, viewerCanUpdateBranch: false, isInMergeQueue: false, mergeQueueEntry: null, reviewRequests: conn(), labels: conn(), comments: conn(), ...reviewFields(number), statusCheckRollup: rollup, reviewThreads: () => conn(THREADS), timelineItems: conn(), commits: conn([{ id: 'CM1', commit: { checkSuites: conn(), oid: HEAD, id: 'CO1', messageHeadline: 'Replay missed events', committedDate: iso, additions: 60, deletions: 12, url: '', parents: conn(), authors: conn([{ name: 'Demo', avatarUrl: actor.avatarUrl, user: actor }]), statusCheckRollup: rollup } }]), reactionGroups: [], files: conn(['src/sync/queue.ts', 'src/sync/replay.ts'].map((path) => ({ path, additions: 30, deletions: 6, changeType: 'MODIFIED', viewerViewedState: 'UNVIEWED' }))), stack: null, stackEntry: null, baseRef: { compare: { behindBy: 0 }, rules: conn(), refUpdateRule: null, target: { oid: 'b'.repeat(40) } } };
}
// Just enough GraphQL: aliases, arguments, fragments, @include/@skip.
function parse(src) {
  const T = src.match(/"(?:[^"\\]|\\.)*"|\.\.\.|[A-Za-z_]\w*|\$\w+|-?\d+|[{}()\[\]:!=@|]/g); let i = 0; const peek = () => T[i]; const next = () => T[i++];
  const value = () => { const t = next(); if (t === '[') { const a = []; while (peek() !== ']') a.push(value()); next(); return a; } if (t === '{') { const o = {}; while (peek() !== '}') { const k = next(); next(); o[k] = value(); } next(); return o; } if (t[0] === '$') return { $: t.slice(1) }; if (t[0] === '"') return JSON.parse(t); if (/^-?\d/.test(t)) return +t; if (t === 'true') return true; if (t === 'false') return false; if (t === 'null') return null; return t; };
  const args = () => { const o = {}; if (peek() === '(') { next(); while (peek() !== ')') { const k = next(); next(); o[k] = value(); } next(); } return o; };
  const dirs = () => { const d = []; while (peek() === '@') { next(); const n = next(); d.push([n, args()]); } return d; };
  const set = () => { next(); const out = []; while (peek() !== '}') { if (peek() === '...') { next(); if (peek() === 'on') { next(); const on = next(); const d = dirs(); out.push({ on, d, s: set() }); } else if (peek() === '@' || peek() === '{') { const d = dirs(); out.push({ d, s: set() }); } else { const f = next(); out.push({ f, d: dirs() }); } } else { let n = next(), a = n; if (peek() === ':') { next(); n = next(); } const g = args(); const d = dirs(); out.push({ n, a, g, d, s: peek() === '{' ? set() : null }); } } next(); return out; };
  const doc = { frags: {} };
  while (i < T.length) { const k = next(); if (k === 'fragment') { const n = next(); next(); const on = next(); doc.frags[n] = { on, s: set() }; } else if (k === '{') { i--; doc.op = set(); } else { doc.kind = k; if (/^\w/.test(peek()) ) doc.name = next(); while (peek() !== '{') next(); doc.op = set(); } }
  return doc;
}
const missing = new Set();
function run(doc, vars, root) {
  const val = (v) => v && typeof v === 'object' && '$' in v ? vars[v.$] : v;
  const go = (sel, obj, out) => { for (const x of sel) { if ((x.d ?? []).some(([n, a]) => (n === 'include') !== Boolean(val(a.if)))) continue;
    if (x.f || !x.n) { const fr = x.f ? doc.frags[x.f] : x; if (fr.on && obj.__typename && ['User', 'Bot', 'Team', 'CheckRun', 'StatusContext', 'Mannequin', 'Organization'].includes(fr.on) && fr.on !== obj.__typename) continue; go(fr.s, obj, out); continue; }
    let v = obj[x.n]; if (typeof v === 'function') v = v(Object.fromEntries(Object.entries(x.g).map(([k, a]) => [k, val(a)])));
    if (v === undefined && x.n === '__typename') v = 'Object';
    if (v === undefined) { missing.add(x.n); v = null; }
    const one = (y) => y && x.s ? go(x.s, y, {}) : y; const r = Array.isArray(v) ? v.map(one) : one(v);
    out[x.a] = r && out[x.a] && !Array.isArray(r) && typeof r === 'object' ? { ...out[x.a], ...r } : Array.isArray(r) && Array.isArray(out[x.a]) ? r.map((e, j) => e && typeof e === 'object' ? { ...out[x.a][j], ...e } : e) : r; } return out; };
  return go(doc.op, root, {});
}
const tls = { key: fs.readFileSync(DIR + '/srv.key'), cert: fs.readFileSync(DIR + '/srv.crt') };
https.createServer(tls, async (req, res) => {
  if (req.url.startsWith('/acme/widgets.git')) {
    const u = new URL(req.url, 'https://x'); log({ k: 'git', op: req.method + ' ' + u.pathname });
    const p = spawn('git', ['http-backend'], { env: { ...process.env, GIT_PROJECT_ROOT: DIR + '/srv', GIT_HTTP_EXPORT_ALL: '1', PATH_INFO: u.pathname, QUERY_STRING: u.search.slice(1), REQUEST_METHOD: req.method, CONTENT_TYPE: req.headers['content-type'] ?? '', HTTP_CONTENT_ENCODING: req.headers['content-encoding'] ?? '', GIT_PROTOCOL: req.headers['git-protocol'] ?? '' } });
    req.pipe(p.stdin); const out = []; p.stdout.on('data', (c) => out.push(c));
    p.on('close', () => { const b = Buffer.concat(out); const i = b.indexOf('\r\n\r\n'); const h = Object.fromEntries(b.subarray(0, i).toString().split('\r\n').map((l) => l.split(/: (.*)/).slice(0, 2))); const st = parseInt(h.Status ?? '200'); delete h.Status; res.writeHead(st, h); res.end(b.subarray(i + 4)); });
    return;
  }
  let raw = ''; for await (const c of req) raw += c;
  const token = (req.headers.authorization ?? '').replace(/^(bearer|token) /i, ''); const acct = token.replace(/^gh[ou]_/, '') || 'anon';
  const head = { 'content-type': 'application/json', 'x-ratelimit-limit': '5000', 'x-ratelimit-remaining': '4900', 'x-ratelimit-used': '100', 'x-ratelimit-reset': String(Math.floor(Date.now() / 1000) + 3600), 'x-ratelimit-resource': req.url === '/graphql' ? 'graphql' : 'core' };
  const send = (c, o) => { res.writeHead(c, head); res.end(o === undefined ? '' : JSON.stringify(o)); };
  if (req.url === '/graphql') {
    const b = JSON.parse(raw); let doc; try { doc = parse(b.query); } catch (e) { log({ acct, k: 'parse-error', e: String(e) }); return send(500, {}); }
    const before = missing.size;
    const data = run(doc, b.variables ?? {}, { rateLimit: { cost: 1 }, viewer: { ...actor, databaseId: 1 }, nodes: () => [], repository: (a) => ({ id: 'REPO', name: a.name, nameWithOwner: `${a.owner}/${a.name}`, url: `https://github.com/${a.owner}/${a.name}`, isPrivate: false, viewerPermission: of(acct).perm ?? 'WRITE', mergeCommitAllowed: true, squashMergeAllowed: true, rebaseMergeAllowed: true, autoMergeAllowed: false, defaultBranchRef: { id: 'RD', name: 'main', rules: conn(), refUpdateRule: null, target: { oid: 'b'.repeat(40) } }, ref: null, pullRequest: (p) => pr(acct, a.owner, a.name, p.number), pullRequests: () => conn(Object.keys(CASES).map((n) => pr(acct, 'acme', 'widgets', +n))) }), search: () => ({ ...conn(Object.keys(CASES).map((n) => pr(acct, 'acme', 'widgets', +n))), issueCount: 1 }) });
    log({ acct, k: 'graphql', reads: ['latestReviews','latestOpinionatedReviews','reviews('].filter((f) => b.query.includes(f)), op: b.operationName ?? doc.name, prs: Object.keys(data).filter((k) => /repository$/.test(k)).length, ...(missing.size > before && { missing: [...missing] }) });
    return send(200, { data });
  }
  const path = req.url.split('?')[0]; log({ acct, k: 'rest', op: `${req.method} ${path.replace(/\d+/g, 'N')}` });
  if (path === '/event-subscriptions' && req.method === 'POST') return of(acct).refuse ? send(403, { message: 'Forbidden' }) : send(201, { id: 1, events_url: 'https://api.github.com/events/' + acct });
  if (path.startsWith('/event-subscriptions/')) return send(204);
  if (path.startsWith('/events/')) { res.writeHead(200, { 'content-type': 'text/event-stream' }); res.write(': hi\n\n'); (streams[acct] ??= new Set()).add(res); const t = setInterval(() => res.write(': ka\n\n'), 10000); res.on('close', () => { clearInterval(t); streams[acct].delete(res); log({ acct, k: 'sse-close' }); }); return; }
  if (/\/pulls\/78$/.test(path) && /diff/.test(req.headers.accept ?? '')) { res.writeHead(200, { ...head, 'content-type': 'text/plain' }); return res.end(DIFF()); }
  const ct = path.match(/\/contents\/(.+)$/); if (ct) { const ref = new URL(req.url, 'http://x').searchParams.get('ref') ?? 'main'; const p = spawn('git', ['-C', DIR + '/srv/acme/widgets.git', 'show', `${ref}:${decodeURIComponent(ct[1])}`]); const o = []; p.stdout.on('data', (c) => o.push(c)); return p.on('close', () => { res.writeHead(200, { ...head, 'content-type': 'text/plain' }); res.end(Buffer.concat(o)); }); }
  { let m; const js = jobsOf(acct), text = (c, x) => { res.writeHead(c, { ...head, 'content-type': 'text/plain' }); res.end(x); };
    const again = (j) => { if (!of(acct).sameUrl) j.id += 100; j.conclusion = null; j.run2 = true; };
    if ((m = /\/actions\/jobs\/(\d+)\/logs$/.exec(path))) { const j = js.find((x) => x.id === +m[1]); return j && !j.noLog && j.conclusion ? text(200, logOf(j)) : send(404, { message: 'Not Found' }); }
    if ((m = /\/actions\/jobs\/(\d+)\/rerun$/.exec(path))) { const j = js.find((x) => x.id === +m[1]); log({ acct, k: 'RERUN', job: m[1] }); await new Promise((d) => setTimeout(d, of(acct).delay ?? 700)); if (!j?.conclusion) return send(403, { message: 'This job is already running' }); again(j); return send(201, {}); }
    if ((m = /\/actions\/runs\/(\d+)\/rerun-failed-jobs$/.exec(path))) { log({ acct, k: 'RERUN', run: m[1] }); js.filter((x) => x.run === +m[1] && x.conclusion && x.conclusion !== 'SUCCESS').forEach(again); return send(201, {}); }
    if ((m = /\/actions\/runs\/(\d+)\/jobs$/.exec(path))) { const r = js.filter((x) => x.run === +m[1]); return send(200, { total_count: r.length, jobs: r.map((x) => ({ id: x.id, conclusion: x.conclusion?.toLowerCase() ?? null })) }); }
    if ((m = /\/actions\/jobs\/(\d+)$/.exec(path))) { const j = js.find((x) => x.id === +m[1]); return j ? send(200, { id: j.id, run_id: j.run }) : send(404, { message: 'Not Found' }); }
    if ((m = /\/check-runs\/(\d+)\/annotations$/.exec(path))) return send(200, !js.find((x) => x.id === +m[1])?.noLog ? [] : [{ annotation_level: 'failure', message: 'The deployment was cancelled by a newer push.' }]);
    if ((m = /\/check-runs\/(\d+)$/.exec(path))) { const j = js.find((x) => x.id === +m[1]); return send(200, { conclusion: j?.conclusion?.toLowerCase() ?? null, output: { title: j?.name, summary: null } }); } }
  if (path.endsWith('/actions/runs')) return send(200, { total_count: 0, workflow_runs: [] });
  if (path === '/user') return send(200, { id: 1, login: 'demo', name: 'Demo' });
  if (path === '/rate_limit') return send(200, { resources: { core: { limit: 5000, remaining: 4900, used: 100, reset: 2e9 }, graphql: { limit: 5000, remaining: 4900, used: 100, reset: 2e9 } } });
  send(404, { message: 'Not Found' });
}).listen(8443, '127.0.0.1');
http.createServer((req, res) => { const u = new URL(req.url, 'http://x'); const a = u.searchParams.get('acct');
  if (u.pathname === '/set') { Object.assign(of(a), JSON.parse(u.searchParams.get('v'))); log({ acct: a, k: 'set', ...of(a) }); }
  if (u.pathname === '/finish') for (const j of jobsOf(a)) j.conclusion ??= u.searchParams.get('c') ?? 'SUCCESS';
  if (u.pathname === '/resetjobs') delete jobs[a];
  if (u.pathname === '/nolink') jobs[a] = [{ id: 1, status: true, name: 'Test', conclusion: 'FAILURE' }, { id: 9001, run: 500, name: 'Test', conclusion: 'SUCCESS' }, { id: 9002, run: 501, name: 'Lint', conclusion: 'FAILURE' }];
  if (u.pathname === '/dropstatus') jobs[a] = jobsOf(a).filter((j) => !j.status);
  if (u.pathname === '/twin') { delete jobs[a]; jobsOf(a)[2].run = 500; }
  if (u.pathname === '/drop') { for (const s of streams[a] ?? []) { s.write('event: github.stream.end\ndata: {"outcome":"subscription_ended"}\n\n'); s.end(); } }
  res.end(JSON.stringify({ state, streams: Object.fromEntries(Object.entries(streams).map(([k, v]) => [k, v.size])) })); }).listen(8099, '127.0.0.1');
