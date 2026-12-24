// The Definition of Done is one numbered list, in one skill (#757). Drift checks over STRINGS: the list is in
// definition-of-done and nowhere else, how it is proved is in quality-gate, and no live text sends a reader to
// a criterion by a bare number. They never assert that an agent follows it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, read } from '../helpers/method-home.js';

const DONE = 'method/skills/definition-of-done/SKILL.md';
const GATE = 'method/skills/quality-gate/SKILL.md';
const BRIEF = 'method/agents/quality-assurance.md';
/** @param {string} rel */
const text = (rel) => read(path.join(ROOT, ...rel.split('/')));
/** @param {string} s */
const flat = (s) => s.split(/\s+/).filter(Boolean).join(' ');
/** The raw text under one heading, up to the next of the same level or above. @param {string} source @param {string} heading */
function section(source, heading) {
  const level = heading.split(' ')[0].length;
  const start = source.indexOf('\n' + heading + '\n');
  assert.ok(start >= 0, heading);
  const body = source.slice(start + heading.length + 2);
  const end = body.search(new RegExp('^#{1,' + level + '} ', 'm'));
  return end < 0 ? body : body.slice(0, end);
}
const ITEM = /^(\d+)\. \*\*([^*]+)\*\* — ([\s\S]*?)(?=^\d+\. \*\*|^\S|(?![\s\S]))/gm;
const LIST = [...section(text(DONE), '## The criteria').matchAll(ITEM)]
  .map((m) => ({ number: Number(m[1]), name: m[2], rule: flat(m[3]) }));

/** Each criterion, in order, and the words that carry its rule. @type {[string, string[]][]} */
const CRITERIA = [
  ['Scope', ['one thin vertical slice', 'no unrelated change', 'not fixed inline, and not filed as an Issue']],
  ['Traceability', ['references its backlog Issue', "cover the spec's acceptance criteria"]],
  ['Tests', ['coverage **≥85%**', 'A feature adds its own regression', 'a user-visible change adds a **green E2E story**', 'adds none and breaks none']],
  ['Gates', ['lint, typecheck, build, E2E regression and the static-analysis gate are blocking and green', 'validated locally', 'real output']],
  ['Decision recorded', ['references an ADR', '`iac/`', 'a public contract or schema', 'a fixed decision', 'a new dependency or class of tool', 'a cross-cutting pattern', 'declares "no ADR"']],
  ['Observability', ['can be seen working where it runs']],
  ['Documents', ['updated in the same pull request']],
  ['History', ['conventional-commit subjects', 'a real merge commit, never a squash']],
  ['Production', ['cannot cause a problem in production', 'least privilege, idempotency, fail-fast or fail-open, retries']],
  ['Published content', ['returned a verdict, its text is on the pull request, and its `BLOCKING` findings are resolved',
    '`ADVISORY` findings are reported and are not gates', 'a claim the gate can itself falsify against a checkable source fails this criterion']],
  ['Reach', ['what must exist outside the diff for the change to do anything for its reader is named', 'does not block the merge']],
  ['Native first', ['on a `loop` Issue', "the native mechanism that the Issue's `native:` line names, or the pull request says why not", 'stays as small as the need']],
];

test('definition-of-done holds the twelve criteria in one numbered list', () => {
  assert.deepEqual(LIST.map((c) => [c.number, c.name]), CRITERIA.map(([name], i) => [i + 1, name]));
  for (const [i, [name, words]] of CRITERIA.entries()) {
    for (const w of words) assert.ok(LIST[i].rule.includes(w), name + ': ' + w);
  }
});

test('no other text of the method holds a copy of the list', () => {
  assert.ok(flat(text(BRIEF)).includes('load `definition-of-done` for the criteria,'));
  for (const rel of [BRIEF, GATE]) {
    for (const { name } of LIST) assert.doesNotMatch(text(rel), new RegExp('^[> ]*\\d+\\. \\*\\*' + name, 'm'), rel + ': ' + name);
  }
  assert.doesNotMatch(text(DONE), /^\|\s*#\s*\|\s*criterion/m);
});

test('quality-gate says what proves every criterion, by name', () => {
  const proof = section(text(GATE), '### What proves each criterion');
  const heads = [...proof.matchAll(/^- \*\*([^*]+)\*\*:/gm)].flatMap((m) => m[1].toLowerCase().split(', '));
  assert.deepEqual([...heads].sort(), LIST.map((c) => c.name.toLowerCase()).sort());
  const f = flat(proof);
  for (const w of ['**A green pipeline is not a met Definition of Done.**', '**`n/a` is a finding, not a shrug**',
    'a sibling task may carry it', '**red or missing fails the criterion; green does not pass it.**',
    'Always name the path', '*X does not exist yet*: **this does not block.** The gate hands it to the owner as a question']) {
    assert.ok(f.includes(w), w);
  }
});

test('a project can add a criterion and relax none, and an open skip rule is stated once', () => {
  const f = flat(text(DONE));
  assert.ok(f.includes('**A project may only add criteria.**'));
  assert.ok(f.includes('relaxes nothing'));
  assert.equal(f.split('a job counts as skipped and fine only when').length, 2);
});

test('the method names a criterion in words, never by its number', () => {
  const files = fs.readdirSync(path.join(ROOT, 'method'), { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.md'));
  assert.ok(files.length > 20);
  const found = files.flatMap((f) => [...text('method/' + f.split(path.sep).join('/'))
    // Another Issue's own criterion ("#532's criterion 9") is not one of these.
    .matchAll(/(?<!#\d+'s )\b(?:criteri(?:on|a)|rows?)\s+\d+\b(?! [a-z]+ tables?)/gi)].map((m) => f + ': ' + flat(m[0])));
  assert.deepEqual(found, []);
});

test('the skill states only the rule in force', () => {
  for (const re of [/~~/, /#\d/, /\bADR-\d/, /\b20\d\d-\d\d-\d\d\b/, /[Ss]truck/, /\bdecision \d/]) assert.doesNotMatch(text(DONE), re);
});
