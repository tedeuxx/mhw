// The week of a `scrum` sprint (#859): planning's milestone call carries a due date, the sprint ends when no item
// in it can be worked or on that date, a verdict that waits for the owner stops the drain and no other wait does,
// and an Issue that arrives midweek is never asked about. These read the text of the method and of the generated
// plugin: a green run shows that each rule is written where it is read, never that a session follows it. The `gh api`
// call is checked against a model of Claude Code's matcher (test/helpers/harness-rules.js), not against Claude Code,
// and nothing here reaches GitHub.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, readRepo as read } from '../helpers/skill-block.js';
import { claudeDecision } from '../helpers/harness-rules.js';
import { parseSpec, rules } from '../../src/render/gh-api.js';

const flat = (/** @type {string} */ s) => s.replace(/\s+/g, ' ');
const skill = (/** @type {string} */ n) => read('method/skills/' + n + '/SKILL.md');
/** The text under one `## ` or `### ` heading, whitespace flattened. @param {string} name @param {string} heading */
function part(name, heading) {
  const parts = skill(name).split(/^(?=##+ )/m).filter((p) => p.split('\n')[0].replace(/^#+ /, '') === heading);
  assert.equal(parts.length, 1, name + ': ' + heading);
  return flat(parts[0]);
}
/** @param {string} where @param {string[]} clauses */
const has = (where, clauses) => { for (const c of clauses) assert.ok(where.includes(c), c); };

/** The one line that creates a milestone. */
const createCall = () => {
  const lines = skill('github-milestones').split('\n').filter((l) => /^gh api \S+\/milestones -X POST\b/.test(l));
  assert.equal(lines.length, 1, 'one call creates a milestone');
  return lines[0];
};

test("planning's milestone call carries a due date, seven days ahead, and reads it back", () => {
  assert.match(createCall(), / -f due_on=<date>T12:00:00Z$/);
  has(part('sprint-planning', '4a · create the milestone, in each repository that has admitted items'), [
    '**In `scrum`, pass the due date: seven days after the planning day (UTC)**, unless the owner names another, and the same in every repository of the sprint.',
    'Read the milestone back: its `due_on` must show that date', 'In `kanban`, set none.']);
  has(part('sprint-planning', '3b · activate'), ['in `scrum`, the due date']);
  has(part('github-milestones', 'Create, read and close'), ['**`due_on` is for `scrum`.** In `kanban`, leave it out.', '(.due_on // "-")']);
  has(part('github-milestones', 'The due date'), ['**The milestone read back after its creation must show it**',
    "--jq '.due_on // \"-\"'", "**It has come when today's UTC date is that day or a later one.**", '**Nothing fires on the date**',
    '**When the read-back shows another day, set the date again and read it back**', '-X PATCH -f due_on=<date>T12:00:00Z']);
});

// On creation, GitHub stored the day before for midnight UTC (#859).
test("every method skill's call that sets due_on passes noon UTC, never midnight", () => {
  const dir = path.join(ROOT, 'method', 'skills');
  const files = fs.readdirSync(dir, { withFileTypes: true, recursive: true }).filter((e) => e.isFile()).map((e) => path.join(e.parentPath, e.name));
  const set = files.flatMap((f) => [...fs.readFileSync(f, 'utf8').matchAll(/\bdue_on=([^\s`'"]+)/g)].map((m) => path.relative(dir, f) + ' ' + m[1]));
  assert.deepEqual(set, Array(2).fill(path.join('github-milestones', 'SKILL.md') + ' <date>T12:00:00Z'));
});

test('the permission rules phw renders allow both calls, and deny nothing in them', () => {
  const { spec, errors } = parseSpec(read('global/gh-api.conf'));
  assert.deepEqual(errors, []);
  const allow = rules({ ...spec, repos: ['acme/site'] }).claudeAllow;
  const deny = /** @type {string[]} */ (Object.values(JSON.parse(read('global/permissions.json')).deny).flat());
  assert.ok(deny.length > 20, String(deny.length));
  const again = skill('github-milestones').split('\n').filter((l) => l.startsWith('gh api ') && l.includes(' -X PATCH -f due_on='));
  assert.equal(again.length, 1, 'one call sets the date again');
  for (const line of [createCall(), ...again]) {
    const call = line.replace('<owner>/<repo>', 'acme/site').replace('<title>', 'sprint-05').replace('<path>', '/tmp/body.md').replace('<number>', '5').replace('<date>', '2027-01-04');
    assert.equal(claudeDecision({ allow, deny }, call), 'allow', call);
  }
  // The control: the same matcher still refuses what the list refuses, on the same endpoint.
  assert.equal(claudeDecision({ allow, deny }, 'gh api repos/acme/site/milestones/5 -X DELETE'), 'deny');
});

test('a scrum sprint ends on exhaustion or on its date, and the open items leave it before the rites', () => {
  has(part('sprint-coordination', 'The end of the sprint'), [
    '**In `scrum`, the sprint ends when no item in it can be worked, or on its due date, whichever comes first.**',
    'A `blocked` item does not hold the sprint open.', '**From the date on, nothing new starts.**', 'nothing waits for the date', '**A failed read ends nothing.**',
    "1. **Note the milestone's number and title before any item leaves it.**", '2. **Finish the work in flight**',
    'A pull request that waits for the owner is not in flight', '3. **Return every other open item to the pool**',
    '-X PATCH -F milestone=null`', 'Its labels stay, `blocked` and `ready` included.', 'Name each one to the owner',
    '4. **Run the closing rites at once.** The next planning follows them, without waiting for a date.', '**Nothing fires the date or the rites by itself.**']);
  has(flat(skill('autonomy')), ['**In `scrum`, read the due date at entry and before each slice**', 'once it has come, start nothing new',
    '**When none can, or on its date, end the sprint and run the closing rites**']);
  has(part('workflow', 'Session-start and end-of-turn checks'), ["2. **The sprint's date.** In `scrum`, say each open sprint's due date, whether it has passed",
    'still owes its closing rites', 'Nothing fires on the date: this check only reports.']);
});

test('in scrum an exhausted snapshot does not end the sprint: nothing workable in any repository, or the date, does', () => {
  has(flat(skill('autonomy')), ['**Done means: in `kanban`, the entry snapshot is exhausted; in `scrum`, the sprint has ended.**']);
  const s = part('autonomy', 'Stop when');
  has(s, ['**In `scrum`, an exhausted snapshot does not end the sprint**: while an item of it can be worked, in any repository of the record, take a fresh snapshot.',
    '**When none can, or on its date, end the sprint and run the closing rites**', 'In `kanban`, report that the snapshot is exhausted and stop']);
  assert.doesNotMatch(s, /On the first one/);
});

test('only a kanban drain asks the pending decisions before it starts', () => {
  has(part('autonomy', 'Decisions first, then work'), [
    '**In `kanban`, collect the pending owner decisions across the whole queue and ask them before choosing what to build, one at a time.** In `scrum`, name them and start.']);
});

test('a scrum drain skips what is blocked, not ready or unestimated, and the kanban preflight still does not enter', () => {
  const s = part('autonomy', 'Preflight: outstanding owner work blocks entry');
  has(s, ['**In `kanban`, before the drain begins, the work of the active iteration that waits on the owner must be zero.** If any exists, **the drain does not enter**',
    '| no estimate, in both modes |', '| a decision pending on the owner | the `blocked` label |',
    'Else the agents first estimate each unestimated `ready` item (`planning-poker`)',
    '**each item that another row names is skipped and named to him, and the rest goes on**']);
});

test('a verdict that waits for the owner stops a scrum drain and keeps the sprint open until its date', () => {
  const preflight = part('autonomy', 'Preflight: outstanding owner work blocks entry');
  // The row the rule points at is the last one of the table.
  assert.match(preflight, /\| an outstanding `APPROVE-PENDING-HUMAN` at the current head \|[^|]*\| \*\*In `scrum` only the last row stops the drain/);
  has(preflight, ['**In `scrum` only the last row stops the drain, on any sprint item, whatever its labels**: it does not enter; mid-drain, it starts nothing new and finishes the rest.',
    'Put it to him so; go on once he answers.', '**Only that stop is a mid-drain check.**', 'it is parked and the others continue, but for that stop.']);
  has(part('autonomy', 'When a slice hits an owner decision it did not expect'), ['**Do not stop** (but see *Preflight*).']);
  has(part('autonomy', 'Between dispatch and verdict'), ['unless *Preflight* stopped, **begin the next slice']);
  has(part('sprint-coordination', 'The end of the sprint'), ['**One whose pull request holds a verdict for the owner is not such an item**, whatever its labels: the sprint waits for him, until its date.',
    'it stays open and held, and its item leaves with the others.']);
  has(part('workflow', 'The loop-mode contract'), ['a verdict that waits for the owner does, until the date']);
  has(part('workflow', 'In a claude.ai project'), ['unless `autonomy`, *Preflight*, stopped it.']);
  has(part('sprint-planning', 'Step 6 — say what the drain will not work'), ['`/autonomy on` does not enter while a verdict on a sprint item waits for the owner']);
  for (const n of ['autonomy', 'sprint-coordination', 'sprint-planning']) assert.doesNotMatch(flat(skill(n)), /stops for no single item|a row above names is skipped/, n);
});

test('an Issue that arrives midweek is not asked about; the owner places one by naming it', () => {
  has(part('new-issue', 'Placing an Issue in a running sprint'), ['**Nothing enters a running sprint by itself.**',
    'waits for the next planning: **ask nothing about it.**', '**The owner can place one by naming it**', '-X PATCH -F milestone=<number>`', 'before `## Rites ran`']);
  // #365's quote is kept.
  assert.ok(skill('new-issue').includes('itens nao podem ser criados dentro do sprint automaticamente sem verificacao HITL.'));
  has(part('workflow', 'The loop-mode contract'), ['In `scrum`, an Issue filed or made `ready` while one runs waits for the next planning, and nobody asks']);
});

test('no admission question, candidate block or marker remains in the method or the plugin', () => {
  const gone = /sprint[ _-]admission|admission (picker|question|candidate)|candidate block|rite-output|Admit to <milestone/i;
  for (const known of ['# sprint-admission: candidates', "`new-issue`'s admission question", 'rite-output: /sprint-planning x']) assert.match(known, gone);
  for (const top of ['method', 'plugins/phw']) {
    const files = fs.readdirSync(path.join(ROOT, top), { withFileTypes: true, recursive: true }).filter((e) => e.isFile()).map((e) => path.join(e.parentPath, e.name));
    assert.ok(files.length > 40, top + ' ' + files.length);
    for (const f of files) assert.doesNotMatch(fs.readFileSync(f, 'utf8'), gone, path.relative(ROOT, f));
  }
});
