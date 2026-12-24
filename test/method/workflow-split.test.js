// `workflow` keeps who acts, the states, the review route, the mode contract and the checks; the sprint is in
// `github-milestones` and `sprint-coordination` (#757). Drift checks over STRINGS: they assert that each rule is written once
// and in its place, never that a session follows it. The commands run in rite-record, sprint-admission and here.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT, read, flatten } from '../helpers/method-home.js';
import { NEED, runWithStubGh } from '../helpers/skill-block.js';

const NAMES = ['workflow', 'github-milestones', 'sprint-coordination'];
/** @param {string} name */
const skill = (name) => read(path.join(ROOT, 'method', 'skills', name, 'SKILL.md'));
/** @param {string} t @param {string} key */
const field = (t, key) => new RegExp('^' + key + ': (.*)$', 'm').exec(t.split('\n---\n')[0])?.[1] ?? '';
/** @param {string} name @param {string} heading */
function part(name, heading) {
  const parts = skill(name).replace(/^```[\s\S]*?^```$/gm, '').split('\n## ').filter((p) => p.startsWith(heading + '\n'));
  assert.equal(parts.length, 1, name + ': one section named ' + heading);
  return flatten(parts[0]);
}
const METHOD = ['method/agents', 'method/skills'].flatMap((d) => fs.readdirSync(path.join(ROOT, d), { recursive: true }).map(String)
  .filter((f) => f.endsWith('.md')).map((f) => path.join(ROOT, d, f)));

test('each one states only the rule in force, under the size target, and the owner does not type it', () => {
  for (const name of NAMES) {
    const t = skill(name);
    for (const re of [/~~/, /#\d/, /\bADR-\d/, /\b20(?!26-01-15)\d\d-\d\d-\d\d\b/, /\bdecision \d/, /\bstruck\b/i, /\bformer(ly)?\b/i, /-guard|Codex|Kiro|the plugin|mhw (?:milestone|worklog|rite-cadence)/]) assert.doesNotMatch(t, re, name);
    assert.ok(t.length / 4 < 5000, name + ' ' + t.length);
    assert.equal(field(t, 'user-invocable'), 'false', name);
    assert.match(field(t, 'description'), /Use .*Not for .*\(see [a-z-]+\)/, name);
    // GraphQL is refused in a cloud session, so a command goes through REST.
    assert.doesNotMatch(t, /\bgh (?:pr|issue) (?:list|view|create|edit)\b/, name);
  }
});

/** Each rule: its home and its words there. No other method file repeats the words. @type {[string, string, string[]][]} */
const RULES = [
  ['workflow', 'Who does what', ['| main session | orchestrates, dispatches, records | builds, judges readiness, merges |', '| `software-engineer` | builds the slice, with its tests, whatever the type | reviews, merges |',
    '| `harness-engineer` | closes the description of a `loop` Issue, and is its lens | builds, merges |', '**The gate merges on written criteria only**', 'with no bypass.']],
  ['workflow', 'How work enters', ['**Nothing is worked that is not in the issue tracker.**', '`tech-lead` never co-signs, with no exception', 'the owner decides; the main session applies the label', '**No `ready`, no work.**',
    '**A change to the loop goes to `harness-engineer` before it is built, and how work is decided is the owner\'s.**', '**Work that you discover goes first only when the requested work ships wrong, or not at all, without it.**']],
  ['workflow', 'Review does not open work', ['**Only the owner decides what enters the queue.**', '**A dispatched agent files no Issue.**', 'the task divides the story and never extends it']],
  ['workflow', 'The states', ['| ready → **in progress** | `product`, `loop` | `software-engineer` | an open pull request |', '| any → **blocked** → back |', '**A delivered Issue is closed by `post-merge`.** Any other close is proposed to the owner with its reason']],
  ['workflow', 'The labels', ['**A label needs something that queries it.**']],
  ['workflow', 'The loop-mode contract', ['4. **A mechanism that needs the mode is reviewed before it is written.**', '7. **Inside an iteration there is no approval for each item.**', 'A missing or unknown value is refused by name.']],
  ['workflow', 'A criterion not met', ['**never a new Issue and never an escalation to the owner**']],
  ['workflow', 'One slice, start to finish', ['5. **A merge that fails is reverted**']],
  ['workflow', 'Session-start and end-of-turn checks', ['1. **The open pull requests.**', '2. **The workstation version key**', '3. **The rites.**', '4. **Finished worktrees.**', '5. **Tools.**', '6. **A verdict not acted on.**',
    '7. **The link to a pull request.**', '8. **A closed Issue without its artifact.**', '9. **What you did with your own hands.**', '10. **Sprint admission candidates.**']],
  ['github-milestones', 'The active sprint', ['**The active sprint is the open milestone with the lowest number that holds an eligible Issue**', 'A date never selects it.', '**Never type a title into a query.**']],
  ['github-milestones', 'Create, read and close', ['**List before you create.**', '**Write the description to a scratchpad file and pass its path.**', '**If the new milestone is not printed, it does not exist.**', '**An Issue is filed with no milestone**']],
  ['github-milestones', 'Update a description', ['**Read it again just before you write. If it changed in any way, do not write**', 'A write between your last read and yours is still lost.']],
  ['github-milestones', 'Rites ran', ['**Each rite writes its own line once its report is committed and pushed**', 'A second run replaces the line.']],
  ['github-milestones', 'Sprint admission candidates', ['it never enters by itself.**', 'No answer admits nothing.', '**Exit 4 means *not read*', 'Never report it as *no candidate*.']],
];
test('each rule is in its section, and no other method file repeats it', () => {
  for (const [name, heading, words] of RULES) {
    const p = part(name, heading);
    for (const w of words) assert.ok(p.includes(w), name + ', ' + heading + ': ' + w);
    const home = path.join(ROOT, 'method', 'skills', name, 'SKILL.md');
    const long = words.filter((w) => w.length > 60);
    for (const f of METHOD.filter((x) => x !== home)) for (const w of long) assert.ok(!flatten(read(f)).includes(w), path.relative(ROOT, f) + ': ' + w);
  }
});

test('the owner withdrew the shared branch for loop items: no method file allows it', () => {
  const batch = /\bone branch and one (?:MR|merge request|pull request)\b|\bloop\b` block MAY\b/i;
  assert.match('may be carried as **one branch and one merge request**'.replace(/\*/g, ''), batch);
  for (const f of METHOD) assert.doesNotMatch(flatten(read(f)).replace(/~~.*?~~/g, '').replace(/\*/g, ''), batch, path.relative(ROOT, f));
});

test('no agent builds what it reviews: harness-engineer never builds, here and in its brief', () => {
  assert.match(read(path.join(ROOT, 'method', 'agents', 'harness-engineer.md')), /\| You do \| You never do \|\n\|---\|---\|\n\| [^|]* \| build the change \(`software-engineer` does\)/);
  assert.doesNotMatch(skill('workflow'), /in progress\*\* \|[^|]*\| `harness-engineer`/);
});

const cleanups = /** @type {Array<() => void>} */ ([]);
after(() => cleanups.forEach((c) => c()));
test('the active-sprint read: the lowest number with an eligible Issue, across pages, and a failed read is loud', { skip: NEED }, () => {
  const command = /** @type {RegExpExecArray} */ (/^```\n(gh api repos\/<owner>\/<repo>\/issues -X GET [^\n]*)\n```$/m.exec(skill('github-milestones')))[1];
  const filled = command.split('<owner>/<repo>').join('acme/site').split('<page>').join('1');
  // The stub applies the --jq filter to each page, as gh does.
  const STUB = `#!/bin/sh
printf '%s\\n' "$*" >> "$GH_LOG"
if [ -n "$GH_EXIT" ]; then exit "$GH_EXIT"; fi
while [ "$1" != --jq ]; do shift; done
jq -r "$2" "$GH_PAGES"
`;
  const it = (/** @type {number|null} */ m, /** @type {string[]} */ l, /** @type {object} */ o = {}) => ({ milestone: m && { number: m, title: 'sprint ' + m }, labels: l.map((name) => ({ name })), ...o });
  const run = (/** @type {object[][]} */ pages, exit = '') => {
    const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'mhw-757-')));
    cleanups.push(() => fs.rmSync(dir, { recursive: true, force: true }));
    fs.writeFileSync(path.join(dir, 'pages.json'), pages.map((p) => JSON.stringify(p)).join('\n'));
    return runWithStubGh(dir, STUB, filled, { env: { GH_PAGES: path.join(dir, 'pages.json') }, exit });
  };
  const r = run([[it(5, ['loop', 'ready']), it(2, ['loop']), it(3, ['content', 'ready']), it(1, ['product', 'ready'], { pull_request: {} }), it(null, ['loop', 'ready'])], [it(4, ['product', 'ready']), it(4, ['loop', 'ready', 'blocked'])]]);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, '5 on this page\n5 sprint 5\n2 on this page\n4 sprint 4\n');
  // `shell` holds the same command, for an agent that may run only what is written there.
  assert.ok(skill('shell').includes(command));
  const none = run([[it(2, ['loop'])]]);
  assert.deepEqual([none.status, none.stdout], [0, '1 on this page\n']);
  assert.notEqual(run([[]], '1').status, 0);
});
