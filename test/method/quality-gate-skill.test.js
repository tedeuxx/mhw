// The quality-gate skill holds how a change is checked and how the gate's verdict is written (#757).
// Drift checks over STRINGS: each rule is written once, in the skill, and has left the gate's brief; the
// agents that preload the skill are told which part is theirs. They never assert that an agent follows it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, read } from '../helpers/method-home.js';

const SKILL = 'method/skills/quality-gate/SKILL.md';
const BRIEF = 'method/agents/quality-assurance.md';
/** @param {string} rel */
const text = (rel) => read(path.join(ROOT, ...rel.split('/')));
/** @param {string} s */
const flat = (s) => s.split(/\s+/).filter(Boolean).join(' ');
/** The preload list of an agent. @param {string} source */
function preloads(source) {
  const front = source.split('\n---\n')[0];
  const list = /\nskills:\n((?: {2}- .+\n?)+)/.exec(front + '\n');
  assert.ok(list, 'a skills: list');
  return [...list[1].matchAll(/^ {2}- (.+)$/gm)].map((m) => m[1]);
}
/** The text under one `## ` heading, up to the next. @param {string} source @param {string} heading */
function section(source, heading) {
  const parts = source.split('\n## ').filter((p) => p.startsWith(heading + '\n'));
  assert.equal(parts.length, 1, 'one section named ' + heading);
  return flat(parts[0]);
}

/** Each moved rule: its section in the skill, its words there, and the words that must have left the brief. */
const MOVED = /** @type {[string, string, string][]} */ ([
  ['For both', 'Mark every requirement of the Issue met or unmet, one by one.', "Enumerate the Issue's requirements and mark each met or unmet"],
  ['For both', 'What you could not check, say so; do not assume it.', 'If you cannot check it, say so; do not assume it.'],
  ['For both', '`n/a` is valid only when you name the axes you looked at and found untouched.', '`n/a` is only valid when you NAME the axes'],
  ['For both', 'Check what the artifact does, not what the diff looks like.', 'Check what the artifact does, not what the diff looks like.'],
  ["The gate's review", 'Review the diff the forge reports for the pull request', '## The diff you review comes from the PR'],
  ["The gate's review", 'Label every finding `[delivery]` or `[production]`', 'label every finding with the lens it came from'],
  ["The gate's review", 'name the object and say why', 'say which object you graded and why'],
  ["The gate's review", 'Use both instruments, and know which you have used.', 'Run both instruments deliberately.'],
  ["The gate's review", 'Never report a conclusion as corroborated when you reached it once.', 'Independent convergence is gone.'],
  ["The gate's review", 'Dependency audit', '1. **Dependency audit**'],
  ["The gate's review", '`repo:<org>@<org_id>/<repo>@<repo_id>:*`', '`repo:<org>@<org_id>/<repo>@<repo_id>:*`'],
  ["The gate's review", '`npm ci --ignore-scripts`', '`npm ci --ignore-scripts`'],
  ["The gate's review", 'Calibrate to the surface the repository really has.', '### Calibrate to the real attack surface'],
  ["The gate's review", 'An exposure the change did not introduce is advisory.', 'Where you find a real exposure this MR does not introduce'],
  ["The gate's review", 'Asked to read a plan instead of a diff', '### Design-time'],
  ["The gate's review", 'A blocking finding names the criterion or the stated requirement it fails, and its falsifier', '### A finding blocks only if it names a criterion and a falsifier'],
  ["The gate's review", 'An advisory finding is a note', 'an advisory finding is a note'],
  ["The gate's review", 'Return the cause, not only the failure.', 'Diagnose rather than delegate.'],
  ["The gate's review", 'lists the whole class', 'must enumerate every site in that class'],
  ["The gate's review", 'Prescribe the exact fix; never apply it', 'state the exact fix'],
  ["The gate's review", 'Write at least two hypotheses before testing any', 'List hypotheses BEFORE testing'],
  ["The gate's review", 'Prove the cause by toggling it', 'Prove the cause, do not infer it.'],
  ["The gate's review", '"Flaky" is a symptom, not a diagnosis', '"Flaky" is a symptom'],
  ["The gate's review", '`ADVISORY` labels a finding and is never a verdict.', '`ADVISORY` is a label on a FINDING'],
  ["The gate's review", 'An axis you could not verify is never `APPROVE-AND-MERGE`.', 'a gate cannot approve what it could not verify'],
  ["The gate's review", 'A verdict shortened, reworded or stripped so that it would post is a posting failure.', 'is a posting failure, and you report it as one'],
  ["The gate's review", 'the surface delta', '**Surface delta**'],
  ["The gate's review", 'Never approve on impression: every approval cites what you verified.', 'Never approve on impression'],
  ["The gate's review", 'State the round number you were given, or say that it is unavailable.', 'if the count was supplied, state it'],
  ["The gate's review", 'you never declare that nothing is left to find', "## You do NOT get the lenses' terminal instruction"],
  ["The gate's review", '`the lens is CLOSED` decides nothing for you.', 'a closed lens decides nothing of yours'],
]);
/** Markdown emphasis off, so a rule is compared by its words. @param {string} s */
const plain = (s) => flat(s).replaceAll('**', '').replaceAll('*', '');

test('each moved rule is in its part of the skill and has left the brief', () => {
  const skill = text(SKILL);
  const brief = plain(text(BRIEF));
  for (const [where, now, before] of MOVED) {
    assert.ok(plain(section(skill, where)).includes(plain(now)), where + ': ' + now);
    assert.ok(!brief.includes(plain(before)), 'still in the brief: ' + before);
  }
});

test('the verdict envelope is the one the status workflow and the merge step read', () => {
  const skill = text(SKILL);
  const fence = /\n```\n(<!-- gatekeeper-verdict: quality-assurance -->\n[\s\S]*?)\n```\n/.exec(skill);
  assert.ok(fence, 'the fenced shape');
  const lines = fence[1].split('\n').filter((l) => /^\S/.test(l));
  assert.deepEqual(lines.slice(0, 6).map((l) => l.replace(/ {2,}←.*$/, '')), [
    '<!-- gatekeeper-verdict: quality-assurance -->',
    'APPROVE-AND-MERGE',
    'head: <the headRefOid you reviewed>',
    'owner-check: none',
    'closes: <every Issue number this PR delivers, space-separated — omit the line if it delivers none>',
    "authorization: <URL of the owner's own comment> — <the criterion or hold it discharges, and for which head>",
  ]);
  assert.ok(fence[1].includes('APPROVE-AND-MERGE   ← or APPROVE-PENDING-HUMAN, or APPROVE-EXECUTOR-BLOCKED, or REQUEST-CHANGES'));
  assert.ok(section(text(BRIEF), 'Your verdict is an ARTIFACT on the PR, not something you tell the caller')
    .includes('**Its shape is in `quality-gate`, *The verdict*.** Write those lines exactly: a machine reads them.'));
});

test('the skill states only the rule in force', () => {
  const skill = text(SKILL);
  for (const re of [/~~/, /#\d/, /\bADR-\d/, /\b20\d\d-\d\d-\d\d\b/, /[Ss]truck/]) assert.doesNotMatch(skill, re);
});

test('both agents that work to the skill preload it, and only the gate is told to act as the gate', () => {
  const dir = path.join(ROOT, 'method', 'agents');
  const carriers = fs.readdirSync(dir).filter((f) => preloads(read(path.join(dir, f))).includes('quality-gate')).sort();
  assert.deepEqual(carriers, ['developer.md', 'quality-assurance.md']);
  const who = section(text(SKILL), 'Who uses which part');
  assert.ok(who.includes("*The gate's review* is not the author's to perform, whatever agent has this skill loaded."));
  assert.ok(who.includes('It gives no verdict, clears nothing and merges nothing.'));
  assert.ok(who.includes("**The author's pass is a claim, never evidence for the gate**"));
  const developer = flat(text('method/agents/developer.md'));
  assert.ok(developer.includes("**Run `/quality-gate`, *For both* and *The author's pass*, before opening the MR.**"));
  assert.ok(developer.includes("*The gate's review*, is `quality-assurance`'s: you give no verdict."));
  assert.ok(flat(text(BRIEF)).includes("Its *The author's pass* is the author's, and it is never evidence for you."));
});

test('the brief keeps what says whether the gate may act', () => {
  const source = text(BRIEF);
  const brief = flat(source);
  for (const needle of ['**Never open an Issue.** Only the owner opens work.', '**If you cannot post your verdict, do not merge.**',
    '**You have no edit tool', '**Two rounds is the budget.**', '**Post it as a PR comment before you return.',
    'Do not write or edit code.', 'whatever the diff touches', "**taste still has no route to a blocker here.**"]) {
    assert.ok(brief.includes(needle), needle);
  }
  const tools = /^tools: "(.+)"$/m.exec(source);
  assert.ok(tools);
  const discipline = section(source, 'Tool discipline (enforces ADR-0004 mechanically)');
  for (const tool of tools[1].split(', ')) assert.match(discipline, new RegExp('\\b' + tool + '\\b'), tool);
});
