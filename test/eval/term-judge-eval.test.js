// The offline half of the term-judge eval (#717): the runner's text building and answer parsing, and the
// fixture file's shape. The model calls themselves are manual (test/eval/term-judge/run.js) and never run here.

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { JUDGE_PROMPT } from '../../src/render/term-judge.js';
import { judgeText, parseVerdict, hookInput, TRANSCRIPT_PATH, findClaude, parseArgs, outcome, tally } from './term-judge/run.js';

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

test('the hook input\'s transcript_path is a placeholder outside any publicly writable directory', () => {
  assert.equal(JSON.parse(hookInput('x')).transcript_path, TRANSCRIPT_PATH);
  assert.ok(path.isAbsolute(TRANSCRIPT_PATH));
  assert.ok(!/^\/(tmp|var\/tmp|dev\/shm)\//.test(TRANSCRIPT_PATH), TRANSCRIPT_PATH);
});

test('findClaude takes the first executable claude in an absolute PATH directory and skips relative ones', { skip: process.platform === 'win32' && 'POSIX only' }, () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'term-judge-find-'));
  try {
    const empty = path.join(root, 'empty');
    const plain = path.join(root, 'plain');
    const bin = path.join(root, 'bin');
    for (const d of [empty, plain, bin]) fs.mkdirSync(d);
    fs.writeFileSync(path.join(plain, 'claude'), '', { mode: 0o644 });
    fs.writeFileSync(path.join(bin, 'claude'), '#!/bin/sh\n', { mode: 0o755 });
    assert.equal(findClaude([empty, plain, bin].join(path.delimiter)), path.join(bin, 'claude'));
    // A relative entry that does hold an executable claude must still be skipped.
    assert.equal(findClaude([path.relative(process.cwd(), bin), empty].join(path.delimiter)), null);
    assert.equal(findClaude(undefined), null);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('parseArgs accepts --claude only as an absolute path and keeps its usage errors', () => {
  assert.equal(parseArgs(['--claude=/opt/bin/claude']).claude, '/opt/bin/claude');
  assert.throws(() => parseArgs(['--claude=claude']), /absolute path/);
  assert.equal(parseArgs(['--runs=5', '--concurrency=2']).runs, 5);
  assert.throws(() => parseArgs(['--runs=0']), /positive integer/);
  assert.throws(() => parseArgs(['--other=1']), /unknown argument/);
  assert.equal(parseArgs([]).claude, null);
});

test('outcome and tally count a blocked true positive, a passed true negative, and an error as a miss', () => {
  assert.equal(outcome(null), 'error');
  assert.equal(outcome({ ok: true }), 'pass');
  assert.equal(outcome({ ok: false }), 'block');
  const r = tally([
    { f: { id: 'a', expect: 'block' }, verdict: { ok: false }, code: 0, error: null },
    { f: { id: 'b', expect: 'block' }, verdict: null, code: 1, error: 'boom' },
    { f: { id: 'c', expect: 'pass' }, verdict: { ok: true }, code: 0, error: null },
    { f: { id: 'd', expect: 'pass' }, verdict: { ok: false }, code: 0, error: null },
  ]);
  assert.equal(r.blocked, 1);
  assert.equal(r.passed, 1);
  assert.deepEqual(r.lines.map((l) => l.trim().split(' ')[0]), ['ok', 'MISS', 'ok', 'MISS']);
  assert.match(r.lines[1], /got error \(exit 1: boom\)/);
});
