// Sprint admission (#532, ADR-0056): an Issue filed while a sprint runs is offered to the owner, never
// admitted automatically. `github-milestones` publishes the candidate block; this
// suite runs it, read out of SKILL.md, under sh and jq with a stub gh on PATH that serves a synthetic
// issue list (no network, no real gh). The block reads the issues and each candidate's comments through REST: the sprint's
// start is the `- sprint-planning <date>` line /sprint-planning writes under `## Rites ran` in the
// milestone description, which each Issue's milestone object carries. Every value is synthetic.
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
//  10. method/skills/new-issue/SKILL.md: the "No answer is never an admission" sentence removed
//  11. `>= $start` -> `> $start` (an Issue filed on the planning day is lost)
//  12. the `## Rites ran` section end dropped (a planning line under a later heading moves the start)
//  13. the no-planning-line error -> a no-candidate line (an unknown start reads as nothing to offer)
//  14. (retired: the block now reads through `gh api`)
// Second calibration (#532, lens round at 5a9dc43; same procedure, each one red, restored, green):
//  15. `select(.milestone == null)` dropped (an Issue already in a sprint is offered)
//  16. the planning date's `max` -> `min` (an earlier planning line moves the start back)
//  17. the deferred clause's `ready` limb dropped (a deferred Issue with sp:N and no ready is offered again)
//  18. the author filter dropped (an Issue someone else opened is offered)
//  19. not read's `halt_error(4)` -> `error` (#532 first used 3, which is also jq's compile-error exit) (not read becomes indistinguishable from a failed read)
//  20. check 10's "Not read is a finding" sentence, and autonomy.md's not-read paragraph, each removed
//  21. new-issue condition 4 (the owner is present), and the extremes sentence, each changed
//  22. the compose block appends at the end (inside ## Rites ran), drops its rerun guard, or reads via gh api
//  23. autonomy.md's preflight row removed
// Third calibration (#532, final round at 1406e85; same procedure):
//  24. not read's `halt_error(4)` -> `halt_error(3)` (collides with jq's compile-error exit)
//  25. autonomy.md: "and do not enter on it" removed from the failed-read sentence
//  26. new-issue step 3: the raw-read wording, and the "compare the raw reads" sentence, each removed
// #716 (one time, same procedure):
//  27. the compose block: `| unfooter` dropped (the Admitted line lands after the gh footer)
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { NEED, block, readRepo as read, runWithStubGh } from '../helpers/skill-block.js';

const cleanups = /** @type {Array<() => void>} */ ([]);
after(() => cleanups.forEach((c) => c()));

const RAW = () => block(read('method/skills/github-milestones/SKILL.md'), '# sprint-admission: candidates');
const BLOCK = () => RAW().split('<owner>/<repo>').join('acme/site').split('<owner>').join('acme');

// The stub answers the two REST reads and new-issue's compose read; any other call fails loudly. An argument
// that matches GH_FAIL_ON makes that call alone fail.
const STUB = `#!/bin/sh
printf '%s\\n' "$*" >> "$GH_LOG"
if [ -n "$GH_EXIT" ]; then printf '%s' "$GH_FAIL_TEXT"; exit "$GH_EXIT"; fi
a="$*"; p=\${a##* page=}
case "$1 $2" in
  "api repos/acme/site/issues") jq --argjson p "$p" '.[$p - 1] // []' "$GH_ISSUES" ;;
  "api repos/acme/site/issues/"*/comments) n=\${2%/comments}; n=\${n##*/}
    if [ "$n" = "$GH_FAIL_ON" ]; then echo '[]'; exit 1; fi
    jq --argjson p "$p" '.[$p - 1] // []' "$GH_COMMENTS/$n.json" ;;
  "api repos/acme/site/issues/40"|"api repos/acme/site/issues/41") cat "$GH_ISSUE" ;;
  *) echo "stub gh: unexpected $*" >&2; exit 1 ;;
esac
`;

/** @param {unknown[]} list @param {number} first @param {unknown} filler */
const paged = (list, first, filler) => JSON.stringify(list.length <= first ? [list]
  : [[...list.slice(0, first), ...Array.from({ length: 100 - first }, () => filler)], list.slice(first)]);

const RECORD_SCRUM = '# The loop mode of record\n\nloop-mode: scrum\n~~loop-mode: kanban~~\nloop-mode-repos: acme/other acme/site\n';

/**
 * @param {{ record?: string, issues?: unknown[], issue?: unknown, exit?: string, failText?: string, failOn?: string }} world
 * @param {string} [script] the candidates block unless given
 */
function run(world, script = BLOCK()) {
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'phw-532-')));
  cleanups.push(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, 'docs'));
  if (world.record !== undefined) fs.writeFileSync(path.join(dir, 'docs', 'loop-mode.md'), world.record);
  // Full pages of 100, then the rest: each list is filled up with entries that change nothing, so its last ones are on page 2.
  const issues = /** @type {any[]} */ (world.issues ?? []);
  const listed = issues.map(({ comments, ...i }) => i);
  fs.writeFileSync(path.join(dir, 'issues.json'), paged(listed, 3, { number: 0, pull_request: {} }));
  fs.mkdirSync(path.join(dir, 'comments'));
  for (const i of issues) fs.writeFileSync(path.join(dir, 'comments', i.number + '.json'), paged(i.comments ?? [], 1, { author_association: 'NONE', body: '' }));
  fs.writeFileSync(path.join(dir, 'issue.json'), JSON.stringify(world.issue ?? {}) + '\n');
  const env = { GH_ISSUES: path.join(dir, 'issues.json'), GH_ISSUE: path.join(dir, 'issue.json'), GH_COMMENTS: path.join(dir, 'comments'), GH_FAIL_ON: world.failOn ?? '' };
  return runWithStubGh(dir, STUB, script, { env, exit: world.exit, failText: world.failText });
}

// Milestone objects as each Issue carries them: number, title, description.
const SPRINT = {
  number: 2, title: 'sprint 02', dueOn: null,
  // CRLF, as a description edited in the browser can carry; a later planning line under another heading.
  description: ['Ranked body: #10.', '', '## Rites ran', '- sprint-review 2026-11-19 https://github.com/acme/site/blob/a/r.md',
    '- sprint-planning 2026-11-18 https://github.com/acme/site/blob/e/p.md',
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
const c = (body, who = 'OWNER') => ({ body, author_association: who });
/** @param {number} number @param {string} createdAt @param {{ m?: unknown, l?: string[], body?: string | null, comments?: unknown[], by?: string, pr?: boolean }} [o] */
const issue = (number, createdAt, o = {}) => ({
  number, title: 'issue ' + number, user: { login: o.by ?? 'acme' }, created_at: createdAt, labels: labels(...(o.l || [])),
  milestone: o.m || null, body: o.body === undefined ? 'A body.' : o.body, comments: o.comments || [], ...(o.pr ? { pull_request: {} } : {}),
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
    issue(31, AFTER, { m: SPRINT, l: ['loop'] }), // already has a milestone: never offered
    issue(32, AFTER, { l: ['sp:3'], comments: [c('sprint-admission: deferred sprint 02 2026-11-21')] }), // deferred, estimated, no ready
    issue(33, AFTER, { by: 'stranger' }), // opened by someone else on a public repository
    issue(34, AFTER, { pr: true }), // a pull request, which the REST list also returns
    issue(35, AFTER, { body: null }), // candidate: no body
  ];
  const r = run({ record: RECORD_SCRUM, issues });
  assert.equal(r.status, 0, r.stderr);
  const got = r.stdout.trim().split('\n').map((l) => l.split(' ')[0]);
  assert.deepEqual(got, ['#20', '#24', '#26', '#27', '#29', '#30', '#35']);
  assert.match(r.stdout, /^#24 issue 24 \(filed 2026-11-21T09:00:00Z; sprint 02 planned 2026-11-20; last answer deferred\)$/m);
  assert.match(r.stdout, /^#20 issue 20 .*; last answer none\)$/m);
  // Endpoint first, every page; comments are read only for the Issues that pass every other test.
  const [list, second, ...comments] = r.log.trim().split('\n');
  assert.deepEqual([list, second], [1, 2].map((p) => 'api repos/acme/site/issues -X GET -f state=open -f per_page=100 -f page=' + p));
  assert.deepEqual(comments, [20, 23, 24, 25, 26, 27, 28, 28.2, 29, 29.2, 30, 32, 35].map((n) => `api repos/acme/site/issues/${Math.floor(n)}/comments -X GET -f per_page=100 -f page=${n % 1 ? 2 : 1}`));
});

test('a failed comments read exits non-zero and prints no candidate', { skip: NEED }, () => {
  const r = run({ record: RECORD_SCRUM, failOn: '21', issues: [issue(10, '2026-11-01T00:00:00Z', { m: SPRINT, l: ['loop', 'ready'] }), issue(20, AFTER), issue(21, AFTER)] });
  assert.notEqual(r.status, 0);
  assert.equal(r.stdout, '');
  assert.match(r.stderr, /the comments read failed/);
});

test('the block calls gh through the REST endpoint only', () => {
  assert.doesNotMatch(RAW(), /\bgh\s+(?!api\b)/);
});

test('scrum: a sprint with no planning line is not read, loudly, and offers nothing', { skip: NEED }, () => {
  const bare = { number: 2, title: 'sprint 02', dueOn: null, description: 'Ranked body: #10.\n## Notes\n- sprint-planning 2026-11-20 https://x/p' };
  const issues = [issue(10, '2026-11-01T00:00:00Z', { m: bare, l: ['loop', 'ready'] }), issue(20, AFTER)];
  const r = run({ record: RECORD_SCRUM, issues });
  assert.equal(r.status, 4, 'not read exits 4, distinct from a failed read and from a jq compile error (3)');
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
    assert.notEqual(r.status, 4, 'a failed read is not "not read": ' + failText);
    assert.equal(r.stdout, '', 'failure text: ' + failText);
  }
});

test('new-issue states the rule: owner-confirmed, three options, no answer admits nothing', () => {
  const text = read('method/skills/new-issue/SKILL.md');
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

// The admission's compose step (new-issue, Sprint admission, step 3): the Admitted line goes at the tail of
// the ranked body, just before `## Rites ran`, never inside the rite record that /sprint-planning writes last.
const COMPOSE = (/** @type {string} */ n, /** @type {string} */ date) => block(read('method/skills/new-issue/SKILL.md'), '# sprint-admission: compose')
  .split('<owner>/<repo>').join('acme/site').split('<n>').join(n).split('<date>').join(date);

test('compose: the Admitted line lands at the tail of the ranked body, before ## Rites ran', { skip: NEED }, () => {
  const description = ['Ranked body:', '1. #10', '2. #11', '', '', '## Rites ran',
    '- sprint-planning 2026-11-20 https://github.com/acme/site/blob/b/p.md', '', '## Notes', 'kept'].join('\r\n');
  const r = run({ issue: { milestone: { number: 2, title: 'sprint 02', description, dueOn: null } } }, COMPOSE('40', '2026-11-22'));
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, ['Ranked body:', '1. #10', '2. #11', 'Admitted 2026-11-22 (sprint admission): #40', '',
    '## Rites ran', '- sprint-planning 2026-11-20 https://github.com/acme/site/blob/b/p.md', '', '## Notes', 'kept'].join('\n') + '\n');
  assert.equal(r.log, 'api repos/acme/site/issues/40\n');
});

test('compose: a rerun keeps one line, a description with no rite record gets it at the end', { skip: NEED }, () => {
  const done = 'Ranked body:\nAdmitted 2026-11-22 (sprint admission): #40\n\n## Rites ran\n- sprint-planning 2026-11-20 https://x/p';
  let r = run({ issue: { milestone: { number: 2, title: 's', description: done } } }, COMPOSE('40', '2026-11-22'));
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, done + '\n');
  r = run({ issue: { milestone: { number: 2, title: 's', description: 'Ranked body:\n1. #10\n' } } }, COMPOSE('41', '2026-11-22'));
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, 'Ranked body:\n1. #10\nAdmitted 2026-11-22 (sprint admission): #41\n');
});

test('compose: the gh footer is dropped, wherever the pair stands (phw#716)', { skip: NEED }, () => {
  const footer = ['', '', '---', '_Generated by [Claude Code](https://claude.ai/code)_'];
  // No rite record: without the strip the line would land after the footer.
  let r = run({ issue: { milestone: { number: 2, title: 's', description: ['Ranked body:', '1. #10', ...footer].join('\n') } } }, COMPOSE('41', '2026-12-19'));
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, 'Ranked body:\n1. #10\nAdmitted 2026-12-19 (sprint admission): #41\n');
  // The footer after the planning line inside ## Rites ran, as measured on a live milestone.
  const description = ['Ranked body:', '1. #10', '', '## Rites ran', '- sprint-planning 2026-12-18 https://x/p', ...footer].join('\r\n');
  r = run({ issue: { milestone: { number: 2, title: 's', description } } }, COMPOSE('41', '2026-12-19'));
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, ['Ranked body:', '1. #10', 'Admitted 2026-12-19 (sprint admission): #41', '',
    '## Rites ran', '- sprint-planning 2026-12-18 https://x/p'].join('\n') + '\n');
});

test('compose: a failed read, no milestone or a bad date prints nothing and exits non-zero', { skip: NEED }, () => {
  const ok = { milestone: { number: 2, title: 's', description: 'x' } };
  for (const [world, script] of /** @type {Array<[object, string]>} */ ([
    [{ issue: ok, exit: '1', failText: '' }, COMPOSE('40', '2026-11-22')],
    [{ issue: { milestone: null } }, COMPOSE('40', '2026-11-22')],
    [{ issue: ok }, COMPOSE('40', '22-11-2026')],
  ])) {
    const r = run(world, script);
    assert.notEqual(r.status, 0, JSON.stringify(world));
    assert.equal(r.stdout, '', JSON.stringify(world));
  }
});

test('the compose block makes one gh call, a REST read of the Issue', () => {
  const calls = block(read('method/skills/new-issue/SKILL.md'), '# sprint-admission: compose').match(/\bgh\s[^|]*/g);
  assert.deepEqual(calls, ['gh api repos/<owner>/<repo>/issues/<n> ']);
});

test('new-issue names "the owner is present" as a condition, and the extremes in list order', () => {
  const text = read('method/skills/new-issue/SKILL.md');
  const s = text.slice(text.indexOf('#### Sprint admission'));
  assert.match(s, /\n4\. \*\*the owner is present\*\*: this is the main session, and his own prompt started this filing\./);
  assert.match(s, /A\s+dispatched subagent, a headless run \(`claude -p`\), an AFK `\/autonomy on` drain and a\s+harness with no picker are none of them present/);
  assert.match(s, /The first two options are the extremes and the third is the middle ground\./);
});

test('the preflight carries the admission row, and not read is a finding that does not block entry', () => {
  const text = read('method/skills/autonomy/SKILL.md');
  assert.match(text, /^\| \*\*a sprint admission candidate\*\* \| the `# sprint-admission: candidates` block of `github-milestones`, \*Sprint admission candidates\*.*\|$/m);
  assert.match(text, /\*\*When the block exits 4, \*not read\*\*\*[^]*?\*\*report that once as a finding and do not block entry on it\*\*/);
  assert.match(text, /Any other non-zero exit is a failed\s+read: report it as a failure, never as an empty set, and do not enter on it\./);
  const check = read('method/skills/github-milestones/SKILL.md');
  assert.ok(check.includes('Not read is a finding, not a failure: report it once, and go on.'));
  assert.ok(check.includes('Never report it as *no candidate*.'));
});

test('the PATCH guard compares the raw description reads, never the compose output', () => {
  const text = read('method/skills/new-issue/SKILL.md');
  assert.match(text, /keep the description \*\*as `gh` returned it, raw\*\*/);
  assert.match(text, /again if the two raw reads differ\. \*\*Compare the raw reads, never the compose output:\*\*/);
});
