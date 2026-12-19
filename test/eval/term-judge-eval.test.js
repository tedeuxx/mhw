// The offline half of the term-judge eval (#717): the runner's text building and answer parsing, and the
// fixture file's shape. The model calls themselves are manual (test/eval/term-judge/run.js) and never run here.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { JUDGE_PROMPT } from '../../src/render/term-judge.js';
import { judgeText, parseVerdict, hookInput } from './term-judge/run.js';

test('judgeText replaces $ARGUMENTS with a UserPromptSubmit hook input carrying the prompt', () => {
  const text = judgeText(JUDGE_PROMPT, 'hello "world"');
  assert.ok(!text.includes('$ARGUMENTS'));
  assert.ok(text.endsWith(hookInput('hello "world"')));
  assert.equal(JSON.parse(hookInput('x')).hook_event_name, 'UserPromptSubmit');
  assert.equal(JSON.parse(hookInput('x')).prompt, 'x');
});

test('parseVerdict reads the ok field from plain, fenced or surrounded JSON, and nothing else', () => {
  assert.deepEqual(parseVerdict('{"ok": false, "reason": "employer or client"}'), { ok: false, reason: 'employer or client' });
  assert.equal(parseVerdict('```json\n{"ok": true, "reason": "fine"}\n```')?.ok, true);
  assert.equal(parseVerdict('Answer: {"ok": true, "reason": "a {brace} inside"} done')?.ok, true);
  assert.equal(parseVerdict('{"reason": "no ok"}'), null);
  assert.equal(parseVerdict('ok true'), null);
  assert.equal(parseVerdict(undefined), null);
});

test('the fixtures hold both classes, unique ids, and a category on every true positive', () => {
  /** @type {{fixtures: {id: string, expect: string, category?: string}[]}} */
  const { fixtures } = JSON.parse(fs.readFileSync(new URL('./term-judge/fixtures.json', import.meta.url), 'utf8'));
  const ids = fixtures.map((f) => f.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(fixtures.length <= 14, 'kept small: one model call per fixture per run');
  const tps = fixtures.filter((f) => f.expect === 'block');
  const tns = fixtures.filter((f) => f.expect === 'pass');
  assert.equal(tps.length + tns.length, fixtures.length);
  assert.ok(tps.length >= 3 && tns.length >= 3);
  for (const f of tps) assert.ok(['employer or client', 'colleague', 'health'].includes(f.category ?? ''), f.id);
});

test('JUDGE_PROMPT says the owner\'s own process vocabulary is not third-party material (#717)', () => {
  assert.match(JUDGE_PROMPT, /his own process and project vocabulary \(sprints, milestones,/);
  assert.match(JUDGE_PROMPT, /when nothing in the prompt ties them to an employer or client/);
  assert.match(JUDGE_PROMPT, /a message between AI agents working for him/);
});
