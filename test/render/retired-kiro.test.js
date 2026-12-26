// What the Codex and Kiro cleanup keeps of the Kiro renderer (src/render/retired-kiro.js): its YAML subset reader
// (src/lib/yaml-subset.js), held to the results recorded from the Python original (test/golden/S11/reader.json), and
// Kiro's own lock. Throwaway directories only; no Kiro runs here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { parse, scalar, Refuse, splitlines, notAString } from '../../src/lib/yaml-subset.js';
import { withKiroLock, permissionsPath, LOCK_WAIT } from '../../src/render/retired-kiro.js';
import { pyOSError } from '../../src/lib/py-os.js';
import { readGolden } from '../helpers/golden.js';

/** What a reader answers: its value, or why it refused. @param {string} key @param {() => unknown} fn */
function answer(key, fn) {
  try {
    return { [key]: fn() };
  } catch (e) {
    if (!(e instanceof Refuse)) throw e;
    return { refuse: e.message };
  }
}

test('reader: every recorded document and scalar reads, or is refused, as it was recorded', () => {
  /** @type {{ reader: Array<{ text: string }>, scalars: Array<{ text: string }> }} */
  const golden = readGolden('S11', 'reader.json');
  assert.ok(golden.reader.length > 100 && golden.scalars.length > 50, golden.reader.length + ' ' + golden.scalars.length);
  for (const { text, ...want } of golden.reader) assert.deepEqual(answer('doc', () => parse(text)), want, JSON.stringify(text));
  for (const { text, ...want } of golden.scalars) assert.deepEqual(answer('value', () => scalar(text, 7)), want, JSON.stringify(text));
});

test('reader: the vendor examples read (kiro.dev/docs/permissions, 2026-10-11)', () => {
  const doc = parse('rules:\n  - capability: fs_write\n    match: ["*.env", "*.pem", "*.key"]\n    effect: deny\n'
    + '  - capability: shell\n    match: ["rm -rf *", "sudo *"]\n    effect: deny\n  - capability: fs_read\n    effect: allow\n');
  assert.deepEqual(doc.rules[1], { capability: 'shell', effect: 'deny', match: ['rm -rf *', 'sudo *'] });
  assert.deepEqual(doc.rules[2], { capability: 'fs_read', effect: 'allow' });
});

test('reader: compact sequences read', () => {
  assert.deepEqual(parse('rules:\n- capability: shell\n  match:\n  - git *\n  effect: allow\n').rules,
    [{ capability: 'shell', effect: 'allow', match: ['git *'] }]);
});

test('reader: an empty file, and policies', () => {
  assert.deepEqual(parse(''), { rules: [], policies: null });
  assert.deepEqual(parse('policies: [read-only]\nrules: []\n'), { rules: [], policies: ['read-only'] });
});

test('reader: what Kiro would reject, and what is outside the subset, is refused', () => {
  for (const bad of ['rules:\n  - capability: shell\n    effect: deny\n    note: x\n', 'rules:\n  - capability: shell\n    effect: block\n',
    'rules:\n  - effect: deny\n', 'rules:\n  - &a capability: shell\n    effect: deny\n', 'rules:\n  - capability: shell\n    match: [*x]\n    effect: deny\n',
    'rules:\n  - {capability: shell, effect: deny}\n', 'rules:\n  - capability: shell\n    match: |\n      x\n    effect: deny\n',
    'rules:\n  - capability: true\n    effect: deny\n', 'other: 1\nrules: []\n', 'rules: 3\n']) {
    assert.throws(() => parse(bad), Refuse, bad);
  }
});

test('reader: every YAML 1.1 implicit type is refused, never re-quoted (PR #150 QA B1)', () => {
  const rows = [['bool', 'Yes'], ['bool', 'OFF'], ['float', '1.5e3'], ['float', '-.INF'], ['float', '190:20:30.15'], ['int', '0x1F'],
    ['int', '0b1010'], ['int', '190:20:30'], ['int', '685_230'], ['int', '02472256'], ['merge', '<<'], ['null', '~'], ['null', 'NULL'],
    ['timestamp', '2026-10-11'], ['timestamp', '2001-12-14t21:59:43.10-05:00'], ['timestamp', '2001-12-14T21:59:43.10Z'],
    ['timestamp', '2001-12-14 21:59:43.10 -5'], ['value', '=']];
  for (const [typ, tok] of rows) {
    assert.throws(() => scalar(tok, 1), Refuse, typ + ' ' + tok);
    assert.throws(() => parse('rules:\n  - capability: shell\n    match:\n      - ' + tok + '\n    effect: deny\n'), Refuse, typ + ' ' + tok + ' in a document');
  }
  assert.equal(scalar('git *', 1), 'git *');
});

test('reader: a plain scalar that is not a string is refused in every position; a string is kept (PR #150 advisory 2)', () => {
  for (const tok of ['.5', '1e3', '0x1F', '0o7', '0b101', '.inf', '-.INF', '.nan', '.NaN', '~', 'null', 'NULL', 'nUlL', 'true', 'TrUe', 'FALSE', 'yes',
    'Off', '1_000', '-1', '+.5', '1.', '12:30', '3E-2']) {
    for (const doc of ['rules:\n  - capability: ' + tok + '\n    effect: deny\n', 'rules:\n  - capability: shell\n    match: [' + tok + ']\n    effect: deny\n',
      'rules:\n  - capability: shell\n    match:\n      - ' + tok + '\n    effect: deny\n']) {
      assert.throws(() => parse(doc), Refuse, doc);
    }
  }
  for (const tok of ['git *', 'e5', 'v1.2', 'true-ish', '1a', '.', 'nullx', '~/x']) {
    assert.deepEqual(parse('rules:\n  - capability: shell\n    match:\n      - ' + tok + '\n    effect: deny\n').rules[0].match, [tok]);
  }
});

test('reader: splitlines and the implicit-type check follow Python', () => {
  assert.deepEqual(splitlines('a\r\nb\rc\nd\x85e f g\vh\fi\x1cj\x1dk\x1el\x1fm\n'), ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l\x1fm']);
  assert.deepEqual(splitlines(''), []);
  assert.deepEqual(splitlines('\n'), ['']);
  assert.deepEqual(splitlines('a\n\n'), ['a', '']);
  assert.equal(notAString('2026-01-01t01:00:00'), true);
  assert.equal(notAString('2026-01-01 01:00:00'), true);
  assert.equal(notAString('2026-01-01x01:00:00'), false);
});

// --- Kiro's lock ------------------------------------------------------------------------------------------

/** A throwaway HOME with a permissions.yaml, unless bare. @param {import('node:test').TestContext} t @param {boolean} [bare] */
function fresh(t, bare = false) {
  const home = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'phw-kiro-')));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const env = { HOME: home, USERPROFILE: home };
  const file = permissionsPath(env);
  if (!bare) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, 'rules: []\n');
  }
  return { home, env, file, lock: file + '.lock' };
}

test('lock: a held lock refuses, runs nothing and is never taken away; released, the next run takes it and releases it', (t) => {
  const h = fresh(t);
  fs.mkdirSync(h.lock);
  let ran = false;
  assert.throws(() => withKiroLock(h.file, h.env, () => { ran = true; }), (e) => e instanceof Refuse && e.message.includes('lock ' + h.lock + ' is held'));
  assert.equal(ran, false);
  assert.ok(fs.statSync(h.lock).isDirectory());
  fs.rmdirSync(h.lock);
  assert.equal(withKiroLock(h.file, h.env, () => fs.statSync(h.lock).isDirectory()), true);
  assert.ok(!fs.existsSync(h.lock));
});

test('lock: a lock Kiro reclaimed is never removed, and one already gone is no error', (t) => {
  const h = fresh(t);
  withKiroLock(h.file, h.env, () => {
    const other = path.join(h.home, 'kiro-made-this'); // made before ours goes, so its inode differs
    fs.mkdirSync(other);
    fs.rmdirSync(h.lock);
    fs.renameSync(other, h.lock);
  });
  assert.ok(fs.statSync(h.lock).isDirectory());
  fs.rmdirSync(h.lock);
  assert.equal(withKiroLock(h.file, h.env, () => {
    fs.rmdirSync(h.lock);
    return 7;
  }), 7);
});

test('lock: a release that fails after a good edit is no crash', (t) => {
  const h = fresh(t);
  assert.equal(withKiroLock(h.file, h.env, () => {
    fs.writeFileSync(path.join(h.lock, 'kiro-pid'), 'x');
    return 'ran';
  }), 'ran');
});

test('lock: no settings directory, no lock and no directory made', (t) => {
  const h = fresh(t, true);
  assert.equal(withKiroLock(h.file, h.env, () => fs.existsSync(path.dirname(h.file))), false);
  assert.ok(!fs.existsSync(path.dirname(h.file)));
});

test('lock: a lock released in time is waited for', async (t) => {
  const h = fresh(t);
  fs.mkdirSync(h.lock);
  const holder = spawn(process.execPath, ['-e', 'setTimeout(() => require("node:fs").rmdirSync(process.argv[1]), 500)', h.lock]);
  assert.equal(withKiroLock(h.file, h.env, () => 'ran'), 'ran');
  await new Promise((resolve) => holder.on('close', resolve));
  assert.ok(!fs.existsSync(h.lock));
});

/** withKiroLock with mkdir answering EPERM for the lock the first `times` times. @param {import('node:test').TestContext} t @param {string} platform @param {number} times */
function lockUnderEperm(t, platform, times) {
  const h = fresh(t);
  const eperm = Object.assign(new Error('EPERM: operation not permitted, mkdir'), { code: 'EPERM' });
  const real = fs.mkdirSync;
  let calls = 0;
  t.mock.method(fs, 'mkdirSync', (/** @type {string} */ p, /** @type {any} */ o) => {
    if (!String(p).endsWith('.lock')) return real(p, o);
    calls++;
    if (calls <= times) throw eperm;
    return real(p, o);
  });
  return { h, eperm, take: () => withKiroLock(h.file, h.env, () => 'ran', platform), calls: () => calls };
}

test('lock: on Windows an EPERM from mkdir is waited out like a held lock', (t) => {
  const l = lockUnderEperm(t, 'win32', 2);
  assert.equal(l.take(), 'ran');
  assert.equal(l.calls(), 3);
  assert.ok(!fs.existsSync(l.h.lock)); // released
});

test('lock: on Windows an EPERM that lasts ends in that error at the deadline, not in "is held"', (t) => {
  const l = lockUnderEperm(t, 'win32', Infinity);
  const from = performance.now();
  assert.throws(l.take, (e) => e === l.eperm);
  assert.ok(performance.now() - from >= LOCK_WAIT);
  assert.ok(l.calls() > 1);
});

test('lock: elsewhere an EPERM from mkdir is thrown at once', (t) => {
  const l = lockUnderEperm(t, 'linux', Infinity);
  assert.throws(l.take, (e) => e === l.eperm);
  assert.equal(l.calls(), 1);
});

test('errors: an OSError prints as CPython prints it', () => {
  assert.equal(pyOSError({ code: 'ENOENT' }, '/a\'b').message, '[Errno 2] No such file or directory: "/a\'b"');
  assert.equal(pyOSError({ code: 'EACCES' }).cls, 'PermissionError');
  assert.equal(pyOSError({ code: 'ENOTEMPTY', errno: -66, message: 'm' }).message, '[Errno 66] m');
  assert.equal(pyOSError({ code: 'ENOTEMPTY', message: 'm' }).message, '[Errno 0] m');
});
