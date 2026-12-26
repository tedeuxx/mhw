// revert-check (ADR-0081): it must tell a change that a test asserts from one that none does, and leave the checkout as it found it.
import '../helpers/isolate.js';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { BUDGET_MS, check, real, sort } from '../../.github/scripts/revert-check.js';
import { onPath } from '../../src/lib/onpath.js';

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'phw-revert-'));
after(() => fs.rmSync(work, { recursive: true, force: true }));
const git = onPath('git', process.env);

test('sources and tests are told apart', () => {
  assert.deepEqual(sort(['src/a.js', 'test/a.test.js', 'test/gone.test.js', 'test/helpers/h.js', 'docs/x.md', 'method/skills/x/SKILL.md'], (f) => f !== 'test/gone.test.js'),
    { tests: ['test/a.test.js'], sources: ['src/a.js', 'method/skills/x/SKILL.md'] });
});

describe('the report', () => {
  /** @param {import('../../.github/scripts/revert-check.js').Colour} whole @param {number} [step] */
  const act = (whole, step = 0) => {
    let t = 0;
    return { colour: () => whole, without: (/** @type {string} */ f) => (f === 'a' ? /** @type {const} */ ('red') : f === 'b' ? 'green' : 'timeout'), now: () => (t += step) };
  };
  test('it names what was noticed, what was not, and a run cut short as neither', () => {
    const r = check({ sources: ['a', 'b', 'c'], tests: ['t'] }, act('green')).join('\n');
    assert.match(r, /^noticed +"a"\nNOT NOTICED +"b"\ncut short +"c"$/m);
  });
  test('it judges nothing without a changed test, or when the tests are red already', () => {
    assert.match(check({ sources: ['a'], tests: [] }, act('green')).join('\n'), /NO TEST CHANGED/);
    const red = check({ sources: ['a'], tests: ['t'] }, act('red')).join('\n');
    assert.match(red, /NOT JUDGED/);
    assert.doesNotMatch(red, /noticed/);
  });
  test('past the budget it lists what it did not try', () => {
    assert.match(check({ sources: ['a', 'b'], tests: ['t'] }, act('green', BUDGET_MS)).join('\n'), /^noticed +"a"\nnot tried +"b"$/m);
  });
});

test('on a real history: a change, a new file, a deleted one, and the checkout left as it was', { skip: !git }, () => {
  const g = (/** @type {string[]} */ ...a) => {
    const p = spawnSync(/** @type {string} */ (git), ['-C', work, '-c', 'user.name=t', '-c', 'user.email=t@localhost', '-c', 'commit.gpgsign=false', ...a], { encoding: 'utf8' });
    assert.equal(p.status, 0, p.stderr);
    return p.stdout.trim();
  };
  const put = (/** @type {string} */ f, /** @type {string} */ s) => { fs.mkdirSync(path.dirname(path.join(work, f)), { recursive: true }); fs.writeFileSync(path.join(work, f), s); };
  put('package.json', '{"type":"module"}\n');
  put('test/helpers/isolate.js', '');
  put('src/asserted.js', 'export const v = 1;\n');
  put('src/silent.js', 'export const w = 1;\n');
  put('src/gone.js', '');
  g('init', '-q');
  g('add', '-A');
  g('commit', '-qm', 'base');
  const base = g('rev-parse', 'HEAD');
  put('src/asserted.js', 'export const v = 2;\n');
  put('src/silent.js', 'export const w = 2;\n');
  put('src/new.js', 'export const n = 1;\n');
  fs.rmSync(path.join(work, 'src/gone.js'));
  put('test/a.test.js', `import { test } from 'node:test'; import assert from 'node:assert'; import fs from 'node:fs';
import { v } from '../src/asserted.js'; import { n } from '../src/new.js';
test('x', () => { assert.equal(v, 2); assert.equal(n, 1); assert.ok(!fs.existsSync(new URL('../src/gone.js', import.meta.url))); });\n`);
  g('add', '-A');
  g('commit', '-qm', 'head');
  // A test runner started inside another reports to it and exits 0 whatever happens.
  const inherited = process.env.NODE_TEST_CONTEXT;
  delete process.env.NODE_TEST_CONTEXT;
  try {
    const r = real(work, base).join('\n');
    for (const f of ['asserted', 'new', 'gone']) assert.match(r, new RegExp('^noticed +"src/' + f + '\\.js"$', 'm'), r);
    assert.match(r, /^NOT NOTICED +"src\/silent\.js"$/m);
    assert.equal(g('status', '--porcelain'), '');
  } finally {
    if (inherited !== undefined) process.env.NODE_TEST_CONTEXT = inherited;
  }
  assert.throws(() => real(work, '--output=x'), /full base commit/);
});
