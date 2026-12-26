// /autonomy status (#440, PRD blueprint import concepts section 3.5): a read-only screen of the active
// iteration. The method carries it as one shell + jq block in method/skills/autonomy/SKILL.md; this suite runs
// that block, read out of the command file, under sh and jq with a stub gh and a stub git first on PATH
// (no network, no real gh, no real repository). Every value is synthetic.
//
// The gh stub answers with REST pages, one for each `page=<p>`. Planting a fault in the block (another
// `state_reason`, `blocked` after the pull requests, `draft` ignored, no `(-|$)`, no `\\b`, no `ready`, `max` for `min`, a pull request
// counted, `;` for `&&` before a sentinel, no page check, the loop stopped after page 1) turns this suite red.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { which } from '../helpers/home.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
// Read with LF line ends: a Windows checkout has core.autocrlf=true.
const TEXT = fs.readFileSync(path.join(ROOT, 'method', 'skills', 'autonomy', 'SKILL.md'), 'utf8').replace(/\r\n/g, '\n');
const JQ = which('jq');
const SH = process.platform === 'win32' ? null : which('sh');
const NEED = !JQ || !SH ? 'needs sh and jq on PATH (POSIX)' : false;
const cleanups = /** @type {Array<() => void>} */ ([]);
after(() => cleanups.forEach((c) => c()));

/** The body of the fenced block whose first line is `first`, that line included. @param {string} first */
function block(first) {
  const lines = TEXT.split('\n');
  const at = lines.findIndex((l) => l.trim() === first);
  assert.ok(at > 0 && /^\s*```/.test(lines[at - 1]), 'no block opening with ' + first);
  const end = lines.findIndex((l, i) => i > at && /^\s*```\s*$/.test(l));
  return lines.slice(at, end).join('\n');
}

const SCRIPT = () => {
  const raw = block('# autonomy-status: read');
  assert.equal(raw.split('<owner>/<repo>').length - 1, 3, 'the block names <owner>/<repo> in three places');
  const out = raw.split('<owner>/<repo>').join('acme/site');
  assert.ok(!/<[a-z-]+>/.test(out.replace(/\(\?<b>/g, '')), 'a placeholder is left unfilled');
  return out;
};

// The stubs log every call, then answer from files; GH_FAIL / GIT_FAIL name one call to fail (printing
// text on stdout first, as a failed gh can).
const GH = `#!/bin/sh
printf 'gh %s\\n' "$*" >> "$STUB_LOG"
case "$1 $2" in
  "api repos/acme/site/issues") k=issues ;;
  "api repos/acme/site/pulls") k=prs ;;
  *) echo "stub gh: unexpected $*" >&2; exit 1 ;;
esac
if [ "$GH_FAIL" = "$k" ]; then printf '%s\\n' '{"message":"Bad credentials"}'; exit 1; fi
a="$*"; p=\${a##* page=}; if [ -f "$STUB_DIR/$k.$p" ]; then cat "$STUB_DIR/$k.$p"; else echo '[]'; fi
`;
const GIT = `#!/bin/sh
printf 'git %s\\n' "$*" >> "$STUB_LOG"
case "$1" in
  ls-remote) k=remote ;;
  worktree) k=worktrees ;;
  *) echo "stub git: unexpected $*" >&2; exit 1 ;;
esac
if [ "$GIT_FAIL" = "$k" ]; then printf 'fatal: unable to access\\n'; exit 128; fi
cat "$STUB_DIR/$k"
`;

/**
 * @typedef {{ mode?: string | null, issues?: unknown, prs?: unknown, issuePages?: unknown[], prPages?: unknown[], remote?: string, worktrees?: string,
 *   ghFail?: string, gitFail?: string }} World
 * @param {World} world
 */
function run(world) {
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'phw-440-')));
  cleanups.push(() => fs.rmSync(dir, { recursive: true, force: true }));
  const bin = path.join(dir, 'bin');
  const stub = path.join(dir, 'stub');
  const repo = path.join(dir, 'repo');
  for (const d of [bin, stub, repo, path.join(repo, 'docs')]) fs.mkdirSync(d);
  fs.writeFileSync(path.join(bin, 'gh'), GH, { mode: 0o755 });
  fs.writeFileSync(path.join(bin, 'git'), GIT, { mode: 0o755 });
  if (world.mode !== null) fs.writeFileSync(path.join(repo, 'docs', 'loop-mode.md'), world.mode ?? '# The loop mode\n\nloop-mode: scrum\n~~loop-mode: kanban~~\n');
  // Each page is printed over several lines, which the block must not depend on.
  for (const [k, pages] of /** @type {Array<[string, unknown[]]>} */ ([['issues', world.issuePages ?? [world.issues ?? []]], ['prs', world.prPages ?? [world.prs ?? []]]])) {
    pages.forEach((p, i) => fs.writeFileSync(path.join(stub, `${k}.${i + 1}`), p === '' ? '' : JSON.stringify(p, null, 1)));
  }
  fs.writeFileSync(path.join(stub, 'remote'), world.remote ?? '');
  fs.writeFileSync(path.join(stub, 'worktrees'), world.worktrees ?? `worktree ${repo}\nHEAD ${'a'.repeat(40)}\nbranch refs/heads/main\n`);
  const log = path.join(dir, 'calls.log');
  const env = {
    PATH: bin + path.delimiter + (process.env.PATH || ''), HOME: dir, STUB_LOG: log, STUB_DIR: stub,
    GH_FAIL: world.ghFail || '', GIT_FAIL: world.gitFail || '',
  };
  const before = listing(repo);
  const p = spawnSync(/** @type {string} */ (SH), ['-c', SCRIPT()], { encoding: 'utf8', cwd: repo, env });
  return {
    status: p.status, stdout: p.stdout, stderr: p.stderr,
    calls: fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '', unchanged: before === listing(repo),
  };
}

/** Every path and content under `dir`. @param {string} dir @returns {string} */
function listing(dir) {
  return fs.readdirSync(dir, { withFileTypes: true, recursive: true })
    .map((e) => { const p = path.join(e.parentPath, e.name); return p + (e.isFile() ? '=' + fs.readFileSync(p, 'utf8') : '/'); })
    .sort().join('\n');
}

/** @param {number} number @param {string[]} labels @param {number | null} m @param {string} [state] @param {string | null} [reason] */
const issue = (number, labels, m, state = 'open', reason = null) => ({
  number, state, state_reason: reason, labels: labels.map((name) => ({ name })),
  milestone: m === null ? null : { number: m, title: `sprint-0${m}`, description: '', due_on: null },
});
/** @param {number} number @param {string} headRefName @param {boolean} isDraft @param {string} body */
const pr = (number, headRefName, isDraft, body) => ({ number, head: { ref: headRefName }, draft: isDraft, body });

const SOURCES = [
  'sources:',
  '[1] grep -m1 ^loop-mode: docs/loop-mode.md',
  '[2] gh api repos/acme/site/issues -X GET -f state=all -f per_page=100, every page',
  '[3] gh api repos/acme/site/pulls -X GET -f state=open -f per_page=100, every page',
  '[4] git ls-remote --heads origin',
  '[5] git worktree list --porcelain',
];

const WORLD = {
  issues: [
    issue(1, ['loop', 'ready', 'sp:3'], 7, 'closed', 'completed'),
    issue(2, ['loop', 'ready', 'sp:2'], 7, 'closed', 'not_planned'),
    issue(10, ['loop', 'ready', 'sp:1'], 7, 'closed', 'duplicate'),
    issue(11, ['loop', 'ready', 'sp:2'], 7, 'closed', null),
    issue(3, ['loop', 'ready', 'sp:5', 'blocked'], 7),
    issue(4, ['loop', 'ready', 'sp:1'], 7),
    issue(5, ['loop', 'ready', 'sp:2'], 7),
    issue(6, ['product', 'ready', 'sp:8'], 7),
    issue(7, ['loop', 'ready', 'sp:13'], 7),
    issue(8, ['product', 'ready', 'sp:3'], 7),
    issue(12, ['loop', 'ready'], 7),
    issue(13, ['loop', 'ready', 'sp:1', 'sp:2'], 7),
    // Lower milestones that are not active: an open ready item of another type, an open item not ready.
    issue(20, ['content', 'ready', 'sp:1'], 3),
    issue(21, ['product', 'sp:1'], 2),
    // A higher milestone with an eligible item, and an eligible item with no milestone.
    issue(30, ['loop', 'ready', 'sp:5'], 9),
    issue(31, ['loop', 'ready', 'sp:5'], null),
  ],
  prs: [
    pr(100, 'loop/1-done', false, 'Refs #1'), // closed wins
    pr(101, 'loop/3-blocked', false, 'Refs #3'), // blocked wins
    pr(102, 'fix-typo', false, 'Some text.\n\nRefs #4\n'),
    pr(103, 'loop/5-draft', true, 'Work in progress.'),
    pr(104, 'tidy', false, 'CLOSES: #8'),
    pr(105, 'loop/120-other', false, 'Refs #120, see #1 and Refs #1'), // names neither #12 nor #13
  ],
  remote: `${'b'.repeat(40)}\trefs/heads/main\n${'c'.repeat(40)}\trefs/heads/loop/6-pushed\n${'d'.repeat(40)}\trefs/heads/rc/next\n`,
  worktrees: `worktree /w/main\nHEAD ${'e'.repeat(40)}\nbranch refs/heads/main\n\nworktree /w/7\nHEAD ${'f'.repeat(40)}\nbranch refs/heads/product/7-local\n\nworktree /w/d\nHEAD ${'f'.repeat(40)}\ndetached\n`,
};

test('the status block: every item lands in one state, points delivered against the current committed total', { skip: NEED }, () => {
  const r = run(WORLD);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, [
    '/autonomy status: acme/site, iteration sprint-07 (milestone 7), loop mode scrum [1][2]',
    'merged: 1 item, 3 sp: #1 [2]',
    'in review: 2 items, 4 sp: #4 #8 [2][3]',
    'in build: 3 items, 23 sp: #5 #6 #7 [2][3][4][5]',
    'blocked: 1 item, 5 sp: #3 [2]',
    'not started: 2 items, 0 sp: #12 #13 [2][3][4][5]',
    'closed, not planned: 1 item, 2 sp: #2 [2]',
    'closed, duplicate: 1 item, 1 sp: #10 [2]',
    'closed, other reason: 1 item, 2 sp: #11 [2]',
    'delivered: 3 of 40 sp committed (the current sp:N total of the iteration) [2]',
    'no single sp:N label: 2 items: #12 #13 (counted as 0) [2]',
    ...SOURCES, '',
  ].join('\n'));
});

test('the status block: an empty state prints zero, and a CRLF loop-mode record still reads as scrum', { skip: NEED }, () => {
  const r = run({ mode: 'loop-mode: scrum\r\nloop-mode-since: 2026-11-20\r\n', issues: [issue(9, ['product', 'ready', 'sp:5'], 4)] });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, [
    '/autonomy status: acme/site, iteration sprint-04 (milestone 4), loop mode scrum [1][2]',
    'merged: 0 items, 0 sp [2]',
    'in review: 0 items, 0 sp [2][3]',
    'in build: 0 items, 0 sp [2][3][4][5]',
    'blocked: 0 items, 0 sp [2]',
    'not started: 1 item, 5 sp: #9 [2][3][4][5]',
    'closed, not planned: 0 items, 0 sp [2]',
    'closed, duplicate: 0 items, 0 sp [2]',
    'closed, other reason: 0 items, 0 sp [2]',
    'delivered: 0 of 5 sp committed (the current sp:N total of the iteration) [2]',
    ...SOURCES, '',
  ].join('\n'));
});

test('the status block: no eligible item carries a milestone, so there is no active iteration', { skip: NEED }, () => {
  const r = run({ issues: [issue(31, ['loop', 'ready', 'sp:5'], null), issue(1, ['loop', 'ready', 'sp:1'], 2, 'closed', 'completed')] });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, [
    '/autonomy status: acme/site, loop mode scrum [1]',
    'no active iteration: no open issue labelled ready and product or loop carries a milestone [2]',
    SOURCES[0], SOURCES[1], SOURCES[2], '',
  ].join('\n'));
});

test('the status block: kanban has no committed figure', { skip: NEED }, () => {
  const r = run({ ...WORLD, mode: 'loop-mode: kanban\n' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, [
    '/autonomy status: acme/site, loop mode kanban [1]',
    'no committed figure: in kanban an iteration is a label and commits nothing [1]',
    SOURCES[0], SOURCES[1], '',
  ].join('\n'));
});

test('the status block: an unrecognised or missing loop mode is refused by name', { skip: NEED }, () => {
  const bad = run({ ...WORLD, mode: 'loop-mode: waterfall\n' });
  assert.notEqual(bad.status, 0);
  assert.equal(bad.stdout, '');
  assert.match(bad.stderr, /autonomy status: unrecognised loop mode "waterfall": \[1\] grep/);
  for (const mode of [null, '# no declaration here\n~~loop-mode: scrum~~\n']) {
    const r = run({ ...WORLD, mode });
    assert.notEqual(r.status, 0, String(mode));
    assert.equal(r.stdout, '', String(mode));
    assert.match(r.stderr, /autonomy status: the read failed: \[1\] grep -m1/, String(mode));
  }
});

test('the status block: a failed read exits non-zero, prints nothing and names the read', { skip: NEED }, () => {
  /** @type {Array<[string, string, string]>} */
  const cases = [['gh', 'issues', '[2] gh api repos/acme/site/issues'], ['gh', 'prs', '[3] gh api repos/acme/site/pulls'], ['git', 'remote', '[4] git ls-remote'],
    ['git', 'worktrees', '[5] git worktree list']];
  for (const [tool, k, source] of cases) for (const mode of ['loop-mode: scrum\n', 'loop-mode: kanban\n']) {
    const fail = tool + ':' + k + ' ' + mode.trim();
    const r = run({ ...WORLD, mode, ...(tool === 'gh' ? { ghFail: k } : { gitFail: k }) });
    assert.notEqual(r.status, 0, fail);
    assert.equal(r.stdout, '', fail);
    assert.ok(r.stderr.includes('autonomy status: the read failed: ' + source), fail + ': ' + r.stderr);
  }
});

test('the status block: every page is read, a pull request in the issues list is not an item, and an answer that is not a list is refused', { skip: NEED }, () => {
  /** @type {Array<{ world: World, source: string }>} */
  const cases = [{ world: { issuePages: [{ message: 'Moved' }] }, source: '[2] gh api' }, { world: { issuePages: [''] }, source: '[2] gh api' },
    { world: { issuePages: [Array.from({ length: 100 }, (_, i) => issue(i + 1, ['loop', 'ready', 'sp:1'], 1)), { message: 'Moved' }] }, source: '[2] gh api' },
    { world: { ...WORLD, prPages: [[{ message: 'Moved' }]] }, source: '[3] gh api' },
    { world: { ...WORLD, prPages: [{ message: 'Moved' }], mode: 'loop-mode: kanban\n' }, source: '[3] gh api' }];
  for (const { world, source } of cases) {
    const r = run(world);
    assert.notEqual(r.status, 0, source);
    assert.equal(r.stdout, '', source);
    assert.ok(r.stderr.includes('autonomy status: the read is not one complete list: ' + source), r.stderr);
  }
  const many = Array.from({ length: 150 }, (_, i) => issue(i + 1, ['loop', 'ready', 'sp:1'], 1));
  const mixed = { ...issue(900, ['loop', 'ready', 'sp:8'], 1), pull_request: { url: 'x' } };
  const r = run({ issuePages: [many.slice(0, 100), [...many.slice(100), mixed]], prPages: [Array.from({ length: 100 }, (_, i) => pr(1000 + i, 'x/none', false, '')), [pr(5, 'loop/150-last', false, '')]] });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^not started: 149 items, 149 sp: #1 #2 /m);
  assert.match(r.stdout, /^in review: 1 item, 1 sp: #150 /m);
  assert.ok(!r.stdout.includes('#900'), 'a pull request was counted as an item');
});

test('the status block writes nothing: only the five reads run, and the checkout is unchanged', { skip: NEED }, () => {
  const r = run(WORLD);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.calls, [
    'gh api repos/acme/site/issues -X GET -f state=all -f per_page=100 -f page=1',
    'gh api repos/acme/site/pulls -X GET -f state=open -f per_page=100 -f page=1',
    'git ls-remote --heads origin',
    'git worktree list --porcelain', '',
  ].join('\n'));
  assert.ok(r.unchanged, 'the block changed a file in the checkout');
  // Every source the screen cites is a command the block ran (the grep is not stubbed, so not logged).
  for (const line of SOURCES.slice(2)) assert.ok(r.calls.includes(line.replace(/^\[\d\] /, '').replace(', every page', ' -f page=1')), line);
  assert.ok(block('# autonomy-status: read').includes(SOURCES[1].replace('[1] ', '')), 'the grep source is not the block\'s own grep');
});

test('status is a mode of the table, and it reports no mode', () => {
  assert.match(TEXT, /^argument-hint: "on \[repo\] \| off \[repo\] \| status \[repo\] \|/m);
  assert.match(TEXT, /^\| `status` \| prints the active iteration's items by state/m);
  assert.match(TEXT, /^# Mode: `status`$/m);
  assert.ok(TEXT.includes('does not say whether autonomy is on: nothing records that.'));
});
