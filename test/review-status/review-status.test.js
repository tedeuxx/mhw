// The review verdicts as commit statuses (Issue #591, ADR-0045): .github/scripts/review-status.js against
// synthetic payloads only (o/r, example.invalid, SHAs of one repeated hex digit). The verdict and lens
// cases are the removed `phw delivery merge` gate's, now read as statuses instead of a merge decision.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import * as r from '../../.github/scripts/review-status.js';
import { toolRunner } from '../../src/lib/gh.js';
import { tempDir } from '../helpers/method-home.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const HEAD = 'a'.repeat(40);
const OLD = 'b'.repeat(40);
const BASE_SHA = 'e'.repeat(40);

/** @param {{ head?: string, literal?: string, author?: string, ownerCheck?: string, crlf?: boolean }} [o] */
function gate(o = {}) {
  const { head = HEAD, literal = 'APPROVE-AND-MERGE', author = 'OWNER', ownerCheck = 'owner-check: none' } = o;
  const nl = o.crlf ? '\r\n' : '\n';
  return { authorAssociation: author, body: ['<!-- gatekeeper-verdict: quality-assurance -->', literal, 'head: ' + head, ownerCheck, '', 'table'].join(nl) };
}
/** @param {{ commit?: string, state?: string, author?: string }} [o] */
function lens(o = {}) {
  const { commit = HEAD, state = 'the lens is CLOSED', author = 'OWNER' } = o;
  return { authorAssociation: author, body: '<!-- harness-lead-verdict: probe -->\ncommit: ' + commit + '\n' + state + '\n\nfindings' };
}
/** @param {string} body @param {string} [author] */
const raw = (body, author = 'OWNER') => ({ authorAssociation: author, body });

/** @param {Partial<{ ancestor: number, markerBase: string, headBase: string, delta: string[] }>} [o] @returns {r.History} */
function history(o = {}) {
  return {
    base: 'rc/next',
    isAncestor: () => o.ancestor ?? 0,
    mergeBase: (ref) => (ref === HEAD ? o.headBase ?? BASE_SHA : o.markerBase ?? BASE_SHA),
    delta: () => o.delta ?? ['src/x.js', 'docs/x.md'],
  };
}

/** @param {() => string} f @param {'pending' | 'failure'} state @param {RegExp} why */
function refuses(f, state, why) {
  assert.throws(f, (e) => e instanceof r.Refusal && e.state === state && why.test(e.message));
}

test('the consuming-repository class: the harness-path list, table-driven, at any depth', () => {
  assert.deepEqual([...r.HARNESS_DIRS].sort(), ['.agents', '.claude', '.codex', '.github', '.kiro']);
  assert.deepEqual([...r.HARNESS_FILES].sort(), ['AGENTS.md', 'CLAUDE.md']);
  /** @type {Array<[string, boolean]>} */
  const table = [
    ['AGENTS.md', true], ['docs/CLAUDE.md', true], ['.github/workflows/tests.yml', true], ['.claude/x.md', true],
    ['.codex/hooks.json', true], ['.kiro/steering/a.md', true], ['.agents/skills/x/SKILL.md', true],
    ['test/golden/.github/x', true], ['a/b/AGENTS.md', true], ['".github/d\\303\\251.yml"', true],
    ['docs/adr/0001-x.md', false], ['global/a.sh', false], ['docs/CLAUDE.md.bak', false],
    ['x.claude/a', false], ['AGENTS.mdx', false], ['.claude', false], ['.github', false], ['', false],
  ];
  for (const [p, harness] of table) assert.equal(r.harnessPaths([p], 'consumer').length === 1, harness, p);
});

test('the method-repository class: every path except the exclusion list (#719, hold 2)', () => {
  /** @type {Array<[string, boolean]>} */
  const table = [
    ['method/agents/quality-assurance.md', true], ['test/review-status/x.test.js', true], ['src/lib/gh.js', true],
    ['global/permissions.json', true], ['.claude-plugin/plugin.json', true], ['package.json', true],
    ['".github/d\\303\\251.yml"', true], ['docs2/x.md', true], ['a/README.md', true], ['README.md.bak', true],
    ['docs/adr/0045-x.md', false], ['powers/x/plugin.json', false], ['README.md', false], ['VERSION', false],
    ['.bumpversion.toml', false], ['LICENSE', false], ['', false],
  ];
  for (const [p, harness] of table) assert.equal(r.harnessPaths([p], 'method').length === 1, harness, p);
});

test('an unclassified repository applies the union of both classes, the default included', () => {
  /** @type {Array<[string, boolean]>} */
  const table = [
    ['docs/CLAUDE.md', true], ['docs/.github/x', true], ['method/x.md', true], ['.kiro/a', true],
    ['docs/adr/x.md', false], ['powers/a', false], ['README.md', false], ['LICENSE', false],
  ];
  for (const [p, harness] of table) {
    assert.equal(r.harnessPaths([p], 'unclassified').length === 1, harness, p);
    assert.equal(r.harnessPaths([p]).length === 1, harness, p + ' (no class given)');
    assert.equal(r.harnessPaths([p], 'bogus').length === 1, harness, p + ' (an unknown class)');
  }
});

test('the quality-assurance status: APPROVE-AND-MERGE at this head, in the strict header, is success', () => {
  assert.equal(r.gateDecision([gate()], HEAD), 'APPROVE-AND-MERGE at this head');
  assert.equal(r.gateDecision([gate({ crlf: true })], HEAD), 'APPROVE-AND-MERGE at this head', 'a CRLF body');
  assert.equal(r.gateDecision([gate({ ownerCheck: 'owner-check: open the site' })], HEAD), 'APPROVE-AND-MERGE at this head');
  for (const author of ['MEMBER', 'COLLABORATOR']) assert.ok(r.gateDecision([gate({ author })], HEAD));
});

test('the quality-assurance status refuses each way the removed route refused', () => {
  refuses(() => r.gateDecision([], HEAD), 'pending', /^no quality-assurance gatekeeper-verdict/);
  refuses(() => r.gateDecision([gate({ head: OLD })], HEAD), 'pending', /does not name the current head/);
  refuses(() => r.gateDecision([gate({ literal: 'REQUEST-CHANGES' })], HEAD), 'failure', /does not authorize a merge: REQUEST-CHANGES/);
  refuses(() => r.gateDecision([gate({ literal: 'APPROVE-PENDING-HUMAN' })], HEAD), 'failure', /does not authorize/);
  refuses(() => r.gateDecision([gate({ literal: 'APPROVE-AND-MERGE-BOUNDARY' })], HEAD), 'failure', /retired literal APPROVE-AND-MERGE-BOUNDARY/);
  refuses(() => r.gateDecision([gate({ literal: ' APPROVE-AND-MERGE' })], HEAD), 'failure', /does not authorize/);
  for (const oc of ['', 'owner-check:', 'owner-check: ', 'owner-check: none ', 'owner-check:none', 'closes: 1']) {
    refuses(() => r.gateDecision([gate({ ownerCheck: oc })], HEAD), 'failure', /no owner-check line on line 4/);
  }
  refuses(() => r.gateDecision([raw('<!-- gatekeeper-verdict: security -->\nAPPROVE-AND-MERGE\nhead: ' + HEAD + '\nowner-check: none')], HEAD),
    'failure', /strict header/);
  refuses(() => r.gateDecision([raw(gate().body.replace('head: ', 'head:  '))], HEAD), 'failure', /strict header/);
  refuses(() => r.gateDecision([raw(gate().body.replace(HEAD, HEAD.slice(0, 12)))], HEAD), 'failure', /strict header/);
});

test('a plain comment after APPROVE-AND-MERGE leaves that verdict the newest, and the status green (#811)', () => {
  // What the gate posts after a second refused merge: no envelope on its first line.
  const note = raw('The harness refused the merge a second time at head ' + HEAD + '. The merge is yours.\n\n<!-- gatekeeper-verdict: quality-assurance -->');
  assert.equal(r.gateDecision([gate(), note], HEAD), 'APPROVE-AND-MERGE at this head');
});

test('newest trusted gate verdict wins; an untrusted or quoted one never counts', () => {
  refuses(() => r.gateDecision([gate(), gate({ literal: 'REQUEST-CHANGES' })], HEAD), 'failure', /REQUEST-CHANGES/);
  assert.ok(r.gateDecision([gate({ literal: 'REQUEST-CHANGES' }), gate()], HEAD));
  for (const author of ['NONE', 'CONTRIBUTOR', 'FIRST_TIME_CONTRIBUTOR', '']) {
    refuses(() => r.gateDecision([raw(gate().body, /** @type {any} */ (author))], HEAD), 'pending', /^no quality-assurance/);
    assert.ok(r.gateDecision([gate(), raw(gate({ literal: 'REQUEST-CHANGES' }).body, /** @type {any} */ (author))], HEAD), String(author));
  }
  for (const body of ['quoted:\n' + gate().body, '> ' + gate().body, '```\n' + gate().body + '\n```', ' ' + gate().body]) {
    refuses(() => r.gateDecision([raw(body)], HEAD), 'pending', /^no quality-assurance/);
  }
});

test('a post-merge record (#737) is never read as a gate verdict or a lens marker', () => {
  const record = raw(['<!-- post-merge-record: quality-assurance -->', 'pr: https://example.invalid/o/r/pull/1',
    'merge_commit_sha: ' + OLD, 'merged_at: 2026-12-20T15:06:36Z', 'merged_by: o', 'merged-head: ' + HEAD,
    'delivery-ci: success', 'finding: none'].join('\n'));
  refuses(() => r.gateDecision([record], HEAD), 'pending', /^no quality-assurance gatekeeper-verdict/);
  assert.equal(r.gateDecision([gate(), record], HEAD), 'APPROVE-AND-MERGE at this head', 'it does not withdraw a clearance');
  refuses(() => r.gateDecision([gate({ literal: 'APPROVE-PENDING-HUMAN' }), record], HEAD), 'failure', /does not authorize/);
  assert.equal(r.newestLens([record]), null);
  // The post-merge skill's own template is the one these fields come from.
  const skill = fs.readFileSync(path.join(ROOT, 'method', 'skills', 'post-merge', 'SKILL.md'), 'utf8');
  assert.match(skill, /^<!-- post-merge-record: quality-assurance -->\r?$/m, 'CRLF-safe: a Windows checkout has CRLF');
  assert.ok(!'<!-- post-merge-record: quality-assurance -->'.startsWith(r.GATE_PREFIX));
});

test('the harness-engineer status: no harness path needs no lens', () => {
  assert.match(r.lensDecision([], HEAD, ['src/x.js', 'docs/a.md'], history(), 'consumer'), /no harness path changed/);
});

test('the harness-engineer status: CLOSED at this head, OPEN, absent, malformed', () => {
  const paths = ['src/x.js', '.github/workflows/x.yml'];
  assert.equal(r.lensDecision([lens()], HEAD, paths, history()), 'the lens is CLOSED at this head');
  refuses(() => r.lensDecision([], HEAD, paths, history()), 'pending', /no harness-engineer lens marker/);
  refuses(() => r.lensDecision([lens({ state: 'the lens is OPEN' })], HEAD, paths, history()), 'failure', /does not say the lens is CLOSED/);
  refuses(() => r.lensDecision([lens({ state: 'the lens is closed' })], HEAD, paths, history()), 'failure', /does not say the lens is CLOSED/);
  refuses(() => r.lensDecision([raw('<!-- harness-lead-verdict: x -->\ncommit:' + HEAD + '\nthe lens is CLOSED')], HEAD, paths, history()),
    'failure', /strict header/);
  refuses(() => r.lensDecision([lens({ author: 'NONE' })], HEAD, paths, history()), 'pending', /no harness-engineer lens marker/);
  // A newer open marker withdraws an older closed one, even with a preamble.
  const preamble = raw('Round 2 below.\n<!-- harness-lead-verdict: blocking -->\ncommit: ' + HEAD + '\nthe lens is OPEN');
  refuses(() => r.lensDecision([lens(), preamble], HEAD, paths, history()), 'failure', /strict header/);
  // Not markers: one in a fence, one indented, one inside a gate verdict.
  for (const body of ['context:\n```\n<!-- harness-lead-verdict: x -->\ncommit: ' + HEAD + '\nthe lens is OPEN\n```',
    '    <!-- harness-lead-verdict: x -->', gate().body + '\n<!-- harness-lead-verdict: x -->\ncommit: ' + HEAD + '\nthe lens is OPEN']) {
    assert.equal(r.lensDecision([lens(), raw(body)], HEAD, paths, history()), 'the lens is CLOSED at this head', body.slice(0, 20));
  }
});

test('a verdict at an earlier commit is success only when the history says that only the base moved (#818)', () => {
  /** @type {string[]} */
  const asked = [];
  const carries = { ...history(), baseOnly: (/** @type {string} */ commit) => { asked.push(commit); return null; } };
  assert.equal(r.gateDecision([gate({ head: OLD })], HEAD, carries), 'APPROVE-AND-MERGE at ' + OLD.slice(0, 12) + ', carried: only the base moved');
  assert.deepEqual(asked, [OLD]);
  refuses(() => r.gateDecision([gate({ head: OLD })], HEAD, { ...history(), baseOnly: () => 'the diff touches iac/' }), 'pending',
    /does not name the current head, nor carry: the diff touches iac/);
  refuses(() => r.gateDecision([gate({ head: OLD, literal: 'APPROVE-PENDING-HUMAN' })], HEAD, carries), 'pending', /only APPROVE-AND-MERGE carries/);
  refuses(() => r.gateDecision([gate({ head: OLD })], HEAD, history()), 'pending', /the history is not read/);
});

test('a run posts a carried verdict on a slice, and never on the release candidate (#818)', () => {
  const base = { headRefOid: HEAD, isCrossRepository: false, state: 'OPEN', comments: [gate({ head: OLD })] };
  /** @param {string} baseRefName @param {string} headRefName */
  const posted = (baseRefName, headRefName) => {
    const fake = fakeExec({ pr: { ...base, baseRefName, headRefName }, changed: ['docs/x.md'] });
    runEvent({ issue: { number: 7, pull_request: {} } }, fake);
    const status = posts(fake.calls).find((c) => field(c, 'context') === 'review/quality-assurance');
    return [status && field(status, 'state'), status && field(status, 'description')];
  };
  assert.deepEqual(posted('rc/next', 'loop/1'), ['success', 'APPROVE-AND-MERGE at ' + OLD.slice(0, 12) + ', carried: only the base moved']);
  const changed = fakeExec({ pr: { ...base, baseRefName: 'rc/next', headRefName: 'loop/1' }, changed: ['docs/x.md'], events: [{ event: 'base_ref_changed' }] });
  runEvent({ issue: { number: 7, pull_request: {} } }, changed);
  const held = posts(changed.calls).find((c) => field(c, 'context') === 'review/quality-assurance');
  assert.equal(held && field(held, 'state'), 'pending');
  assert.match(String(held && field(held, 'description')), /base branch was changed$/);
  const [state, description] = posted('main', 'rc/next');
  assert.equal(state, 'pending');
  assert.match(String(description), /nor carry: a release candidate carries nothing$/);
});

test('carry-forward: a CLOSED lens at an earlier commit is success only when (a), (b) and (c) hold', () => {
  const paths = ['.github/workflows/x.yml'];
  const old = [lens({ commit: OLD })];
  const C = 'consumer';
  assert.match(r.lensDecision(old, HEAD, paths, history(), C), /^the lens is CLOSED at b{12} and carries forward$/);
  refuses(() => r.lensDecision(old, HEAD, paths, history({ ancestor: 1 }), C), 'pending', /\(a\) its commit is not an ancestor/);
  refuses(() => r.lensDecision(old, HEAD, paths, history({ ancestor: 128 }), C), 'pending', /\(a\) its commit cannot be read/);
  refuses(() => r.lensDecision(old, HEAD, paths, history({ markerBase: 'f'.repeat(40) }), C), 'pending', /\(b\) the merge-base with rc\/next moved/);
  for (const p of ['.github/workflows/tests.yml', 'AGENTS.md', 'method/.agents/x', '"docs/\\303.md"']) {
    refuses(() => r.lensDecision(old, HEAD, paths, history({ delta: ['src/x.js', p] }), C), 'pending', /\(c\) the delta since its commit touches a harness path/);
  }
  refuses(() => r.lensDecision([lens({ commit: OLD, state: 'the lens is OPEN' })], HEAD, paths, history(), C), 'pending',
    /does not name the current head/);
});

test('carry-forward (c) uses the repository\'s class; an unclassified repository carries nothing (#719)', () => {
  const old = [lens({ commit: OLD })];
  const paths = ['.github/workflows/x.yml'];
  // A method/** or test/** delta carries in a consuming repository and not in a method repository.
  for (const p of ['method/agents/quality-assurance.md', 'test/x.test.js', '.claude-plugin/plugin.json']) {
    assert.match(r.lensDecision(old, HEAD, paths, history({ delta: [p] }), 'consumer'), /carries forward$/, p);
    refuses(() => r.lensDecision(old, HEAD, paths, history({ delta: [p] }), 'method'), 'pending',
      new RegExp('\\(c\\) the delta since its commit touches a harness path: ' + p.replace(/[.]/g, '\\.')));
  }
  assert.match(r.lensDecision(old, HEAD, paths, history({ delta: ['docs/a.md', 'README.md', 'VERSION'] }), 'method'), /carries forward$/);
  for (const cls of ['unclassified', undefined]) {
    refuses(() => r.lensDecision(old, HEAD, paths, history({ delta: ['docs/a.md'] }), cls), 'pending', /\(c\) the repository is unclassified/);
  }
  // At this head an unclassified repository still clears: carrying is what it cannot do.
  assert.equal(r.lensDecision([lens()], HEAD, paths, history(), 'unclassified'), 'the lens is CLOSED at this head');
});

test('the first check uses the repository\'s class: method/** owes the lens in a method repository only (#719)', () => {
  const paths = ['method/agents/quality-assurance.md', 'test/x.test.js'];
  assert.match(r.lensDecision([], HEAD, paths, history(), 'consumer'), /^no harness path changed \(consumer class\)/);
  refuses(() => r.lensDecision([], HEAD, paths, history(), 'method'), 'pending', /no harness-engineer lens marker/);
  refuses(() => r.lensDecision([], HEAD, paths, history(), 'unclassified'), 'pending', /no harness-engineer lens marker/);
  refuses(() => r.lensDecision([], HEAD, ['docs/CLAUDE.md'], history(), 'unclassified'), 'pending', /no harness-engineer lens marker/);
  assert.match(r.lensDecision([], HEAD, ['docs/CLAUDE.md'], history(), 'method'), /^no harness path changed \(method class\)/);
});

/** @param {string[]} args @param {string} cwd */
function git(args, cwd) {
  const env = { PATH: process.env.PATH || '', GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null', GIT_AUTHOR_NAME: 't',
    GIT_AUTHOR_EMAIL: 't@example.invalid', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.invalid' };
  const res = spawnSync('git', ['-c', 'commit.gpgsign=false', ...args], { cwd, encoding: 'utf8', env });
  assert.equal(res.status, 0, args.join(' ') + ': ' + res.stderr);
  return res.stdout.trim();
}

test('classifyRepo reads hold 2\'s two root paths at the base and at the head, in real repositories', () => {
  /** @param {string[]} baseFiles @param {string[]} headFiles */
  const repo = (baseFiles, headFiles) => {
    const dir = tempDir('rs719');
    git(['init', '-q', '-b', 'rc/next'], dir);
    const put = (/** @type {string[]} */ files, /** @type {string} */ msg) => {
      for (const f of files) {
        fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
        fs.writeFileSync(path.join(dir, f), msg + '\n');
      }
      git(['add', '-A'], dir);
      git(['commit', '-q', '--allow-empty', '-m', msg], dir);
      return git(['rev-parse', 'HEAD'], dir);
    };
    const base = put(['README.md', ...baseFiles], 'base');
    git(['update-ref', 'refs/remotes/origin/rc/next', base], dir);
    git(['checkout', '-q', '-b', 'slice'], dir);
    for (const f of baseFiles) if (!headFiles.includes(f)) git(['rm', '-q', f], dir);
    const head = put(['src/x.js', ...headFiles], 'head');
    return { exec: toolRunner(dir, process.env, process.platform), head };
  };
  const QA = 'method/agents/quality-assurance.md';
  const PJ = '.claude-plugin/plugin.json';
  /** @type {Array<[string[], string[], string]>} */
  const table = [
    [[QA], [QA], 'method'], [[PJ], [PJ], 'method'], [[QA], [], 'method'], [[], [PJ], 'method'],
    [[], [], 'consumer'], [['x/' + QA, 'apps/' + PJ], ['x/' + QA, 'apps/' + PJ], 'consumer'],
  ];
  for (const [b, h, want] of table) {
    const { exec, head } = repo(b, h);
    assert.equal(r.classifyRepo(exec, 'rc/next', head), want, JSON.stringify([b, h]));
  }
  const { exec, head } = repo([], []);
  assert.equal(r.classifyRepo(exec, 'nosuchbase', head), 'unclassified', 'an unreadable base');
  assert.equal(r.classifyRepo(exec, 'rc/next', 'c'.repeat(40)), 'unclassified', 'an unreadable head');
  /** @type {import('../../src/lib/gh.js').ToolRunner} */
  const missing = () => ({ code: 2, stdout: '', stderr: '', error: new Error('git was not found') });
  assert.equal(r.classifyRepo(missing, 'rc/next', head), 'unclassified', 'no git');
});

test('the merge-base sets are compared as sets: git\'s order never decides limb (b)', () => {
  const one = '1'.repeat(40);
  const two = '2'.repeat(40);
  const three = '3'.repeat(40);
  /** @type {Record<string, string>} */
  const printed = { [OLD]: [three, one, two].join('\n') + '\n', [HEAD]: [two, three, one].join('\r\n') + '\r\n' };
  /** @type {import('../../src/lib/gh.js').ToolRunner} */
  const exec = (_tool, args) => ({ code: 0, stdout: printed[args[args.length - 1]] ?? '', stderr: '' });
  const h = r.gitHistory(exec, 'rc/next');
  assert.equal(h.mergeBase(OLD), [one, two, three].join(' '));
  assert.equal(h.mergeBase(OLD), h.mergeBase(HEAD));
  assert.throws(() => h.mergeBase('c'.repeat(40)), /cannot read the merge-base/);
});

test('the route status: slices into rc/next from their own branch, main only from rc/next', () => {
  const pr = (/** @type {string} */ baseRefName, /** @type {string} */ headRefName, isCrossRepository = false) => ({ baseRefName, headRefName, isCrossRepository });
  assert.ok(r.routeDecision(pr('rc/next', 'loop/1-x')));
  assert.ok(r.routeDecision(pr('main', 'rc/next')));
  assert.throws(() => r.routeDecision(pr('main', 'loop/1-x')), /only the rc\/next release candidate may target main/);
  assert.throws(() => r.routeDecision(pr('rc/next', 'rc/next')), /its own feature branch/);
  assert.throws(() => r.routeDecision(pr('rc/next', 'main')), /its own feature branch/);
  assert.throws(() => r.routeDecision(pr('rc/next', 'loop/1-x', true)), /another repository/);
  assert.throws(() => r.routeDecision(pr('main', 'rc/next', true)), /another repository/);
  assert.throws(() => r.routeDecision({ baseRefName: 'rc/next', headRefName: 'x' }), /another repository/, 'an absent field refuses');
  assert.throws(() => r.routeDecision(pr('develop', 'x')), /neither rc\/next nor main/);
});

test('evaluate: three statuses on a slice, two on the release candidate (no lens there, as before)', () => {
  const slice = { headRefOid: HEAD, baseRefName: 'rc/next', headRefName: 'loop/1', isCrossRepository: false, comments: [gate()] };
  const s = r.evaluate({ pr: slice, paths: () => ['src/x.js'], history: history(), repoClass: () => 'consumer' });
  assert.deepEqual(s.map((x) => [x.context, x.state]), [['review/route', 'success'], ['review/quality-assurance', 'success'], ['review/harness-engineer', 'success']]);
  const u = r.evaluate({ pr: slice, paths: () => ['src/x.js'], history: history() });
  assert.equal(u[2].state, 'pending', 'no class given is unclassified: the union, so src/x.js owes the lens');
  let read = false;
  const rc = r.evaluate({ pr: { ...slice, baseRefName: 'main', headRefName: 'rc/next' }, paths: () => { read = true; return []; }, history: history() });
  assert.deepEqual(rc.map((x) => x.context), ['review/route', 'review/quality-assurance']);
  assert.equal(read, false, 'the release candidate reads no diff');
  assert.throws(() => r.evaluate({ pr: { ...slice, headRefOid: 'abc' }, paths: () => [], history: history() }), /no readable head/);
  for (const x of r.evaluate({ pr: { ...slice, comments: [gate({ literal: 'X'.repeat(300) })] }, paths: () => [], history: history() })) {
    assert.ok(x.description.length <= r.DESCRIPTION_MAX, x.context);
  }
});

/**
 * A synthetic gh and git for main(): calls are recorded; the PR view and the fetched head are set here.
 * @param {{ pr?: Record<string, any>, fetched?: string, changed?: string[], lsTree?: number | string, pulls?: unknown[], events?: unknown[], onFetch?: () => void }} [o]
 *   lsTree: what `git ls-tree` prints (a string, exit 0) or its exit code; consumer (prints nothing) by default
 *   onFetch: runs once, inside the first `git fetch`: after the pull request was read, before anything is posted
 *   pulls: what `gh api repos/o/r/commits/<sha>/pulls` returns (a workflow_run with no pull_requests[])
 */
function fakeExec(o = {}) {
  /** @type {string[][]} */
  const calls = [];
  const pr = o.pr ?? { headRefOid: HEAD, headRefName: 'loop/1', baseRefName: 'rc/next', isCrossRepository: false, state: 'OPEN', comments: [gate()] };
  // Every pull request here references a ready Issue with its build event, so review/issue is success (#852).
  // test/review-status/review-issue.test.js holds that status; here it is only counted.
  pr.body ??= 'Refs #1';
  pr.createdAt ??= '2026-01-02T00:00:00Z';
  /** @type {import('../../src/lib/gh.js').ToolRunner} */
  const exec = (tool, args) => {
    calls.push([tool, ...args]);
    const ok = (/** @type {string} */ stdout) => ({ code: 0, stdout, stderr: '' });
    if (tool === 'gh' && args[0] === 'pr') return ok(JSON.stringify(pr));
    if (tool === 'gh' && args[0] === 'api' && /^repos\/o\/r\/commits\/[0-9a-f]{40}\/pulls$/.test(args[1])) return ok(JSON.stringify(o.pulls ?? []));
    if (tool === 'gh' && args[0] === 'api' && args[1].startsWith('repos/o/r/issues/7/events?')) return ok(JSON.stringify(o.events ?? []));
    if (tool === 'gh' && args[1] === 'repos/o/r/issues/1') {
      return ok(JSON.stringify({ state: 'open', labels: [{ name: 'ready' }], repository_url: 'https://api.example.invalid/repos/o/r' }));
    }
    if (tool === 'gh' && args[1] === 'repos/o/r/issues/1/comments') {
      const event = { issue: 'o/r#1', stage: 'build', event_type: 'checkpoint', evidence: ['https://github.com/o/r/pull/7'] };
      return ok(JSON.stringify([{ author_association: 'OWNER', body: '<!-- worklog-event:v1 -->\n```json\n' + JSON.stringify(event) + '\n```' }]));
    }
    if (tool === 'gh' && args[1] === 'repos/o/r/issues/1/events') return ok('[]');
    if (tool === 'gh' && args[0] === 'api' && args[1] === 'repos/o/r/pulls') return ok('[]');
    if (tool === 'gh' && args[0] === 'api') return ok('{}');
    if (tool === 'git' && args[0] === 'fetch') {
      const meanwhile = o.onFetch;
      o.onFetch = undefined;
      meanwhile?.();
      return ok('');
    }
    if (tool === 'git' && args[1] === '--is-shallow-repository') return ok('false\n');
    if (tool === 'git' && args[0] === 'rev-list') return ok(HEAD + ' ' + OLD + ' ' + BASE_SHA + '\n');
    if (tool === 'git' && args[0] === 'rev-parse') return ok((o.fetched ?? pr.headRefOid) + '\n');
    if (tool === 'git' && args[0] === 'diff') return ok((o.changed ?? ['src/x.js']).map((p) => p + '\0').join(''));
    if (tool === 'git' && args[0] === 'merge-base') return args[1] === '--is-ancestor' ? { code: 0, stdout: '', stderr: '' } : ok(BASE_SHA + '\n');
    if (tool === 'git' && args[0] === 'ls-tree') {
      const t = o.lsTree ?? '';
      return typeof t === 'number' ? { code: t, stdout: '', stderr: '' } : ok(t);
    }
    if (tool === 'git' && args[0] === 'remote') return ok('https://github.com/o/r.git\n');
    return { code: 1, stdout: '', stderr: '' };
  };
  return { exec, calls };
}

/** @param {unknown} event @param {ReturnType<typeof fakeExec>} fake @param {string[]} [argv] */
function runEvent(event, fake, argv = []) {
  return r.main({
    argv, cwd: ROOT, exec: fake.exec, readEvent: () => JSON.stringify(event),
    env: { GITHUB_REPOSITORY: 'o/r', GITHUB_EVENT_PATH: '/event.json', GITHUB_SERVER_URL: 'https://example.invalid', GITHUB_RUN_ID: '9' },
  });
}
/** @param {string[][]} calls */
const posts = (calls) => calls.filter((c) => c[0] === 'gh' && c[1] === 'api' && c[2] === '--method');
/** @param {string[]} call @param {string} key */
const field = (call, key) => {
  const at = call.findIndex((a, i) => call[i - 1] === '-f' && a.startsWith(key + '='));
  return at < 0 ? undefined : call[at].slice(key.length + 1);
};

test('a pull_request payload (a dry run\'s shape; no trigger delivers it since #720) posts each status on the head the forge reports, not the event commit', () => {
  const fake = fakeExec();
  const res = runEvent({ pull_request: { number: 7, head: { sha: OLD } } }, fake);
  assert.equal(res.code, 0, res.lines.join('\n'));
  const p = posts(fake.calls);
  assert.deepEqual(p.map((c) => field(c, 'context')), ['review/route', 'review/quality-assurance', 'review/harness-engineer', 'review/issue']);
  for (const c of p) {
    assert.deepEqual(c.slice(1, 5), ['api', '--method', 'POST', 'repos/o/r/statuses/' + HEAD]);
    assert.equal(field(c, 'state'), 'success');
    assert.equal(field(c, 'target_url'), 'https://example.invalid/o/r/actions/runs/9');
  }
  const view = fake.calls.find((c) => c[1] === 'pr');
  assert.deepEqual(view?.slice(0, 5), ['gh', 'pr', 'view', '7', '--repo']);
  // The head is fetched as objects into a review ref; nothing is checked out.
  assert.ok(fake.calls.some((c) => c[1] === 'fetch' && c.includes('+refs/pull/7/head:refs/remotes/review/7')));
  assert.ok(!fake.calls.some((c) => c[1] === 'checkout' || c[1] === 'switch'));
});

test('an issue_comment on a pull request re-judges; one on an unreferenced Issue and a closed PR post nothing', () => {
  const fake = fakeExec({ pr: { headRefOid: HEAD, headRefName: 'loop/1', baseRefName: 'rc/next', isCrossRepository: false, state: 'OPEN',
    comments: [gate(), gate({ literal: 'REQUEST-CHANGES' })] } });
  const res = runEvent({ issue: { number: 7, pull_request: { url: 'https://example.invalid' } }, comment: { body: 'x' } }, fake);
  assert.equal(res.code, 1);
  assert.equal(field(posts(fake.calls)[1], 'state'), 'failure');
  const issue = fakeExec();
  assert.equal(runEvent({ issue: { number: 7 }, comment: { body: gate().body } }, issue).code, 0);
  assert.deepEqual(posts(issue.calls), []);
  assert.ok(!issue.calls.some((c) => c[1] === 'pr'), 'no pull request references it, so none is read');
  const closed = fakeExec({ pr: { headRefOid: HEAD, baseRefName: 'rc/next', state: 'MERGED', comments: [] } });
  runEvent({ pull_request: { number: 7 } }, closed);
  assert.deepEqual(posts(closed.calls), []);
  const other = fakeExec({ pr: { headRefOid: HEAD, baseRefName: 'develop', state: 'OPEN', comments: [] } });
  runEvent({ pull_request: { number: 7 } }, other);
  assert.deepEqual(posts(other.calls), []);
});

test('a head that moved while it was read gets no status; the next event judges it', () => {
  const fake = fakeExec({ fetched: OLD });
  const res = runEvent({ pull_request: { number: 7 } }, fake);
  assert.equal(res.code, 1);
  assert.deepEqual(posts(fake.calls), []);
});

/** An open slice whose comments and fields a test changes while a run judges it. @param {unknown[]} [comments] */
const livePr = (comments = [gate()]) => /** @type {Record<string, any>} */ ({ headRefOid: HEAD, headRefName: 'loop/1', baseRefName: 'rc/next',
  isCrossRepository: false, state: 'OPEN', comments });
/** The statuses left on the head, newest post of each context. @param {string[][]} calls */
const standing = (calls) => Object.fromEntries(posts(calls).filter((c) => c[2] === '--method').map((c) => [field(c, 'context'), field(c, 'state')]));

test('a run that read the comments before a new verdict posts nothing over the run that saw it (#743)', () => {
  // One forge, two runs: the stale workflow_run read the approval; while it fetches, REQUEST-CHANGES is posted and the
  // comment's own run starts and finishes. The stale run then goes on, as it would from another concurrency group.
  const pr = livePr();
  /** @type {string[]} */
  let fresh = [];
  const forge = fakeExec({ pr, pulls: [commitPull(HEAD, 'o/r')], onFetch: () => {
    pr.comments = [gate(), gate({ literal: 'REQUEST-CHANGES' })];
    fresh = runEvent({ issue: { number: 7, pull_request: {} }, comment: { body: 'x' } }, forge).lines;
  } });
  const stale = runEvent(wrEvent({ prs: [] }), forge);
  assert.match(fresh.join('\n'), /review\/quality-assurance failure/, 'the fresh run saw the new verdict');
  assert.equal(posts(forge.calls).filter((c) => c[2] === '--method').length, 4, 'only the fresh run posted: ' + stale.lines.join('\n'));
  assert.equal(standing(forge.calls)['review/quality-assurance'], 'failure');
  assert.match(stale.lines.join('\n'), /changed while it was judged; nothing is posted/);
});

test('whatever a status is judged from is read again before the post; any other change still posts (#743)', () => {
  const comment = (/** @type {object} */ c, /** @type {string} */ id) => ({ ...c, id });
  const before = () => [comment(lens(), 'L1'), comment(gate(), 'G1')];
  /** @type {Array<[string, (pr: Record<string, any>) => void, number]>} the change, and how many statuses are posted */
  const table = [
    ['the head moved', (pr) => { pr.headRefOid = OLD; }, 0],
    ['the base was retargeted', (pr) => { pr.baseRefName = 'main'; }, 0],
    ['the pull request was closed', (pr) => { pr.state = 'CLOSED'; }, 0],
    ['a newer verdict', (pr) => { pr.comments = [...before(), comment(gate({ literal: 'REQUEST-CHANGES' }), 'G2')]; }, 0],
    ['the same verdict posted again', (pr) => { pr.comments = [...before(), comment(gate(), 'G2')]; }, 0],
    ['the verdict was edited in place', (pr) => { pr.comments = [comment(lens(), 'L1'), comment(gate({ literal: 'REQUEST-CHANGES' }), 'G1')]; }, 0],
    ['the verdict was deleted', (pr) => { pr.comments = [comment(lens(), 'L1')]; }, 0],
    ['a newer open lens', (pr) => { pr.comments = [...before(), comment(lens({ state: 'the lens is OPEN' }), 'L2')]; }, 0],
    ['nothing changed', () => {}, 4],
    ['a comment that is neither', (pr) => { pr.comments = [...before(), comment(raw('thanks'), 'C1')]; }, 4],
    ['an untrusted verdict', (pr) => { pr.comments = [...before(), comment(gate({ literal: 'REQUEST-CHANGES', author: 'NONE' }), 'G2')]; }, 4],
  ];
  for (const [name, change, want] of table) {
    const pr = livePr(before());
    const fake = fakeExec({ pr, fetched: HEAD, onFetch: () => change(pr) });
    const res = runEvent(wrEvent(), fake);
    assert.equal(posts(fake.calls).filter((c) => c[2] === '--method').length, want, name + ': ' + res.lines.join('\n'));
  }
});

test('the workflow groups runs by the pull request, then the head, and never cancels one in progress (#744)', () => {
  const wf = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'review-status.yml'), 'utf8').replaceAll('\r\n', '\n');
  const block = /^concurrency:\n((?: {2}.*\n)+)/m.exec(wf)?.[1].trimEnd().split('\n').map((l) => l.trim());
  assert.deepEqual(block, [
    'group: review-status-${{ github.event.workflow_run.pull_requests[0].number || github.event.workflow_run.head_sha || github.event.issue.number }}',
    'cancel-in-progress: false',
  ]);
  assert.equal((wf.match(/^\s*concurrency:/gm) || []).length, 1, 'no job sets another');
});

test('main classifies the repository from the base and the head it fetched, and never checks one out (#719)', () => {
  const method = fakeExec({ changed: ['method/agents/x.md'], lsTree: 'method/agents/quality-assurance.md\n' });
  assert.equal(runEvent({ pull_request: { number: 7 } }, method).code, 1, 'method/** owes the lens in a method repository');
  assert.equal(field(posts(method.calls)[2], 'state'), 'pending');
  const ls = method.calls.filter((c) => c[1] === 'ls-tree');
  assert.deepEqual(ls.map((c) => c[3]), ['refs/remotes/origin/rc/next', HEAD], 'read at the base and at the head');
  for (const c of ls) assert.deepEqual(c.slice(4), ['--', ...r.METHOD_MARKERS]);
  const fetchAt = method.calls.findIndex((c) => c[1] === 'fetch');
  assert.ok(method.calls.findIndex((c) => c[1] === 'ls-tree') > fetchAt, 'classified after the fetch');
  assert.ok(!method.calls.some((c) => ['checkout', 'switch', 'worktree', 'restore'].includes(c[1])));
  const consumer = fakeExec({ changed: ['method/agents/x.md'] });
  assert.equal(runEvent({ pull_request: { number: 7 } }, consumer).code, 0, 'the same path owes nothing in a consuming repository');
  const unreadable = fakeExec({ changed: ['method/agents/x.md'], lsTree: 128 });
  assert.equal(runEvent({ pull_request: { number: 7 } }, unreadable).code, 1, 'unclassified: the union');
  const rc = fakeExec({ pr: { headRefOid: HEAD, headRefName: 'rc/next', baseRefName: 'main', isCrossRepository: false, state: 'OPEN', comments: [gate()] } });
  runEvent({ pull_request: { number: 7 } }, rc);
  assert.ok(!rc.calls.some((c) => c[1] === 'ls-tree'), 'the release candidate is not lens-gated, so it is not classified');
});

test('the dry run judges from a checkout and posts nothing', () => {
  const fake = fakeExec({ changed: ['AGENTS.md'] });
  const res = r.main({ argv: ['--pr', '7', '--dry-run'], cwd: ROOT, exec: fake.exec, env: {} });
  assert.deepEqual(posts(fake.calls), []);
  assert.equal(res.code, 1, 'a harness path with no lens marker');
  assert.deepEqual(res.lines.slice(0, 3), [
    'review/route success: a slice from its own branch into rc/next',
    'review/quality-assurance success: APPROVE-AND-MERGE at this head',
    'review/harness-engineer pending: harness paths changed and no harness-engineer lens marker is on the PR',
  ]);
  assert.match(res.lines[3], /^review\/issue success: /);
  assert.equal(res.lines[4], 'dry run, nothing posted: ' + HEAD);
  // It reads once: a change while it runs withholds nothing, because nothing is posted.
  const pr = livePr();
  const moving = fakeExec({ pr, onFetch: () => { pr.comments = []; } });
  assert.equal(r.main({ argv: ['--pr', '7', '--dry-run'], cwd: ROOT, exec: moving.exec, env: {} }).lines.length, 5);
  assert.throws(() => r.main({ argv: ['--pr', '0'], cwd: ROOT, exec: fake.exec, env: {} }), /--pr needs/);
});

/**
 * A completed `tests` run for a pull request, as the workflow_run payload carries it (Issue #720).
 * @param {{ sha?: string, prs?: unknown[], event?: string }} [o]
 */
function wrEvent(o = {}) {
  const same = { id: 1, url: 'https://api.example.invalid/repos/o/r', name: 'r' };
  return { workflow_run: { name: 'tests', event: o.event ?? 'pull_request', conclusion: 'success', head_sha: o.sha ?? HEAD,
    pull_requests: o.prs ?? [{ number: 7, head: { ref: 'loop/1', sha: o.sha ?? HEAD, repo: same }, base: { ref: 'rc/next', sha: BASE_SHA, repo: same } }] } };
}
/** @param {string} sha @param {string} repo */
const commitPull = (sha, repo, number = 7, state = 'open') => ({ number, state, head: { sha, repo: { full_name: repo } }, base: { repo: { full_name: 'o/r' } } });

test('a workflow_run of tests posts the three statuses on the pull request head it names (#720)', () => {
  const fake = fakeExec();
  const res = runEvent(wrEvent(), fake);
  assert.equal(res.code, 0, res.lines.join('\n'));
  const p = posts(fake.calls).filter((c) => c[2] === '--method');
  assert.deepEqual(p.map((c) => field(c, 'context')), ['review/route', 'review/quality-assurance', 'review/harness-engineer', 'review/issue']);
  for (const c of p) assert.equal(c[4], 'repos/o/r/statuses/' + HEAD);
  assert.deepEqual(fake.calls.find((c) => c[1] === 'pr')?.slice(0, 4), ['gh', 'pr', 'view', '7']);
  assert.ok(!fake.calls.some((c) => c[1] === 'api' && String(c[2]).includes('/commits/')), 'pull_requests[] was enough');
  // An empty pull_requests[] falls back to the commit's pull requests.
  const fallback = fakeExec({ pulls: [commitPull(HEAD, 'o/r')] });
  assert.equal(runEvent(wrEvent({ prs: [] }), fallback).code, 0);
  assert.ok(fallback.calls.some((c) => c[1] === 'api' && c[2] === 'repos/o/r/commits/' + HEAD + '/pulls'));
  assert.equal(posts(fallback.calls).filter((c) => c[2] === '--method').length, 4);
});

test('a late run of an old head posts the new verdict of the waiting run it replaced (#743)', () => {
  // GitHub keeps one waiting run per group, the newest. The order: a run judges the approval; REQUEST-CHANGES is posted
  // and its run waits; the `tests` run of an older head completes, and its run takes the waiting one's place.
  const same = { id: 1, url: 'https://api.example.invalid/repos/o/r', name: 'r' };
  const base = { ref: 'rc/next', sha: BASE_SHA, repo: same };
  const comment = { issue: { number: 7, pull_request: {} }, comment: { body: 'x' } };
  // As GitHub fills it: the run's own head_sha is the old head, and the pull request carries its current one.
  const late = wrEvent({ sha: OLD, prs: [{ number: 7, head: { ref: 'loop/1', sha: HEAD, repo: same }, base }] });
  // The same run with nothing listed: the commit names the pull request, whose head moved on.
  const unlisted = wrEvent({ sha: OLD, prs: [] });
  /** @type {Array<[string, unknown, unknown[]]>} the late run, and what the commit lookup answers */
  const table = [['listed', late, []], ['by the commit', unlisted, [commitPull(HEAD, 'o/r')]]];
  for (const [name, last, pulls] of table) {
    const pr = livePr();
    /** @type {unknown[]} */
    let waiting = [];
    const queue = (/** @type {unknown} */ event) => { waiting = [event]; };
    const forge = fakeExec({ pr, pulls, onFetch: () => {
      pr.comments = [gate(), gate({ literal: 'REQUEST-CHANGES' })];
      queue(comment);
      queue(last);
    } });
    runEvent(comment, forge);
    for (const event of waiting) runEvent(event, forge);
    assert.equal(standing(forge.calls)['review/quality-assurance'], 'failure', name);
    for (const c of posts(forge.calls).filter((x) => x[2] === '--method')) assert.equal(c[4], 'repos/o/r/statuses/' + HEAD, 'never on the old head');
  }
});

test('a workflow_run with no pull request posts nothing (#720)', () => {
  const none = fakeExec();
  const res = runEvent(wrEvent({ prs: [] }), none);
  assert.equal(res.code, 0);
  assert.deepEqual(posts(none.calls).filter((c) => c[2] === '--method'), []);
  assert.ok(!none.calls.some((c) => c[1] === 'pr'), 'no pull request is viewed');
  const closed = fakeExec({ pulls: [commitPull(HEAD, 'o/r', 7, 'closed')] });
  runEvent(wrEvent({ prs: [] }), closed);
  assert.ok(!closed.calls.some((c) => c[1] === 'pr'));
  const push = fakeExec();
  runEvent(wrEvent({ event: 'push' }), push);
  assert.deepEqual(push.calls, [], 'a tests run not started by a pull request reads nothing');
  const bad = fakeExec();
  runEvent(wrEvent({ sha: 'not-a-sha' }), bad);
  assert.deepEqual(bad.calls, []);
});

test('a workflow_run for a pull request from another repository posts nothing (#720)', () => {
  const fork = { id: 2, url: 'https://api.example.invalid/repos/x/r', name: 'r' };
  const same = { id: 1, url: 'https://api.example.invalid/repos/o/r', name: 'r' };
  // Listed in pull_requests[] with a foreign head repository: ignored; the commit lookup finds only the fork's.
  const listed = fakeExec({ pulls: [commitPull(HEAD, 'x/r')] });
  runEvent(wrEvent({ prs: [{ number: 7, head: { sha: HEAD, repo: fork }, base: { repo: same } }] }), listed);
  assert.deepEqual(posts(listed.calls).filter((c) => c[2] === '--method'), []);
  assert.ok(!listed.calls.some((c) => c[1] === 'pr'));
  // The forge says the pull request is cross-repository although the payload did not: nothing either.
  const view = fakeExec({ pr: { headRefOid: HEAD, headRefName: 'loop/1', baseRefName: 'rc/next', isCrossRepository: true, state: 'OPEN', comments: [gate()] } });
  const res = runEvent(wrEvent(), view);
  assert.equal(res.code, 0);
  assert.deepEqual(posts(view.calls), []);
  assert.match(res.lines.join('\n'), /another repository/);
});

test('the workflow runs the default branch copy of the evaluator, never the pull request\'s (#720)', () => {
  // A Windows checkout has core.autocrlf=true, so the file may carry CRLF; read it as LF.
  const wf = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'review-status.yml'), 'utf8').replaceAll('\r\n', '\n');
  const live = wf.split('\n').filter((l) => !l.trimStart().startsWith('#')).join('\n');
  assert.match(live, /^on:\n {2}workflow_run:\n {4}workflows: \[tests, pr-edited\]\n {4}types: \[completed\]\n/m);
  assert.match(live, /^ {2}issue_comment:\n {4}types: \[created, edited, deleted\]$/m);
  const triggers = [...live.split('\npermissions:')[0].matchAll(/^ {2}([a-z_]+):/gm)].map((m) => m[1]);
  assert.deepEqual(triggers, ['workflow_run', 'issue_comment', 'issues'], 'no pull_request or pull_request_target trigger');
  assert.ok(!wf.includes('pull_request_target:'), 'pull_request_target never started (#720)');
  // The tests workflow this one follows is named exactly so.
  const tests = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'tests.yml'), 'utf8').replaceAll('\r\n', '\n');
  assert.match(tests, /^name: tests$/m);
  // Nothing from the pull request head is checked out or run.
  assert.ok(!/\bref:/.test(live), 'the checkout never names a ref, so it is the default branch');
  assert.ok(!/github\.event\.(pull_request\.head|workflow_run\.head_(branch|repository|commit))/.test(live), 'nothing from the PR head is used');
  assert.deepEqual(live.split('\n').filter((l) => l.includes('head_sha')).map((l) => l.trim().split(':')[0]), ['group'],
    'the head_sha only names the concurrency group, and never reaches a step');
  assert.equal((live.match(/- uses: actions\/checkout@/g) || []).length, 1, 'one checkout');
  assert.match(live, /^permissions: \{\}$/m);
  assert.match(live, / {6}statuses: write\n/);
  assert.ok(!/contents: write|pull-requests: write|id-token|actions: write/.test(live));
  assert.match(live, /^ {4}if: github\.event_name != 'workflow_run' \|\| github\.event\.workflow_run\.event == 'pull_request'$/m);
  assert.match(live, /run: node \.github\/scripts\/review-status\.js$/m);
  for (const u of live.match(/- uses: \S+/g) || []) assert.match(u, /@[0-9a-f]{40}$/, u);
  // The script fetches the head as objects into a review ref and never checks one out.
  const src = fs.readFileSync(path.join(ROOT, '.github', 'scripts', 'review-status.js'), 'utf8');
  assert.ok(!/'(checkout|switch|worktree|restore)'/.test(src), 'the evaluator runs no git checkout');
});

test('a retarget re-judges the route: a pr-edited workflow_run of a slice now based on main posts route failure (#720, QA B1)', () => {
  // The slice earned review/route success against rc/next; the edit moved its base to main and kept the head.
  const same = { id: 1, url: 'https://api.example.invalid/repos/o/r', name: 'r' };
  const event = wrEvent({ prs: [{ number: 7, head: { ref: 'loop/1', sha: HEAD, repo: same }, base: { ref: 'main', sha: BASE_SHA, repo: same } }] });
  event.workflow_run.name = 'pr-edited';
  const fake = fakeExec({ pr: { headRefOid: HEAD, headRefName: 'loop/1', baseRefName: 'main', isCrossRepository: false, state: 'OPEN', comments: [gate()] } });
  const res = runEvent(event, fake);
  assert.equal(res.code, 1, 'a failure status exits 1: ' + res.lines.join('\n'));
  const p = posts(fake.calls).filter((c) => c[2] === '--method');
  const route = p.find((c) => field(c, 'context') === 'review/route');
  assert.ok(route, res.lines.join('\n'));
  assert.equal(route[4], 'repos/o/r/statuses/' + HEAD);
  assert.equal(field(route, 'state'), 'failure');
  // resolveRun reads only the run's event and head, never which workflow ran: an edit run resolves as a tests run does.
  assert.deepEqual(r.resolveRun(() => { throw new Error('no API call needed'); }, 'o/r', event.workflow_run), { numbers: ['7'], why: '' });
});

test('pr-edited.yml is a bare trigger: only pull_request edited, no permission, no checkout, no action, no secret (#720)', () => {
  const read = (/** @type {string} */ f) => fs.readFileSync(path.join(ROOT, '.github', 'workflows', f), 'utf8').replaceAll('\r\n', '\n');
  const wf = read('pr-edited.yml');
  const live = wf.split('\n').filter((l) => !l.trimStart().startsWith('#')).join('\n');
  assert.match(live, /^on:\n {2}pull_request:\n {4}branches: \[main, rc\/next\]\n {4}types: \[edited\]\n\n/m);
  const triggers = [...live.split('\npermissions:')[0].matchAll(/^ {2}([a-z_]+):/gm)].map((m) => m[1]);
  assert.deepEqual(triggers, ['pull_request'], 'one trigger');
  assert.match(live, /^permissions: \{\}$/m);
  // Every permissions key, top level and job, is the empty map.
  assert.deepEqual([...live.matchAll(/^\s*permissions:(.*)$/gm)].map((m) => m[1].trim()), ['{}', '{}']);
  assert.ok(!/\buses:|checkout|secrets\.|github\.token|GITHUB_TOKEN|\benv:|\$\{\{/.test(live), 'no action, checkout, secret, token, env or expression');
  assert.deepEqual([...live.matchAll(/^\s*(?:- )?run: (.*)$/gm)].map((m) => m[1]), ["'true'"], 'one step, and it only finishes');
  assert.match(live, /^ {4}timeout-minutes: 1$/m);
  // review-status follows both workflows by their exact name: fields.
  const name = (/** @type {string} */ text) => /^name: (\S+)$/m.exec(text)?.[1];
  const rs = read('review-status.yml');
  const list = /^ {4}workflows: \[([^\]]*)\]$/m.exec(rs)?.[1].split(', ');
  assert.deepEqual(list, [name(read('tests.yml')), name(wf)]);
  assert.deepEqual(list, ['tests', 'pr-edited']);
});

test('the merge-authority literals the status accepts are the contract\'s', () => {
  assert.deepEqual([...r.MERGE_LITERALS], ['APPROVE-AND-MERGE']);
  assert.deepEqual([...r.RETIRED_LITERALS], ['APPROVE-AND-MERGE-BOUNDARY']);
  assert.deepEqual(Object.values(r.CONTEXT), ['review/route', 'review/quality-assurance', 'review/harness-engineer']);
});
