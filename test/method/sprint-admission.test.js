// Sprint admission (#532, ADR-0056): an Issue filed while a sprint runs is offered to the owner, never
// admitted automatically. Session check 10 of agents-configuration publishes the candidate block; this
// suite runs it, read out of SKILL.md, under sh and jq with a stub gh on PATH that serves a synthetic
// issue list (no network, no real gh). The block calls `gh issue list` only, never `gh api`: the sprint's
// start is the `- sprint-planning <date>` line /sprint-planning writes under `## Rites ran` in the
// milestone description, which the issue list's milestone object carries. Every value is synthetic.
//
// Mutation calibration (#532, one time, on the worktree: each mutation applied to the SOURCE block, the
// suite run red, the source restored, the suite run green again; nothing re-runs them):
//   1. `select(.createdAt[0:10] >= $start)` dropped (an Issue filed before the sprint is offered)
//   2. the `rite-output:` exclusion dropped (rite output is offered)
//   3. the authorAssociation filter dropped (a drive-by comment declines for the owner)
//   4. `| last` -> `| first` (an older answer wins over the newest)
//   5. the deferred clause's `sp:` limb dropped (a deferred Issue with no estimate is offered again)
//   6. the kanban guard dropped (kanban reaches the tracker)
//   7. `min_by(.number)` -> `max_by(.number)` (the newest milestone is taken for the active one)
//   8. the `gh-ok` sentinel check dropped (a failed read prints a no-candidate line)
//   9. `select(.t == $m.title)` dropped (an answer for another sprint counts for this one)
//  10. method/commands/new-issue.md: the "No answer is never an admission" sentence removed
//  11. `>= $start` -> `> $start` (an Issue filed on the planning day is lost)
//  12. the `## Rites ran` section end dropped (a planning line under a later heading moves the start)
//  13. the no-planning-line error -> a no-candidate line (an unknown start reads as nothing to offer)
//  14. a `gh api` call put back in the block (the block must stay gh-api-free)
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

const RAW = () => block(read('method/skills/agents-configuration/SKILL.md'), '# sprint-admission: candidates');
const BLOCK = () => RAW().split('<owner>/<repo>').join('acme/site');

// The stub answers `gh issue list` only; any other call, `gh api` included, fails loudly.
const STUB = `#!/bin/sh
printf '%s\\n' "$*" >> "$GH_LOG"
if [ -n "$GH_EXIT" ]; then printf '%s' "$GH_FAIL_TEXT"; exit "$GH_EXIT"; fi
case "$1 $2" in
  "issue list") cat "$GH_ISSUES" ;;
  *) echo "stub gh: unexpected $*" >&2; exit 1 ;;
esac
`;

const RECORD_SCRUM = '# The loop mode of record\n\nloop-mode: scrum\n~~loop-mode: kanban~~\nloop-mode-repos: acme/other acme/site\n';

/**
 * @param {{ record?: string, issues?: unknown[], exit?: string, failText?: string }} world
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
  const env = {
    PATH: bin + path.delimiter + (process.env.PATH || ''), HOME: dir, GH_LOG: path.join(dir, 'gh.log'),
    GH_ISSUES: path.join(dir, 'issues.json'),
    ...(world.exit ? { GH_EXIT: world.exit, GH_FAIL_TEXT: world.failText || '' } : {}),
  };
  const p = spawnSync(/** @type {string} */ (SH), ['-c', BLOCK()], { encoding: 'utf8', cwd: dir, env });
  const log = fs.existsSync(env.GH_LOG) ? fs.readFileSync(env.GH_LOG, 'utf8') : '';
  return { status: p.status, stdout: p.stdout, stderr: p.stderr, log };
}

// Milestone objects as `gh issue list --json milestone` returns them: number, title, description, dueOn.
const SPRINT = {
  number: 2, title: 'sprint 02', dueOn: null,
  // CRLF, as a description edited in the browser can carry; a later planning line under another heading.
  description: ['Ranked body: #10.', '', '## Rites ran', '- sprint-review 2026-11-19 https://github.com/acme/site/blob/a/r.md',
    '- sprint-planning 2026-11-20 https://github.com/acme/site/blob/b/p.md', '', '## Notes',
    '- sprint-planning 2026-11-23 https://github.com/acme/site/blob/c/p.md'].join('\r\n'),
};
const LATER = {
  number: 3, title: 'sprint 03', dueOn: null,
  description: '## Rites ran\n- sprint-planning 2026-11-25 https://github.com/acme/site/blob/d/p.md',
};
/** @param {...string} names */
const labels = (...names) => names.map((name) => ({ name }));
/** @param {string} body @param {string} [who] */
const c = (body, who = 'OWNER') => ({ body, authorAssociation: who });
/** @param {number} number @param {string} createdAt @param {{ m?: unknown, l?: string[], body?: string, comments?: unknown[] }} [o] */
const issue = (number, createdAt, o = {}) => ({
  number, title: 'issue ' + number, createdAt, labels: labels(...(o.l || [])),
  milestone: o.m || null, body: o.body ?? 'A body.', comments: o.comments || [],
});
const AFTER = '2026-11-21T09:00:00Z';

test('scrum: the candidates are exactly the unanswered or ready-deferred Issues filed since planning', { skip: NEED }, () => {
  const issues = [
    issue(11, '2026-11-02T00:00:00Z', { m: LATER, l: ['loop', 'ready'] }), // a later sprint, also held
    issue(10, '2026-11-01T00:00:00Z', { m: SPRINT, l: ['loop', 'ready'] }), // a pool item: sprint 02 is active
    issue(20, AFTER), // candidate: no answer
    issue(21, '2026-11-19T23:59:59Z'), // filed the day before planning
    issue(22, AFTER, { body: 'Proposal.\r\nrite-output: /sprint-planning sprint 03\r\n' }), // rite output
    issue(23, AFTER, { comments: [c('sprint-admission: declined sprint 02 2026-11-21')] }),
    issue(24, AFTER, { l: ['ready', 'sp:3'], comments: [c('sprint-admission: deferred sprint 02 2026-11-21')] }), // candidate again
    issue(25, AFTER, { l: ['ready'], comments: [c('sprint-admission: deferred sprint 02 2026-11-21')] }), // no estimate yet
    issue(26, AFTER, { comments: [c('sprint-admission: declined sprint 02 2026-11-21', 'NONE')] }), // candidate: drive-by
    issue(27, AFTER, { comments: [c('sprint-admission: declined sprint 01 2026-11-01')] }), // candidate: other sprint
    issue(28, AFTER, { l: ['ready', 'sp:2'], comments: [c('sprint-admission: deferred sprint 02 2026-11-21'), c('sprint-admission: declined sprint 02 2026-11-22')] }),
    issue(29, AFTER, { l: ['ready', 'sp:2'], comments: [c('Thanks.\nsprint-admission: declined sprint 02 2026-11-21'), c('sprint-admission: deferred sprint 02 2026-11-22')] }), // candidate
    issue(30, '2026-11-20T00:00:01Z'), // filed on the planning day: offered (the anchor is a day)
  ];
  const r = run({ record: RECORD_SCRUM, issues });
  assert.equal(r.status, 0, r.stderr);
  const got = r.stdout.trim().split('\n').map((l) => l.split(' ')[0]);
  assert.deepEqual(got, ['#20', '#24', '#26', '#27', '#29', '#30']);
  assert.match(r.stdout, /^#24 issue 24 \(filed 2026-11-21T09:00:00Z; sprint 02 planned 2026-11-20; last answer deferred\)$/m);
  assert.match(r.stdout, /^#20 issue 20 .*; last answer none\)$/m);
  assert.equal(r.log, 'issue list --repo acme/site --state open --limit 200 --json number,title,createdAt,labels,milestone,body,comments\n');
});

test('the block makes no gh api call', () => {
  assert.doesNotMatch(RAW(), /\bgh\s+api\b/);
});

test('scrum: a sprint with no planning line is not read, loudly, and offers nothing', { skip: NEED }, () => {
  const bare = { number: 2, title: 'sprint 02', dueOn: null, description: 'Ranked body: #10.\n## Notes\n- sprint-planning 2026-11-20 https://x/p' };
  const issues = [issue(10, '2026-11-01T00:00:00Z', { m: bare, l: ['loop', 'ready'] }), issue(20, AFTER)];
  const r = run({ record: RECORD_SCRUM, issues });
  assert.notEqual(r.status, 0);
  assert.equal(r.stdout, '');
  assert.match(r.stderr, /sprint admission: not read: sprint 02 carries no sprint-planning line under ## Rites ran/);
});

test('scrum: no active milestone, and no candidate, are each said as such', { skip: NEED }, () => {
  let r = run({ record: RECORD_SCRUM, issues: [issue(20, AFTER), issue(9, '2026-11-01T00:00:00Z', { m: SPRINT, l: ['loop'] })] });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, 'sprint admission: no active milestone; no candidate is offered\n');
  r = run({ record: RECORD_SCRUM, issues: [issue(10, '2026-11-01T00:00:00Z', { m: SPRINT, l: ['product', 'ready'] })] });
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
