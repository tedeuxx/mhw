// Issue #556 (slice (e) of #531, commandment 8): the orchestrating session records `usage` on each Issue it
// dispatches work for. The rule is an instruction in the method's `orchestration` skill, the surface the
// main session loads; the `worklog` skill and `/autonomy` point at it. These tests pin that the rule is
// WRITTEN, in one wording per home, never that a session follows it.
//
// Mutation calibration (#556, one time: each mutation applied to the SOURCE, the suite run red, the source
// restored, the suite run green again; nothing re-runs them):
//   1. orchestration SKILL.md: the section heading renamed            -> 'the section exists ...' red
//   2. orchestration SKILL.md: 'never post the same total twice' cut  -> 'the section carries ...' red
//   3. orchestration SKILL.md: the description's usage trigger cut    -> 'the description ...' red
//   4. orchestration SKILL.md: a fenced `mhw worklog prepare-event` block added -> 'no command ...' red
//   5. worklog SKILL.md: the pointer to the orchestration section cut -> 'the worklog skill ...' red
//   6. worklog SKILL.md: the other-Issue `unavailable` sentence cut   -> 'both homes ...' red
//   7. autonomy.md: the pointer sentence cut                          -> 'autonomy ...' red
//   8. orchestration SKILL.md: the session-end timing sentence cut    -> 'a session opened for no Issue ...' red
//   9. worklog SKILL.md: the session-end timing sentence cut          -> 'a session opened for no Issue ...' red
//  10. orchestration SKILL.md: 'keeps the timing above' cut           -> 'a session opened for no Issue ...' red
//  11. orchestration SKILL.md: the close-line trigger back to 'when the session ends' -> same test red
//  12. orchestration SKILL.md: the abrupt-end paragraph cut           -> same test red
//  13. orchestration SKILL.md: the scratchpad pending-list sentence cut -> same test red
//  14. orchestration SKILL.md: the no-usage-source sentence cut       -> same test red
//  15. worklog SKILL.md: the abrupt-end sentence cut                  -> same test red
//  16. worklog SKILL.md: the scratchpad sentence cut                  -> same test red
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const HEADING = 'Record usage on each Issue you dispatched work for';

/** A method file with LF line ends (Windows runners check out with CRLF). @param {string} rel */
const read = (rel) => fs.readFileSync(path.join(ROOT, 'method', rel), 'utf8').replace(/\r\n/g, '\n');
/** Collapse whitespace, so a rule wrapped differently still matches. @param {string} s */
const flatten = (s) => s.replace(/\s+/g, ' ');

const ORCHESTRATION = read('skills/orchestration/SKILL.md');
const WORKLOG = read('skills/worklog/SKILL.md');
const AUTONOMY = read('commands/autonomy.md');

/** The `## HEADING` section of the orchestration skill, unflattened. */
function section() {
  const start = ORCHESTRATION.indexOf('\n## ' + HEADING + '\n');
  assert.ok(start >= 0, 'the orchestration skill has no section ' + HEADING);
  const end = ORCHESTRATION.indexOf('\n## ', start + 1);
  return ORCHESTRATION.slice(start, end === -1 ? ORCHESTRATION.length : end);
}

test('the section exists in the orchestration skill, before What holds these rules', () => {
  const at = ORCHESTRATION.indexOf('\n## ' + HEADING + '\n');
  const holds = ORCHESTRATION.indexOf('\n## What holds these rules\n');
  assert.ok(at >= 0 && holds > at, 'section missing or after What holds these rules');
});

test('the section carries the rule, the replacement for prepare-event and the split rule', () => {
  const text = flatten(section());
  for (const clause of [
    'every Issue you dispatch work for gets one worklog event carrying `usage`, posted by you.',
    'record it with the `worklog` skill',
    'write the event with persona `orchestrator`',
    '`mhw worklog prepare-event`, which the Issue\'s acceptance criterion names, left the CLI at mhw#594',
    'A dispatched agent records nothing',
    'the total goes on one Issue only',
    'the last Issue whose work ends in it',
    'gets its event with `usage_provenance: unavailable` and every number null',
    'its `evidence` names the Issue that carries the total',
    'Never divide a total between Issues by guess, and never post the same total twice.',
    'Nothing makes you do this.',
  ]) assert.ok(text.includes(clause), clause);
});

test('no command in the section runs the retired mhw worklog', () => {
  const text = section();
  assert.ok(!/```/.test(text), 'the section carries a code block; the commands are the worklog skill\'s');
  for (const sentence of flatten(text).split(/(?<=\.)\s/)) {
    if (sentence.includes('prepare-event')) assert.ok(sentence.includes('left the CLI'), 'prepare-event named as current: ' + sentence);
  }
});

test('the description carries the trigger', () => {
  const desc = /^description: "(.*)"$/m.exec(ORCHESTRATION);
  assert.ok(desc, 'no description');
  assert.ok(desc[1].includes('Use when work you dispatched on an Issue ends, to record its usage on that Issue.'));
});

test('the worklog skill points at the section', () => {
  const who = flatten(WORKLOG.slice(WORKLOG.indexOf('**Who records it'), WORKLOG.indexOf('**What the numbers are')));
  assert.ok(who.includes('**An orchestrating session records one event on each Issue it dispatched work for** (mhw#556)'));
  assert.ok(who.includes('the `orchestration` skill\'s *' + HEADING + '*'));
});

test('both homes state the same rule for the Issues that do not carry the total', () => {
  const numbers = flatten(WORKLOG.slice(WORKLOG.indexOf('**What the numbers are'), WORKLOG.indexOf('## Step 1')));
  for (const clause of ['`usage_provenance: unavailable` and every number null', 'the last Issue whose work ends in it']) {
    assert.ok(numbers.includes(clause), 'worklog: ' + clause);
    assert.ok(flatten(section()).includes(clause), 'orchestration: ' + clause);
  }
});

// Gate finding B1 (PR #637): in a session opened for no Issue the last Issue is unknown until the session
// closes, so every event of that session waits for the close; one opened for an Issue keeps its timing.
// Lens finding (PR #637, at 613723e): "when the session ends" has no observable trigger, so the trigger is
// the session-close line; an abrupt end posts nothing; the pending list survives compaction in a scratchpad.
test('a session opened for no Issue posts its events before its close line, in both homes', () => {
  const orchestration = flatten(section());
  for (const clause of [
    '**In a session opened for no Issue, post all of its events before your session-close line (`Objective reached:` or what is left)**',
    'the total goes on the last Issue whose work ended, read at that moment',
    'record it in a scratchpad file of pending Issues, so the list survives compaction',
    'A session opened for an Issue keeps the timing above.',
    '**A session that ends without that close line posts nothing for any of its Issues**',
    'Compaction and resume are not an end',
    'A surface with no usage source records `unavailable` with every number null.',
  ]) assert.ok(orchestration.includes(clause), 'orchestration: ' + clause);
  const numbers = flatten(WORKLOG.slice(WORKLOG.indexOf('**What the numbers are'), WORKLOG.indexOf('## Step 1')));
  for (const clause of [
    '**A session opened for no Issue posts all of its events before its session-close line (`Objective reached:` or what is left)**',
    'the total on the last Issue whose work ended, read at that moment',
    'records each pending Issue in a scratchpad file as that Issue\'s work ends, so the list survives compaction',
    'A session that ends without the close line (terminal closed, process killed) posts nothing for any of its Issues',
    'compaction and resume are not an end',
  ]) assert.ok(numbers.includes(clause), 'worklog: ' + clause);
  // The retired trigger, which no agent can observe, is gone from both homes.
  for (const [name, text] of [['orchestration', orchestration], ['worklog', numbers]]) {
    assert.ok(!text.includes('when the session ends'), name + ': the unobservable trigger is back');
  }
});

test('autonomy points at the section', () => {
  assert.ok(flatten(AUTONOMY).includes('**Whatever else is in use, record `usage` on each Issue you dispatch work for** (mhw#556): '
    + 'the `orchestration` skill\'s *' + HEADING + '*'));
});
