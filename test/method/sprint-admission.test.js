// Sprint admission (#532, ADR-0055): an Issue filed while a sprint runs is offered to the owner, never
// admitted automatically. Session check 10 of agents-configuration publishes the candidate block; this
// suite runs it, read out of SKILL.md, under sh and jq with a stub gh on PATH that serves a synthetic
// issue list and synthetic milestones (no network, no real gh). Every value is synthetic.
//
// Mutation calibration (#532, one time, on the worktree: each mutation applied to the SOURCE block, the
// suite run red, the source restored, the suite run green again; nothing re-runs them):
//   1. `select(.createdAt > $m.created_at)` dropped (an Issue filed before the sprint is offered)
//   2. the `rite-output:` exclusion dropped (rite output is offered)
//   3. the authorAssociation filter dropped (a drive-by comment declines for the owner)
//   4. `| last` -> `| first` (an older answer wins over the newest)
//   5. the deferred clause's `sp:` limb dropped (a deferred Issue with no estimate is offered again)
//   6. the kanban guard dropped (kanban reaches the tracker)
//   7. `min_by(.number)` -> `max_by(.number)` (the newest open milestone is taken for the active one)
//   8. the `gh-ok` sentinel check dropped (a failed read prints a no-candidate line)
//   9. `select(.t == $m.title)` dropped (an answer for another sprint counts for this one)
//  10. method/commands/new-issue.md: the "No answer is never an admission" sentence removed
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
/** @param {string} rel */
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
const JQ = which('jq');
const SH = process.platform === 'win32' ? null : which('sh');
const NEED = !JQ || !SH ? 'needs sh and jq on PATH (POSIX)' : false;
const cleanups = /** @type {Array<() => void>} */ ([]);
after(() => cleanups.forEach((c) => c()));

/** The body of the fenced block in `text` whose first line is `first`, that line included. @param {string} text @param {string} first */
function block(text, first) {
  const lines = text.split('\n');
  const at = lines.findIndex((l) => l.trim() === first);
  assert.ok(at > 0 && /^\s*```/.test(lines[at - 1]), 'no block opening with ' + first);
  const indent = /** @type {RegExpMatchArray} */ (lines[at].match(/^\s*/))[0].length;
  const end = lines.findIndex((l, i) => i > at && /^\s*```\s*$/.test(l));
  return lines.slice(at, end).map((l) => l.slice(indent)).join('\n');
}

const BLOCK = () => block(read('method/skills/agents-configuration/SKILL.md'), '# sprint-admission: candidates')
  .split('<owner>/<repo>').join('acme/site');

const STUB = `#!/bin/sh
printf '%s\\n' "$*" >> "$GH_LOG"
if [ -n "$GH_EXIT" ]; then printf '%s' "$GH_FAIL_TEXT"; exit "$GH_EXIT"; fi
case "$1 $2" in
  "issue list") cat "$GH_ISSUES" ;;
  "api repos/acme/site/milestones") cat "$GH_MS"; if [ -n "$GH_MS_EXIT" ]; then exit "$GH_MS_EXIT"; fi ;;
  *) echo "stub gh: unexpected $*" >&2; exit 1 ;;
esac
`;

const RECORD_SCRUM = '# The loop mode of record\n\nloop-mode: scrum\n~~loop-mode: kanban~~\nloop-mode-repos: acme/other acme/site\n';

/**
 * @param {{ record?: string, issues?: unknown[], ms?: unknown[][], exit?: string, failText?: string, msExit?: string }} world
 */
function run(world) {
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'mhw-532-')));
  cleanups.push(() => fs.rmSync(dir, { recursive: true, force: true }));
  const bin = path.join(dir, 'bin');
  fs.mkdirSync(bin);
  fs.mkdirSync(path.join(dir, 'docs'));
  fs.writeFileSync(path.join(bin, 'gh'), STUB, { mode: 0o755 });
  if (world.record !== undefined) fs.writeFileSync(path.join(dir, 'docs', 'loop-mode.md'), world.record);
  fs.writeFileSync(path.join(dir, 'issues.json'), JSON.stringify(world.issues ?? []) + '\n');
  fs.writeFileSync(path.join(dir, 'ms.json'), (world.ms ?? [[]]).map((p) => JSON.stringify(p)).join('\n') + '\n');
  const env = {
    PATH: bin + path.delimiter + (process.env.PATH || ''), HOME: dir, GH_LOG: path.join(dir, 'gh.log'),
    GH_ISSUES: path.join(dir, 'issues.json'), GH_MS: path.join(dir, 'ms.json'),
    ...(world.exit ? { GH_EXIT: world.exit, GH_FAIL_TEXT: world.failText || '' } : {}),
    ...(world.msExit ? { GH_MS_EXIT: world.msExit } : {}),
  };
  const p = spawnSync(/** @type {string} */ (SH), ['-c', BLOCK()], { encoding: 'utf8', cwd: dir, env });
  const log = fs.existsSync(env.GH_LOG) ? fs.readFileSync(env.GH_LOG, 'utf8') : '';
  return { status: p.status, stdout: p.stdout, stderr: p.stderr, log };
}

const SPRINT = { number: 2, title: 'sprint 02', state: 'open', created_at: '2026-11-20T10:00:00Z' };
const LATER = { number: 3, title: 'sprint 03', state: 'open', created_at: '2026-11-25T10:00:00Z' };
/** @param {...string} names */
const labels = (...names) => names.map((name) => ({ name }));
/** @param {string} body @param {string} [who] */
const c = (body, who = 'OWNER') => ({ body, authorAssociation: who });
/** @param {number} number @param {string} createdAt @param {{ m?: number, l?: string[], body?: string, comments?: unknown[] }} [o] */
const issue = (number, createdAt, o = {}) => ({
  number, title: 'issue ' + number, createdAt, labels: labels(...(o.l || [])),
  milestone: o.m ? { number: o.m, title: o.m === 2 ? SPRINT.title : LATER.title } : null,
  body: o.body ?? 'A body.', comments: o.comments || [],
});
const AFTER = '2026-11-21T09:00:00Z';

test('scrum: the candidates are exactly the unanswered or ready-deferred Issues filed after the sprint', { skip: NEED }, () => {
  const issues = [
    issue(10, '2026-11-01T00:00:00Z', { m: 2, l: ['loop', 'ready'] }), // a pool item: makes sprint 02 active
    issue(11, '2026-11-02T00:00:00Z', { m: 3, l: ['loop', 'ready'] }), // a later sprint, also held
    issue(20, AFTER), // candidate: no answer
    issue(21, '2026-11-19T00:00:00Z'), // filed before the sprint
    issue(22, AFTER, { body: 'Proposal.\r\nrite-output: /sprint-planning sprint 03\r\n' }), // rite output
    issue(23, AFTER, { comments: [c('sprint-admission: declined sprint 02 2026-11-21')] }),
    issue(24, AFTER, { l: ['ready', 'sp:3'], comments: [c('sprint-admission: deferred sprint 02 2026-11-21')] }), // candidate again
    issue(25, AFTER, { l: ['ready'], comments: [c('sprint-admission: deferred sprint 02 2026-11-21')] }), // no estimate yet
    issue(26, AFTER, { comments: [c('sprint-admission: declined sprint 02 2026-11-21', 'NONE')] }), // candidate: drive-by
    issue(27, AFTER, { comments: [c('sprint-admission: declined sprint 01 2026-11-01')] }), // candidate: other sprint
    issue(28, AFTER, { l: ['ready', 'sp:2'], comments: [c('sprint-admission: deferred sprint 02 2026-11-21'), c('sprint-admission: declined sprint 02 2026-11-22')] }),
    issue(29, AFTER, { l: ['ready', 'sp:2'], comments: [c('Thanks.\nsprint-admission: declined sprint 02 2026-11-21'), c('sprint-admission: deferred sprint 02 2026-11-22')] }), // candidate
    issue(30, SPRINT.created_at), // filed at the same second: not after
  ];
  // The active milestone (the oldest open one holding an item) sits on the second page.
  const r = run({ record: RECORD_SCRUM, issues, ms: [[LATER], [SPRINT]] });
  assert.equal(r.status, 0, r.stderr);
  const got = r.stdout.trim().split('\n').map((l) => l.split(' ')[0]);
  assert.deepEqual(got, ['#20', '#24', '#26', '#27', '#29']);
  assert.match(r.stdout, /^#24 issue 24 \(filed 2026-11-21T09:00:00Z; sprint 02 created 2026-11-20T10:00:00Z; last answer deferred\)$/m);
  assert.match(r.stdout, /^#20 issue 20 .*; last answer none\)$/m);
  assert.match(r.log, /^issue list --repo acme\/site --state open --limit 200 --json number,title,createdAt,labels,milestone,body,comments$/m);
  assert.match(r.log, /^api repos\/acme\/site\/milestones -X GET -f state=open -f per_page=100 --paginate$/m);
});

test('scrum: an item held only by a closed milestone gives no active sprint', { skip: NEED }, () => {
  const issues = [issue(10, '2026-11-01T00:00:00Z', { m: 2, l: ['loop', 'ready'] }), issue(20, AFTER)];
  const r = run({ record: RECORD_SCRUM, issues, ms: [[{ ...SPRINT, state: 'closed' }]] });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, 'sprint admission: no active open milestone; no candidate is offered\n');
});

test('scrum: no candidate is said as such, naming the sprint', { skip: NEED }, () => {
  const r = run({ record: RECORD_SCRUM, issues: [issue(10, '2026-11-01T00:00:00Z', { m: 2, l: ['product', 'ready'] })], ms: [[SPRINT]] });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, 'sprint admission: no candidate for sprint 02\n');
});

test('kanban: no tracker call, no candidate', { skip: NEED }, () => {
  const r = run({ record: 'loop-mode: kanban\n~~loop-mode: scrum~~\nloop-mode-repos: acme/site\n', issues: [issue(20, AFTER)] });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, 'sprint admission: loop-mode is kanban; no candidate is offered\n');
  assert.equal(r.log, '');
});

test('a missing or unrecognised mode is refused by name, with no tracker call', { skip: NEED }, () => {
  for (const record of ['loop-mode-repos: acme/site\n', 'loop-mode: lean\nloop-mode-repos: acme/site\n']) {
    const r = run({ record });
    assert.equal(r.status, 1);
    assert.equal(r.stdout, '');
    assert.match(r.stderr, /loop-mode is missing or unrecognised; refused/);
    assert.equal(r.log, '');
  }
});

test('a repository outside loop-mode-repos is not offered anything', { skip: NEED }, () => {
  const r = run({ record: 'loop-mode: scrum\nloop-mode-repos: acme/site-two\n' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, 'sprint admission: acme/site is not in loop-mode-repos; no candidate is offered\n');
  assert.equal(r.log, '');
});

test('a failed read exits non-zero and never reads as no candidate', { skip: NEED }, () => {
  for (const failText of ['{"message":"Not Found"}', '', '[]\n']) {
    const r = run({ record: RECORD_SCRUM, exit: '1', failText });
    assert.notEqual(r.status, 0, 'failure text: ' + failText);
    assert.equal(r.stdout, '', 'failure text: ' + failText);
  }
});

test('a milestone read failing after a good page exits non-zero, though the issue list was read', { skip: NEED }, () => {
  // gh printed two good milestone pages, then failed: without the sentinel the pages read as complete.
  const issues = [issue(10, '2026-11-01T00:00:00Z', { m: 2, l: ['loop', 'ready'] }), issue(20, AFTER)];
  const r = run({ record: RECORD_SCRUM, issues, ms: [[LATER], [SPRINT]], msExit: '1' });
  assert.notEqual(r.status, 0);
  assert.equal(r.stdout, '');
  assert.match(r.stderr, /sprint admission: a tracker read failed/);
});

test('new-issue states the rule: owner-confirmed, three options, no answer admits nothing', () => {
  const text = read('method/commands/new-issue.md');
  const at = text.indexOf('#### Sprint admission');
  assert.ok(at > 0, 'no Sprint admission section');
  const s = text.slice(at, text.indexOf('\n## ', at));
  // #365's quote is kept.
  assert.ok(text.includes('itens nao podem ser criados dentro do sprint automaticamente sem verificacao HITL.'));
  assert.match(s, /\*\*No answer is never an admission\.\*\*/);
  assert.match(s, /No answer, no picker, a subagent context or a headless run admits\s+nothing/);
  for (const o of ['Admit to <milestone title> (Recommended)', 'Keep for the next planning', 'Decide when it is ready']) {
    assert.ok(s.includes('`' + o + '`'), 'option missing: ' + o);
  }
  assert.ok(s.includes('sprint-admission: admitted|declined|deferred <milestone title> <YYYY-MM-DD>'));
  const stem = /** @type {RegExpMatchArray} */ (s.match(/\*\*Stem:\*\* `([^`]+)`/));
  assert.ok(stem && stem[1].length <= 280, 'stem missing or over 280 characters');
});
