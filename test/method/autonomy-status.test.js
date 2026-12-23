// /autonomy status (#440, PRD blueprint import concepts section 3.5): a read-only screen of the active
// iteration. The method carries it as one shell + jq block in method/skills/autonomy/SKILL.md; this suite runs
// that block, read out of the command file, under sh and jq with a stub gh and a stub git first on PATH
// (no network, no real gh, no real repository). Every value is synthetic.
//
// Mutation calibration (#440, one time, on the worktree: each mutation applied to the SOURCE block in
// autonomy.md, the suite run red, the source restored, the suite run green again; nothing re-runs them):
//   1. `.stateReason == "COMPLETED" then "merged"` -> `.state == "CLOSED" then "merged"` (every close reads as merged)
//   2. the `blocked` branch moved below the pull-request branches (a blocked item with a PR reads in review)
//   3. `(.isDraft | not)` dropped from the in-review branch (a draft reads in review)
//   4. `any($b[]; names($n))` dropped (a pushed or worktree branch reads not started)
//   5. `(-|$)` -> `` in names (branch loop/120-x is read as naming #12)
//   6. `#\($n)\\b` -> `#\($n)` in refs (a body naming #120 is read as naming #12)
//   7. the `ready` limb dropped from the active-iteration derivation (milestone 3 becomes active)
//   8. `| min` -> `| max` (milestone 9 becomes active)
//   9. `if length == 1` -> `if length >= 1` in sp (two sp labels count their first value)
//  10. `>= $limit` -> `> $limit` (a list as long as its limit reads as complete)
//  11. `&& echo '@@ok:issues'` -> `; echo '@@ok:issues'` (a failed issue read reads as an empty answer)
//  12. `gsub("[\r ]"; "")` dropped (a CRLF loop-mode record is refused)
//  13. the kanban branch dropped (kanban is refused as unrecognised)
//  14. the sentinel checks and the list() limit refusals moved back inside the scrum branch (a failed or
//      limit-sized read in kanban prints the kanban screen and exits 0; two tests red)
//  15. `DUPLICATE` -> `closed, not planned` (a duplicate is reported as not planned)
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { which } from '../helpers/home.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
// Read with LF line ends: the Windows runners check out with core.autocrlf=true.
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
  "issue list") k=issues ;;
  "pr list") k=prs ;;
  *) echo "stub gh: unexpected $*" >&2; exit 1 ;;
esac
if [ "$GH_FAIL" = "$k" ]; then printf '%s\\n' '{"message":"Bad credentials"}'; exit 1; fi
cat "$STUB_DIR/$k"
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
 * @typedef {{ mode?: string | null, issues?: unknown, prs?: unknown, remote?: string, worktrees?: string,
 *   ghFail?: string, gitFail?: string }} World
 * @param {World} world
 */
function run(world) {
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'mhw-440-')));
  cleanups.push(() => fs.rmSync(dir, { recursive: true, force: true }));
  const bin = path.join(dir, 'bin');
  const stub = path.join(dir, 'stub');
  const repo = path.join(dir, 'repo');
  for (const d of [bin, stub, repo, path.join(repo, 'docs')]) fs.mkdirSync(d);
  fs.writeFileSync(path.join(bin, 'gh'), GH, { mode: 0o755 });
  fs.writeFileSync(path.join(bin, 'git'), GIT, { mode: 0o755 });
  if (world.mode !== null) fs.writeFileSync(path.join(repo, 'docs', 'loop-mode.md'), world.mode ?? '# The loop mode\n\nloop-mode: scrum\n~~loop-mode: kanban~~\n');
  fs.writeFileSync(path.join(stub, 'issues'), JSON.stringify(world.issues ?? []) + '\n');
  fs.writeFileSync(path.join(stub, 'prs'), JSON.stringify(world.prs ?? []) + '\n');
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

/** @param {number} number @param {string[]} labels @param {number | null} m @param {string} [state] @param {string} [reason] */
const issue = (number, labels, m, state = 'OPEN', reason = '') => ({
  number, state, stateReason: reason, labels: labels.map((name) => ({ name })),
  milestone: m === null ? null : { number: m, title: `sprint-0${m}`, description: '', dueOn: null },
});
/** @param {number} number @param {string} headRefName @param {boolean} isDraft @param {string} body */
const pr = (number, headRefName, isDraft, body) => ({ number, headRefName, isDraft, body });

const SOURCES = [
  'sources:',
  '[1] grep -m1 "^loop-mode: " docs/loop-mode.md',
  '[2] gh issue list --repo acme/site --state all --limit 2000 --json number,state,stateReason,labels,milestone',
  '[3] gh pr list --repo acme/site --state open --limit 1000 --json number,headRefName,isDraft,body',
  '[4] git ls-remote --heads origin',
  '[5] git worktree list --porcelain',
];

const WORLD = {
  issues: [
    issue(1, ['loop', 'ready', 'sp:3'], 7, 'CLOSED', 'COMPLETED'),
    issue(2, ['loop', 'ready', 'sp:2'], 7, 'CLOSED', 'NOT_PLANNED'),
    issue(10, ['loop', 'ready', 'sp:1'], 7, 'CLOSED', 'DUPLICATE'),
    issue(11, ['loop', 'ready', 'sp:2'], 7, 'CLOSED', ''),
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
  const r = run({ issues: [issue(31, ['loop', 'ready', 'sp:5'], null), issue(1, ['loop', 'ready', 'sp:1'], 2, 'CLOSED', 'COMPLETED')] });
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
  const cases = [['gh', 'issues', '[2] gh issue list'], ['gh', 'prs', '[3] gh pr list'], ['git', 'remote', '[4] git ls-remote'],
    ['git', 'worktrees', '[5] git worktree list']];
  for (const [tool, k, source] of cases) for (const mode of ['loop-mode: scrum\n', 'loop-mode: kanban\n']) {
    const fail = tool + ':' + k + ' ' + mode.trim();
    const r = run({ ...WORLD, mode, ...(tool === 'gh' ? { ghFail: k } : { gitFail: k }) });
    assert.notEqual(r.status, 0, fail);
    assert.equal(r.stdout, '', fail);
    assert.ok(r.stderr.includes('autonomy status: the read failed: ' + source), fail + ': ' + r.stderr);
  }
});

test('the status block: a list as long as its limit, or not a list, is refused as incomplete', { skip: NEED }, () => {
  const many = Array.from({ length: 2000 }, (_, i) => issue(i + 1, ['loop', 'ready', 'sp:1'], 1));
  const prs = Array.from({ length: 1000 }, (_, i) => pr(i + 1, 'x', false, ''));
  /** @type {Array<{ world: World, source: string }>} */
  const cases = [{ world: { issues: many }, source: '[2] gh issue list' }, { world: { issues: { message: 'Moved' } }, source: '[2] gh issue list' },
    { world: { ...WORLD, prs }, source: '[3] gh pr list' },
    { world: { issues: many, mode: 'loop-mode: kanban\n' }, source: '[2] gh issue list' },
    { world: { ...WORLD, prs, mode: 'loop-mode: kanban\n' }, source: '[3] gh pr list' }];
  for (const { world, source } of cases) {
    const r = run(world);
    assert.notEqual(r.status, 0, source);
    assert.equal(r.stdout, '', source);
    assert.ok(r.stderr.includes('autonomy status: the read is not one complete list: ' + source), r.stderr);
  }
  // The control: one fewer than the limit is read.
  const r = run({ issues: many.slice(0, 1999) });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^not started: 1999 items, 1999 sp: #1 #2 /m);
});

test('the status block writes nothing: only the five reads run, and the checkout is unchanged', { skip: NEED }, () => {
  const r = run(WORLD);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.calls, [
    'gh issue list --repo acme/site --state all --limit 2000 --json number,state,stateReason,labels,milestone',
    'gh pr list --repo acme/site --state open --limit 1000 --json number,headRefName,isDraft,body',
    'git ls-remote --heads origin',
    'git worktree list --porcelain', '',
  ].join('\n'));
  assert.ok(r.unchanged, 'the block changed a file in the checkout');
  // Every source the screen cites is a command the block ran (the grep is not stubbed, so not logged).
  for (const line of SOURCES.slice(2)) assert.ok(r.calls.includes(line.replace(/^\[\d\] /, '')), line);
  assert.ok(block('# autonomy-status: read').includes(SOURCES[1].replace('[1] ', '')), 'the grep source is not the block\'s own grep');
});

test('autonomy.md: status is a mode, and the refusal of status is struck, not deleted', () => {
  assert.match(TEXT, /^argument-hint: "on \[repo\] \| off \[repo\] \| status \[repo\] \|/m);
  assert.match(TEXT, /^\| `status` \| prints the active iteration's items by state/m);
  assert.match(TEXT, /^# Mode: `status`$/m);
  const live = TEXT.replace(/~~[\s\S]*?~~/g, '');
  assert.ok(TEXT.includes('**The set is closed at two.**'), 'the refusal was deleted rather than struck');
  assert.ok(!live.includes('The set is closed at two'), 'the refusal of status still stands outside a strike');
  assert.match(live, /\*\*Struck 2026-12-05 \(#440/);
});
