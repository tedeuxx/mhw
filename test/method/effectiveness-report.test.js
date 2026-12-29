// The effectiveness report (#552, slice (a) of #531): method/scripts/effectiveness-report.js. Every gh answer
// is synthetic (a function, or a stub gh on PATH in a throwaway directory); git runs on a throwaway repository.
// Nothing reads the real tracker. The parity arm runs the sprint-retrospective skill's own jq, read out of
// its SKILL.md, on the same fixture the JS port reads.
//
// Mutation calibration (#552, one time: each mutation applied to the SOURCE, the suite run red, the source
// restored, the suite run green again; nothing re-runs them). They are listed in the PR body with their counts.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { throwawayHome, which } from '../helpers/home.js';
import {
  main, report, reviewFigures, referencedIssues, usageRecords, usageSum, revertMap, parseArgs, authorizations,
  envelopeLine, METRICS, NOT_COUNTED, UsageError,
} from '../../method/scripts/effectiveness-report.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SCRIPT = path.join(ROOT, 'method', 'scripts', 'effectiveness-report.js');
const RETRO = fs.readFileSync(path.join(ROOT, 'method', 'skills', 'sprint-retrospective', 'SKILL.md'), 'utf8').replace(/\r\n/g, '\n');
const JQ = which('jq');
const GIT = which('git');
const REPO = 'acme/widgets';
const SHA = 'a'.repeat(40);
const cleanups = /** @type {Array<() => void>} */ ([]);
after(() => cleanups.forEach((c) => c()));

/** @param {string} body @param {string} at @param {string} [who] */
const comment = (body, at, who = 'OWNER') => ({ body, createdAt: at, authorAssociation: who });
const gate = (literal = 'APPROVE-AND-MERGE', rest = '') =>
  '<!-- gatekeeper-verdict: quality-assurance -->\n' + literal + '\nhead: ' + SHA + '\nowner-check: none\n' + rest;
const lens = (state = 'the lens is CLOSED') => '<!-- harness-lead-verdict: summary -->\ncommit: ' + SHA + '\n' + state + '\n';

// The PR #518 shape (#531, scenario 4): REQUEST-CHANGES in prose, and even at a line start, under the
// APPROVE-AND-MERGE literal.
const PROSE_GATE = gate('APPROVE-AND-MERGE',
  '\nThe previous round was REQUEST-CHANGES; this one clears it.\nREQUEST-CHANGES is not the literal here.\n');

// A fixture built from the calibration the skill describes in prose (it committed none): one real gate, one
// real lens, both envelopes quoted in a backtick fence, indented, blockquoted, mid-line and posted by an
// account with association NONE; plus a gate quoting a lens line, a gate posted by a CONTRIBUTOR, and a gate
// quoted at column 0 inside a ~~~ fence and inside a fence indented by two spaces. Each of those is a case
// where a widened trusted set or a narrowed fence pattern, in the skill's jq or in the port, adds a round.
const PARITY_PR = {
  createdAt: '2026-11-01T10:00:00Z',
  comments: [
    comment(lens(), '2026-11-01T11:12:30Z'),
    comment('```\n' + gate() + '```\n```\n' + lens() + '```\n', '2026-11-01T11:30:00Z'),
    comment('    ' + gate(), '2026-11-01T11:40:00Z'),
    comment('> ' + gate(), '2026-11-01T11:41:00Z'),
    comment('see ' + gate(), '2026-11-01T11:42:00Z'),
    comment(gate(), '2026-11-01T11:43:00Z', 'NONE'),
    comment(gate(), '2026-11-01T11:44:00Z', 'CONTRIBUTOR'),
    comment('~~~\n' + gate() + '~~~\n', '2026-11-01T11:45:00Z'),
    comment('  ```\n' + gate() + '  ```\n', '2026-11-01T11:46:00Z'),
    comment(PROSE_GATE + '\n' + lens(), '2026-11-01T12:33:00Z'),
  ],
};

/** The skill's jq program, read out of its Review cost per PR command. */
function skillJq() {
  const start = RETRO.indexOf('\n# review-cost: read\n');
  assert.ok(start > 0, 'the sprint-retrospective skill has no Review cost per PR command');
  const from = RETRO.indexOf("jq -s '", start) + "jq -s '".length;
  const end = RETRO.indexOf("'\n```", from);
  return RETRO.slice(from, end);
}

test('parity: the port\'s figures equal the skill jq\'s on a fixture built from its calibration', { skip: !JQ && !process.env.CI && 'needs jq on PATH (in CI a missing jq fails instead)' }, () => {
  assert.ok(JQ, 'jq is not on PATH: the parity arm cannot run, and in CI that is a failure, not a skip');
  // What the skill's three commands print, one JSON value a line, in the REST field names.
  const lines = [{ created_at: PARITY_PR.createdAt },
    ...PARITY_PR.comments.map((c) => ({ body: c.body, created_at: c.createdAt, author_association: c.authorAssociation })), { read: 'complete' }];
  const feed = (/** @type {unknown[]} */ ls) => spawnSync(/** @type {string} */ (JQ), ['-s', skillJq()], { input: ls.map((l) => JSON.stringify(l)).join('\n'), encoding: 'utf8' });
  const r = feed(lines);
  assert.equal(r.status, 0, r.stderr);
  // A read that stopped before its last line is a failure, never a lower count.
  const cut = feed(lines.slice(0, -1));
  assert.notEqual(cut.status, 0);
  assert.equal(cut.stdout, '');
  const jq = JSON.parse(r.stdout);
  const js = reviewFigures(PARITY_PR, REPO);
  assert.deepEqual({ gate_rounds: js.gate_rounds, lens_rounds: js.lens_rounds, ceiling_h: js.ceiling_h, gaps_h: js.gaps_h },
    { gate_rounds: jq.gate_rounds, lens_rounds: jq.lens_rounds, ceiling_h: jq.ceiling_h, gaps_h: jq.gaps_h });
  // One round of each, and the numbers themselves: a parity that agreed on zero would prove nothing.
  assert.deepEqual([js.gate_rounds, js.lens_rounds, js.ceiling_h, js.gaps_h], [1, 1, 2.55, [1.21, 1.34]]);
});

test('a REQUEST-CHANGES in prose under an APPROVE-AND-MERGE literal is zero reversals', () => {
  const f = reviewFigures({ createdAt: '2026-11-01T10:00:00Z', comments: [comment(PROSE_GATE, '2026-11-01T11:00:00Z')] }, REPO);
  assert.equal(f.gate_rounds, 1);
  assert.deepEqual(f.gate_literals, ['APPROVE-AND-MERGE']);
  assert.equal(f.reversals, 0);
});

test('control: a REQUEST-CHANGES literal on the envelope second line is one reversal', () => {
  const f = reviewFigures({ createdAt: '2026-11-01T10:00:00Z', comments: [
    comment(gate('REQUEST-CHANGES'), '2026-11-01T11:00:00Z'),
    comment(gate(), '2026-11-01T12:00:00Z'),
  ] }, REPO);
  assert.deepEqual(f.gate_literals, ['REQUEST-CHANGES', 'APPROVE-AND-MERGE']);
  assert.equal(f.reversals, 1);
});

test('a gate round without the strict header is MALFORMED, and never a reversal', () => {
  const f = reviewFigures({ createdAt: '2026-11-01T10:00:00Z', comments: [
    comment('A preamble line.\n' + gate('REQUEST-CHANGES'), '2026-11-01T11:00:00Z'),
    comment('<!-- gatekeeper-verdict: security -->\nREQUEST-CHANGES\nhead: ' + SHA + '\n', '2026-11-01T11:10:00Z'),
    comment('<!-- gatekeeper-verdict: quality-assurance -->\nREQUEST-CHANGES\nhead: abc\n', '2026-11-01T11:20:00Z'),
  ] }, REPO);
  assert.equal(f.gate_rounds, 3);
  assert.deepEqual(f.gate_literals, ['MALFORMED', 'MALFORMED', 'MALFORMED']);
  assert.equal(f.reversals, 0);
});

test('a literal outside the closed set is OTHER, never the text', () => {
  const f = reviewFigures({ createdAt: '2026-11-01T10:00:00Z', comments: [comment(gate('Looks fine to me'), '2026-11-01T11:00:00Z')] }, REPO);
  assert.deepEqual(f.gate_literals, ['OTHER']);
});

test('lens states read the strict lens header: CLOSED exactly, OPEN otherwise, MALFORMED without it', () => {
  const f = reviewFigures({ createdAt: '2026-11-01T10:00:00Z', comments: [
    comment(lens('the lens is OPEN'), '2026-11-01T11:00:00Z'), comment(lens(), '2026-11-01T12:00:00Z'),
    comment(lens('the lens is CLOSED, mostly'), '2026-11-01T12:10:00Z'),
    comment('<!-- harness-lead-verdict: plugin shape -->\nCLOSED\n', '2026-11-01T12:20:00Z'),
    comment('Preamble.\n' + lens(), '2026-11-01T12:30:00Z'),
  ] }, REPO);
  assert.deepEqual(f.lens_states, ['OPEN', 'CLOSED', 'OPEN', 'MALFORMED', 'MALFORMED']);
});

test('the envelope must be at column 0 outside a fence', () => {
  assert.equal(envelopeLine('x\n' + gate(), '<!-- gatekeeper-verdict'), 1);
  assert.equal(envelopeLine('```\n' + gate() + '```', '<!-- gatekeeper-verdict'), -1);
  assert.equal(envelopeLine(' ' + gate(), '<!-- gatekeeper-verdict'), -1);
});

test('owner authorizations: own-repository comment URLs kept, others counted, fenced ones ignored', () => {
  const own = 'https://github.com/acme/widgets/issues/7#issuecomment-123';
  const body = gate('APPROVE-AND-MERGE', 'authorization: ' + own + ' — hold 3 at this head\n'
    + 'authorization: https://github.com/other/repo/issues/7#issuecomment-1 — x\n'
    + 'authorization: https://github.com/acmeXwidgets/issues/7#issuecomment-1\n'
    + '```\nauthorization: https://github.com/acme/widgets/pull/9#issuecomment-9\n```\n'
    + ' authorization: https://github.com/acme/widgets/pull/9#issuecomment-8\n');
  assert.deepEqual(authorizations(body, REPO), { urls: [own], unrecognised: 2 });
  const f = reviewFigures({ createdAt: '2026-11-01T10:00:00Z', comments: [comment(body, '2026-11-01T11:00:00Z')] }, REPO);
  assert.deepEqual(f.owner_authorization_urls, [own]);
  assert.equal(f.owner_authorization_unrecognised, 2);
  // A dot in the repository name is literal: wid.gets does not admit widXgets.
  const dotted = 'https://github.com/acme/wid.gets/issues/1#issuecomment-1';
  assert.deepEqual(authorizations('authorization: ' + dotted + '\nauthorization: https://github.com/acme/widXgets/issues/1#issuecomment-2\n',
    'acme/wid.gets'), { urls: [dotted], unrecognised: 1 });
});

test('referenced Issues: anchored Refs and closing keywords, mid-line ignored', () => {
  const body = 'Refs #12\n`Refs #13`\n**Closes #14**\nSee also Refs #99 in passing.\nfixes #15\n';
  assert.deepEqual(referencedIssues(body, 40), [12, 13, 14, 15]);
  assert.deepEqual(referencedIssues('Refs #40\n', 40), []);
  assert.deepEqual(referencedIssues('', 40), []);
});

/** @param {Record<string, any>} usage @param {string} [who] */
const worklog = (usage, who = 'OWNER') => comment('<!-- worklog-event:v1 -->\n```json\n'
  + JSON.stringify({ schema_version: 1, attribution: { plugin: { version: '1' } }, usage }, null, 2) + '\n```\n', '2026-11-02T00:00:00Z', who);
const NATIVE = { usage_provenance: 'native', model: 'm', effort: null, tokens_input: 100, tokens_output: 10, credits: null };
const NO_USD = { list_price_usd_estimate: null, estimate_records: 0 };
const UNAVAILABLE = { usage_provenance: 'unavailable', model: null, effort: null, tokens_input: null, tokens_output: null, credits: null };

test('usage: the estimate is summed without a binary tail, and the records that carry it are counted', () => {
  const usd = (/** @type {number | null} */ v) => usageRecords([worklog({ ...NATIVE, list_price_usd_estimate: v })]);
  const sum = usageSum([usd(0.1), usd(0.2), usd(null), usageRecords([worklog(NATIVE)])]);
  assert.equal(sum.records, 4);
  assert.equal(sum.list_price_usd_estimate, 0.3);
  assert.equal(sum.estimate_records, 2);
});

test('usage: summed, untrusted records ignored, coverage complete, partial or none', () => {
  const a = usageRecords([worklog(NATIVE), worklog(NATIVE, 'NONE'), comment('no event', '2026-11-02T00:00:00Z')]);
  assert.equal(a.length, 1);
  assert.deepEqual(usageSum([a, a]), { records: 2, native: 2, tokens_input: 200, tokens_output: 20, credits: null, ...NO_USD, coverage: 'complete' });
  assert.equal(usageSum([a, []]).coverage, 'partial');
  assert.equal(usageSum([a, null]).coverage, 'partial');
  assert.equal(usageSum([usageRecords([worklog(UNAVAILABLE)])]).coverage, 'partial');
  assert.deepEqual(usageSum([[], null]), { records: 0, native: 0, tokens_input: null, tokens_output: null, credits: null, ...NO_USD, coverage: 'none' });
  assert.equal(usageSum([]).coverage, 'none');
});

test('usage records leave out an event that carries no usage', () => {
  const bare = comment('<!-- worklog-event:v1 -->\n```json\n{"stage":"build"}\n```', '2026-11-02T00:00:00Z');
  assert.deepEqual(usageRecords([bare, worklog(NATIVE)]), [NATIVE]);
});

test('revertMap counts the reverters of a commit from git log output', () => {
  const b = 'b'.repeat(40);
  const log = SHA + '\x00Revert "x"\n\nThis reverts commit ' + b + ', reversing\nchanges.\n\x1e\n' + b + '\x00Merge\n\x1e\n';
  const m = revertMap(log);
  assert.equal(m.reverted.get(b), 1);
  assert.equal(m.commits.has(b), true);
  assert.equal(m.reverted.get(SHA), undefined);
});

test('parseArgs: both spellings, and every required argument refused when absent', () => {
  const o = parseArgs(['--repo', REPO, '--since=2026-11-01', '--until', '2026-11-30', '--ref=main'], '/w');
  assert.deepEqual(o, { repo: REPO, since: '2026-11-01', until: '2026-11-30', git: path.resolve('/w'), ref: 'main' });
  for (const bad of [[], ['--since=2026-11-01', '--until=2026-11-30'], ['--repo=' + REPO, '--since=2026-11', '--until=2026-11-30'],
    ['--repo=' + REPO, '--since=2026-12-01', '--until=2026-11-30'], ['--repo=' + REPO, '--since=2026-11-01', '--until=2026-11-30', '--write'],
    ['--repo=' + REPO, '--since=2026-11-01', '--until=2026-11-30', '--ref=-x']]) {
    assert.throws(() => parseArgs(bad, '/w'), UsageError, JSON.stringify(bad));
  }
});

// ---- the whole report, on a throwaway git repository and a synthetic tracker ----

/** @param {string[]} args @param {string} cwd */
function git(args, cwd) {
  const r = spawnSync(/** @type {string} */ (GIT), args, { cwd, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.invalid',
    GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.invalid', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' } });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
}

/** A repository with two merged slices, the first reverted. Returns its dir and the two merge commits. */
function repository() {
  const h = throwawayHome('effectiveness');
  cleanups.push(h.cleanup);
  const dir = path.join(h.dir, 'repo');
  fs.mkdirSync(dir);
  git(['init', '-q', '-b', 'main'], dir);
  fs.writeFileSync(path.join(dir, 'a'), '1\n');
  git(['add', 'a'], dir);
  git(['commit', '-q', '-m', 'init'], dir);
  /** @type {string[]} */
  const merges = [];
  for (const name of ['one', 'two']) {
    git(['switch', '-q', '-c', name], dir);
    fs.writeFileSync(path.join(dir, name), name + '\n');
    git(['add', name], dir);
    git(['commit', '-q', '-m', name], dir);
    git(['switch', '-q', 'main'], dir);
    git(['merge', '-q', '--no-ff', '-m', 'Merge ' + name, name], dir);
    merges.push(git(['rev-parse', 'HEAD'], dir));
  }
  git(['revert', '--no-edit', '-m', '1', merges[0]], dir);
  return { dir, merges };
}

/**
 * A synthetic tracker: PR 10 (reverted, two rounds, one prose gate), PR 11 (not in the clone's history), the
 * closed Issues 20 and 21, and PR 10's reference to the open Issue 22 and to 99, which is not an Issue.
 * @param {string[]} merges @param {Array<string[]>} calls @param {{ full?: boolean }} [opts]
 */
function tracker(merges, calls, opts = {}) {
  const pr = (/** @type {number} */ n, /** @type {string} */ day, /** @type {string} */ to, /** @type {string} */ sha, /** @type {string} */ body) => ({
    number: n, state: 'closed', created_at: day + 'T10:00:00Z', closed_at: day + to, merged_at: day + to, merge_commit_sha: sha, body, pull_request: { merged_at: day + to } });
  /** @type {Record<string, any>} */
  const pulls = {
    10: pr(10, '2026-11-03', 'T13:00:00Z', merges[0], 'Body text that must never be copied.\nRefs #20\nRefs #22\nRefs #99\nRefs #11\n'),
    11: pr(11, '2026-11-04', 'T11:00:00Z', 'c'.repeat(40), 'Refs #21\n'),
    // Updated in the window, and merged after it or never.
    12: pr(12, '2026-12-01', 'T11:00:00Z', 'd'.repeat(40), ''),
    13: { ...pr(13, '2026-11-05', 'T11:00:00Z', 'e'.repeat(40), ''), merged_at: null, pull_request: { merged_at: null } },
  };
  /** @type {Record<string, any>} */
  const issues = {
    20: { number: 20, state: 'closed', state_reason: 'completed', closed_at: '2026-11-05T00:00:00Z' },
    21: { number: 21, state: 'closed', state_reason: 'completed', closed_at: '2026-11-06T00:00:00Z' },
    22: { number: 22, state: 'open', state_reason: null, closed_at: null },
    23: { number: 23, state: 'closed', state_reason: 'completed', closed_at: '2026-12-01T00:00:00Z' },
  };
  /** @type {Record<string, any[]>} */
  const said = {
    10: [comment(gate('REQUEST-CHANGES'), '2026-11-03T11:00:00Z'), comment(PROSE_GATE
      + 'authorization: https://github.com/acme/widgets/issues/20#issuecomment-5 — hold 3\n', '2026-11-03T12:00:00Z'),
    // Enough talk that the last ones stand on a second page.
    ...Array.from({ length: 98 }, () => comment('A plain comment with free text.', '2026-11-03T12:10:00Z')),
    comment(lens(), '2026-11-03T12:30:00Z')],
    20: [worklog(NATIVE), comment('prose', '2026-11-05T00:00:00Z')],
    22: [worklog(UNAVAILABLE)],
  };
  /** @type {import('../../method/scripts/effectiveness-report.js').Runner} */
  return (tool, args) => {
    calls.push([tool, ...args]);
    const ok = (/** @type {unknown} */ v) => ({ code: 0, stdout: typeof v === 'string' ? v : JSON.stringify(v), stderr: '' });
    if (tool === 'git') {
      const g = spawnSync(/** @type {string} */ (GIT), args, { encoding: 'utf8' });
      return { code: g.status ?? 128, stdout: g.stdout, stderr: g.stderr };
    }
    const [api, endpoint, x, get, ...fields] = args;
    if (api !== 'api' || x !== '-X' || get !== 'GET' || !endpoint.startsWith('repos/' + REPO + '/')) return { code: 9, stdout: '', stderr: 'unexpected' };
    const page = Number(/^page=(\d+)$/.exec(fields.at(-1) || '')?.[1]);
    const part = (/** @type {any[]} */ list) => ok(list.slice((page - 1) * 100, page * 100));
    const [, kind, n, sub] = /^\/(issues|pulls)(?:\/(\d+)(\/comments)?)?$/.exec(endpoint.slice(('repos/' + REPO).length)) || [];
    if (kind === 'issues' && !n) {
      return opts.full ? ok(Array.from({ length: 100 }, (_, i) => ({ number: page * 100 + i }))) : part([...Object.values(pulls), ...Object.values(issues)].filter((i) => i.state === 'closed'));
    }
    if (sub) return part((said[n] || []).map((c) => ({ body: c.body, created_at: c.createdAt, author_association: c.authorAssociation })));
    const one = kind === 'pulls' ? pulls[n] : issues[n] || pulls[n];
    return one ? ok(one) : { code: 1, stdout: '', stderr: 'not found' };
  };
}

const NEED_GIT = !GIT && 'needs git on PATH';

test('the report: per-PR figures, provenance named, reverts from git, reopens unknown, usage coverage', { skip: NEED_GIT }, () => {
  const { dir, merges } = repository();
  /** @type {Array<string[]>} */
  const calls = [];
  const r = /** @type {any} */ (report({ repo: REPO, since: '2026-11-01', until: '2026-11-30', git: dir, ref: 'HEAD' }, tracker(merges, calls)));
  assert.equal(r.schema, 'mhw-effectiveness-report:v1');
  assert.deepEqual(r.pull_requests.map((/** @type {any} */ p) => p.number), [10, 11]);
  const [p10, p11] = r.pull_requests;
  assert.deepEqual(p10.issues, [11, 20, 22, 99]);
  assert.deepEqual(p10.metrics.gate_literals, ['REQUEST-CHANGES', 'APPROVE-AND-MERGE']);
  assert.equal(p10.metrics.reversals, 1);
  assert.equal(p10.metrics.lens_rounds, 1);
  assert.deepEqual(p10.metrics.lens_states, ['CLOSED']);
  assert.equal(p10.metrics.merge_reverts, 1);
  assert.equal(p11.metrics.merge_reverts, null, 'a merge commit outside the history is unknown, not 0');
  for (const p of r.pull_requests) assert.deepEqual([p.metrics.reopened, p.metrics.reopened_source], [null, 'unavailable']);
  assert.deepEqual(p10.metrics.owner_authorization_urls, ['https://github.com/acme/widgets/issues/20#issuecomment-5']);
  assert.deepEqual(p10.metrics.usage, { records: 2, native: 1, tokens_input: 100, tokens_output: 10, credits: null, ...NO_USD, coverage: 'partial' });
  assert.equal(p11.metrics.usage.coverage, 'none');
  const i20 = r.issues.find((/** @type {any} */ i) => i.number === 20);
  assert.deepEqual([i20.metrics.reopened, i20.metrics.reopened_source], [null, 'unavailable']);
  assert.equal(i20.closed_in_window, true);
  assert.equal(r.issues.find((/** @type {any} */ i) => i.number === 22).closed_in_window, false);
  // 99 does not exist, and 11 is a pull request: neither is an Issue that was read.
  for (const n of [99, 11]) assert.equal(r.issues.find((/** @type {any} */ i) => i.number === n).readable, false);
  assert.ok(!r.issues.some((/** @type {any} */ i) => i.number === 23), 'closed after the window');
  // Every metric names its provenance, from the four classes the Issue names.
  for (const p of r.pull_requests) for (const k of Object.keys(p.metrics)) assert.ok(METRICS[/** @type {keyof typeof METRICS} */ (k)], 'no provenance for ' + k);
  for (const i of r.issues) for (const k of Object.keys(i.metrics)) assert.ok(METRICS[/** @type {keyof typeof METRICS} */ (k)], 'no provenance for ' + k);
  assert.deepEqual([...new Set(Object.values(METRICS).map((m) => m.class))].sort(), ['human', 'model-cross-context', 'objective', 'self-reported']);
  assert.equal(METRICS.merge_reverts.source, 'git');
  assert.equal(METRICS.usage.class, 'self-reported');
  assert.equal(METRICS.owner_authorization_urls.class, 'human');
});

test('the report carries no free text and counts no firewall intervention', { skip: NEED_GIT }, () => {
  const { dir, merges } = repository();
  const r = report({ repo: REPO, since: '2026-11-01', until: '2026-11-30', git: dir, ref: 'HEAD' }, tracker(merges, []));
  const allowed = [/^https:\/\/github\.com\/acme\/widgets\/(?:issues|pull)\/\d+(?:#issuecomment-\d+)?$/, /^\d{4}-\d{2}-\d{2}(?:T[\d:.]+Z)?$/,
    /^[0-9a-f]{40}$/, /^acme\/widgets$/, /^[a-z0-9:_-]+$/, /^[A-Z][A-Z_-]*$/];
  /** @param {unknown} v @param {string} at */
  const walk = (v, at) => {
    if (typeof v === 'string') assert.ok(allowed.some((re) => re.test(v)), 'free text at ' + at + ': ' + v.slice(0, 40));
    else if (Array.isArray(v)) v.forEach((x, i) => walk(x, at + '[' + i + ']'));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, at + '.' + k);
  };
  walk(r, '$');
  const text = JSON.stringify(r);
  assert.ok(!/must never be copied|plain comment|prose/.test(text));
  assert.deepEqual(NOT_COUNTED, ['firewall_interventions']);
  assert.ok(!/intervention|detection|firewall/i.test(JSON.stringify(Object.keys(METRICS))));
});

test('the report is read-only and deterministic', { skip: NEED_GIT }, () => {
  const { dir, merges } = repository();
  /** @type {Array<string[]>} */
  const calls = [];
  const o = { repo: REPO, since: '2026-11-01', until: '2026-11-30', git: dir, ref: 'HEAD' };
  const a = JSON.stringify(report(o, tracker(merges, calls)));
  const b = JSON.stringify(report(o, tracker(merges, [])));
  assert.equal(a, b);
  for (const c of calls) {
    if (c[0] === 'git') assert.ok(['rev-parse', 'log'].includes(c[3]), c.join(' '));
    else assert.deepEqual([c[1], c[3], c[4]], ['api', '-X', 'GET'], c.join(' '));
  }
  assert.ok(calls.some((c) => c[2] === 'repos/' + REPO + '/issues' && c.includes('since=2026-11-01T00:00:00Z')));
  assert.ok(calls.some((c) => c[2].endsWith('/10/comments') && c.includes('page=2')));
});

test('a listing at its limit is refused with exit 1 and nothing printed', { skip: NEED_GIT }, () => {
  const { dir, merges } = repository();
  let out = '';
  let err = '';
  const code = main(['--repo=' + REPO, '--since=2026-11-01', '--until=2026-11-30', '--git=' + dir], {},
    { run: tracker(merges, [], { full: true }), write: (s) => { out += s; }, error: (s) => { err += s; } });
  assert.equal(code, 1);
  assert.equal(out, '');
  assert.match(err, /limit/);
});

test('usage error exits 2; a git failure exits 2 and prints nothing', () => {
  let out = '';
  assert.equal(main(['--repo=' + REPO], {}, { write: (s) => { out += s; }, error: () => {} }), 2);
  const failing = () => ({ code: 128, stdout: '', stderr: '' });
  assert.equal(main(['--repo=' + REPO, '--since=2026-11-01', '--until=2026-11-30'], {}, { run: failing, write: (s) => { out += s; }, error: () => {} }), 2);
  assert.equal(out, '');
});

test('end to end: the script as a process, with a stub gh on PATH', { skip: (process.platform === 'win32' || NEED_GIT) && 'POSIX with git' }, () => {
  const { dir, merges } = repository();
  const h = throwawayHome('effectiveness-bin');
  cleanups.push(h.cleanup);
  const bin = path.join(h.dir, 'bin');
  fs.mkdirSync(bin);
  const state = path.join(h.dir, 'state.json');
  fs.writeFileSync(state, JSON.stringify({ merge: merges[1] }));
  const stub = path.join(h.dir, 'stub-gh.mjs');
  fs.writeFileSync(stub, [
    "import fs from 'node:fs';",
    'const a = process.argv.slice(2); const s = JSON.parse(fs.readFileSync(process.env.STUB_STATE, "utf8"));',
    'fs.appendFileSync(process.env.STUB_LOG, JSON.stringify(a) + "\\n");',
    'const v = a[1].replace("repos/acme/widgets/", ""); const o = (x) => { process.stdout.write(JSON.stringify(x)); process.exit(0); };',
    'if (v === "issues") o([{ number: 5, pull_request: { merged_at: "2026-11-03T11:00:00Z" } }]);',
    'if (v === "issues/5/comments") o([]);',
    'if (v === "pulls/5") o({ number: 5, created_at: "2026-11-03T10:00:00Z", merged_at: "2026-11-03T11:00:00Z", merge_commit_sha: s.merge, body: "" });',
    'process.stderr.write("unexpected"); process.exit(9);',
  ].join('\n'));
  fs.writeFileSync(path.join(bin, 'gh'), '#!/bin/sh\nexec \'' + process.execPath + '\' \'' + stub + '\' "$@"\n');
  fs.chmodSync(path.join(bin, 'gh'), 0o700);
  const log = path.join(h.dir, 'log');
  const r = spawnSync(process.execPath, [SCRIPT, '--repo', REPO, '--since', '2026-11-01', '--until', '2026-11-30', '--git', dir],
    { encoding: 'utf8', env: { PATH: bin + ':' + path.dirname(/** @type {string} */ (GIT)), STUB_STATE: state, STUB_LOG: log, HOME: h.home } });
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.equal(out.pull_requests[0].metrics.merge_reverts, 0);
  assert.equal(out.pull_requests[0].metrics.usage.coverage, 'none');
  assert.equal(fs.readFileSync(log, 'utf8').trim().split('\n').length, 3);
});

test('--help states the read-only contract and the exit codes', () => {
  let out = '';
  assert.equal(main(['--help'], {}, { write: (s) => { out += s; }, error: () => {} }), 0);
  assert.match(out, /Read-only/);
  assert.match(out, /gh api with -X GET/);
  assert.match(out, /Exit codes: 0 printed; 1 a listing reached its limit/);
});
