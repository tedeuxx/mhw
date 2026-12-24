// Commandment 8 (#556, #757): the session that dispatches records `usage` on each Issue it dispatched work for. The rule has one
// home, the `worklog` skill; `workflow` names the moment and `/autonomy` points at it. Drift checks over STRINGS: they assert
// that the rule is WRITTEN, never that a session follows it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { ROOT, read, flatten } from '../helpers/method-home.js';

/** @param {string} name */
const skill = (name) => read(path.join(ROOT, 'method', 'skills', name, 'SKILL.md'));
const WORKLOG = skill('worklog');

test('worklog holds who records, when, and which Issue carries the total', () => {
  const who = flatten(WORKLOG.slice(WORKLOG.indexOf('**Who records it'), WORKLOG.indexOf('**What the numbers are')));
  for (const clause of ['whoever did the work, at that moment, and never another on their behalf',
    '**An orchestrating session records one event on each Issue it dispatched work for**',
    'It records it when the work it dispatched on that Issue ends: its pull request merged or was sent back, the Issue was handed off, or the session closes with the Issue still open.']) {
    assert.ok(who.includes(clause), clause);
  }
  const numbers = flatten(WORKLOG.slice(WORKLOG.indexOf('**What the numbers are'), WORKLOG.indexOf('## Step 1')));
  for (const clause of ['the last Issue whose work ends in it', 'Never split a total by guess', 'never post the same total twice', '`usage_provenance: unavailable` and every number null',
    '**A session opened for no Issue posts all of its events before its session-close line (`Objective reached:` or what is left)**',
    'records each pending Issue in a scratchpad file as that Issue\'s work ends, so the list survives compaction',
    'A session that ends without the close line (terminal closed, process killed) posts nothing for any of its Issues',
    'compaction and resume are not an end']) assert.ok(numbers.includes(clause), clause);
  assert.ok(!numbers.includes('when the session ends'), 'a trigger that no agent can observe');
});

test('workflow names the moment, and neither it nor autonomy keeps a copy', () => {
  assert.ok(flatten(skill('workflow')).includes('`worklog` when work that you dispatched on an Issue ends;'));
  assert.ok(flatten(skill('autonomy')).includes('`worklog`'));
  for (const name of ['workflow', 'autonomy']) assert.doesNotMatch(flatten(skill(name)), /never post the same total twice|\*Record usage on each Issue/, name);
});
