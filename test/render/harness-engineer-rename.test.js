// Issue #699, PRD revision 5, decision 21: `agents-lead` is renamed `harness-engineer`. Three criteria:
// the method holds harness-engineer.md and no agents-lead.md; install removes an earlier install's
// agents-lead copy from each agent harness; and no live text names `agents-lead` outside struck history
// (a `~~…~~` span) or the one rename note each surface carries ("named `agents-lead` until #699"). The
// live surfaces are what an agent or a reader acts on today; decision records, retrospectives, planning
// and grooming records, the requirements documents, the frozen golden inputs and recorded fixtures are
// history, and keep the name they were written with.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, SOURCE, methodHome, sourceCopy, read } from '../helpers/method-home.js';

const OLD = 'agents-lead';
const LIVE = ['method', 'src', 'global', '.github', 'workspace', 'AGENTS.md', 'README.md', 'test', 'docs/runbooks', 'docs/prerequisites.md'];
const HISTORY = [/^test\/golden\//, /\/fixtures\//, /^test\/render\/harness-engineer-rename\.test\.js$/];
// A rename note: the old name followed, on the same line, by "until #699" or "until mhw#699".
const NOTE = /agents-lead`? until (?:mhw)?#699/g;

/** The tracked files under the live surfaces that carry the old name. */
function carriers() {
  const r = spawnSync('git', ['-C', ROOT, 'grep', '-l', '-F', OLD, '--', ...LIVE], { encoding: 'utf8' });
  assert.ok(r.status === 0 || r.status === 1, r.stderr);
  return r.stdout.split('\n').filter(Boolean).filter((f) => !HISTORY.some((h) => h.test(f)));
}

/** The occurrences of the old name left once struck spans and rename notes are removed. @param {string} text */
function live(text) {
  const unstruck = text.split('~~').filter((_, i) => i % 2 === 0).join('');
  return unstruck.replace(NOTE, '').split('\n').filter((l) => l.includes(OLD));
}

test('the method carries harness-engineer.md and no agents-lead.md (#699)', () => {
  assert.ok(fs.existsSync(path.join(SOURCE, 'agents', 'harness-engineer.md')));
  assert.ok(!fs.existsSync(path.join(SOURCE, 'agents', 'agents-lead.md')));
  assert.match(read(path.join(SOURCE, 'agents', 'harness-engineer.md')), /^---\nname: "harness-engineer"\n/);
});

test('no live surface names agents-lead outside struck history or a rename note (#699)', () => {
  /** @type {string[]} */
  const found = [];
  for (const f of carriers()) for (const l of live(read(path.join(ROOT, f)))) found.push(f + ': ' + l.trim().slice(0, 160));
  assert.deepEqual(found, []);
});

test('the grep rule itself: a live mention is found, a struck one and a rename note are not', () => {
  assert.deepEqual(live('see `agents-lead` here'), ['see `agents-lead` here']);
  assert.deepEqual(live('~~the `agents-lead` lens~~ the harness-engineer lens'), []);
  assert.deepEqual(live('~~a\nmulti-line `agents-lead`\nstrike~~ kept'), []);
  assert.deepEqual(live('named `agents-lead` until #699'), []);
  assert.deepEqual(live('named agents-lead until mhw#699, and agents-lead again'), ['named , and agents-lead again']);
});

test('install removes an earlier install\'s agents-lead copy from each agent harness (#699)', () => {
  // An earlier method: the same agent under the old name, rendered and installed by this renderer.
  const old = sourceCopy('old-method');
  const body = read(path.join(old, 'agents', 'harness-engineer.md')).replace('name: "harness-engineer"', 'name: "agents-lead"');
  fs.writeFileSync(path.join(old, 'agents', 'agents-lead.md'), body);
  fs.rmSync(path.join(old, 'agents', 'harness-engineer.md'));
  const home = methodHome('rename');
  let r = home.run(['--mode=install', '--source=' + old]);
  assert.equal(r.code, 0, r.out);
  const before = ['.claude/agents/agents-lead.md', '.codex/agents/agents-lead.toml', '.kiro/agents/agents-lead.json'];
  for (const rel of before) assert.ok(fs.existsSync(home.p(rel)), 'installed by the earlier method: ' + rel);
  r = home.run(['--mode=install']);
  assert.equal(r.code, 0, r.out);
  for (const rel of before) {
    assert.ok(!fs.existsSync(home.p(rel)), 'removed: ' + rel);
    assert.ok(r.out.includes('REMOVED ' + home.p(rel)), rel + '\n' + r.out);
  }
  for (const rel of ['.claude/agents/harness-engineer.md', '.codex/agents/harness-engineer.toml', '.kiro/agents/harness-engineer.json']) {
    assert.ok(fs.existsSync(home.p(rel)), 'installed: ' + rel);
  }
});
