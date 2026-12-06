// The roll-back of an install that stopped part-way (#551, slice (b) of #428): `mhw install`, on finding the
// newest incomplete run, rolls it back from its backups after one confirmation and verifies each restored
// target. No seventh command (the owner's ruling on #551). Throwaway HOMEs and admin roots only
// (WORKSTATION_MANAGED_ROOT, so no sudo ever runs).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { throwawayHome, harnessPath, which } from '../helpers/home.js';
import { install, offerRollback } from '../../src/commands/install.js';
import { uninstall } from '../../src/commands/uninstall.js';
import { RUN_FILE, journalDir, openRun, readRun, incompleteRun, append } from '../../src/lib/journal.js';
import { planRollback, applyRollback, recordRollback, pidAlive } from '../../src/lib/rollback.js';

const POSIX = process.platform !== 'win32';
const JQ = !!which('jq');
const BIN = path.resolve(import.meta.dirname, '..', '..', 'bin', 'mhw.js');
const cleanups = /** @type {Array<() => void>} */ ([]);
after(() => cleanups.forEach((c) => c()));
const sha = (/** @type {string} */ s) => crypto.createHash('sha256').update(s).digest('hex');

/** A throwaway HOME and admin root, and an environment naming only them. @param {string} label */
function box(label) {
  const h = throwawayHome(label);
  cleanups.push(h.cleanup);
  const env = { PATH: harnessPath(), HOME: h.home, TMPDIR: path.join(h.dir, 'tmp'), WORKSTATION_MANAGED_ROOT: h.root, SHELL: '/bin/sh',
    LANG: 'C.UTF-8', WORKSTATION_OVERLAY: 'none', MHW_NODE: process.execPath, MHW_CMD: './mhw' };
  return { ...h, env };
}

/** An Io that keeps what it is given. */
function sink() {
  const s = { text: '', io: /** @type {import('../../src/lib/lifecycle.js').Io} */ ({ out: (t) => { s.text += t; }, err: (t) => { s.text += t; }, tty: false }) };
  return s;
}

/** Every regular file under the dirs, with its digest, the journal left out. @param {string[]} dirs */
function snapshot(dirs) {
  /** @type {Map<string, string>} */
  const m = new Map();
  for (const d of dirs) {
    if (!fs.existsSync(d)) continue;
    for (const e of fs.readdirSync(d, { recursive: true, withFileTypes: true })) {
      const p = path.join(e.parentPath, e.name);
      if (!e.isFile() || p.includes(path.sep + 'journal' + path.sep)) continue;
      m.set(p, sha(fs.readFileSync(p, 'latin1')));
    }
  }
  return m;
}

/** @param {Map<string, string>} a @param {Map<string, string>} b @param {string} strip */
function differ(a, b, strip) {
  return [...new Set([...a.keys(), ...b.keys()])].filter((p) => a.get(p) !== b.get(p)).map((p) => p.replace(strip, '')).sort();
}

/** A hand-made run: its file, and an env whose MHW_JOURNAL is it. @param {ReturnType<typeof box>} b */
function run(b) {
  const r = openRun(b.env, 'install', new Date('2026-01-01T00:00:00.000Z'));
  assert.ok(r.file);
  return r.file;
}

/** Record one write the way journaled() does, and do it. @param {string} file @param {string} p @param {string | null} content @param {string} [op] */
function wrote(file, p, content, op = 'write') {
  const before = fs.existsSync(p) ? sha(fs.readFileSync(p, 'latin1')) : null;
  append(file, { event: 'intent', op, path: p, before });
  if (content === null) fs.rmSync(p, { force: true });
  else fs.writeFileSync(p, content);
  append(file, { event: 'done', op, path: p, after: content === null ? null : sha(content) });
}

/**
 * A run that backed up a settings file, rewrote it, created a new file, and then stopped (no end line):
 * the station before it, and the paths.
 * @param {ReturnType<typeof box>} b
 */
function stoppedRun(b) {
  const file = run(b);
  const settings = path.join(b.home, 'settings.json');
  const created = path.join(b.home, 'new.md');
  fs.writeFileSync(settings, '{"mine": 1}\n');
  const before = snapshot([b.home, b.root]);
  wrote(file, settings + '.pmhwc-backup', '{"mine": 1}\n', 'backup');
  wrote(file, settings, '{"mine": 1, "mhw": 2}\n');
  wrote(file, created, 'generated\n');
  return { file, settings, created, before };
}

test('the plan restores from a backup, removes what the run created, and the result verifies (#551)', () => {
  const b = box('rb-plan');
  const r = stoppedRun(b);
  const plan = planRollback(r.file);
  const by = Object.fromEntries(plan.targets.map((t) => [t.path.replace(b.home, '~'), t.action]));
  assert.deepEqual(by, { '~/settings.json.pmhwc-backup': 'remove', '~/settings.json': 'restore', '~/new.md': 'remove' });
  const results = applyRollback(plan);
  assert.ok(results.every((x) => x.ok), JSON.stringify(results));
  assert.deepEqual(differ(r.before, snapshot([b.home, b.root]), b.dir), []);
  const rec = recordRollback(r.file, results);
  assert.deepEqual([rec.outcome, rec.restored, rec.removed, rec.left], ['rolled-back', 1, 2, 0]);
  assert.equal(incompleteRun(b.env), null, 'a run rolled back is no longer named');
});

test('never overwrites a file changed after the run stopped; a partial roll-back keeps the run named', () => {
  const b = box('rb-changed');
  const r = stoppedRun(b);
  fs.writeFileSync(r.created, 'the owner edited it afterwards\n');
  const results = applyRollback(planRollback(r.file));
  const created = results.find((x) => x.path === r.created);
  assert.equal(created?.action, 'left');
  assert.match(String(created?.why), /changed after the run stopped/);
  assert.equal(fs.readFileSync(r.created, 'utf8'), 'the owner edited it afterwards\n');
  // The control: the other targets are restored.
  assert.equal(fs.readFileSync(r.settings, 'utf8'), '{"mine": 1}\n');
  const rec = recordRollback(r.file, results);
  assert.deepEqual([rec.outcome, rec.left], ['partial', 1]);
  assert.equal(incompleteRun(b.env)?.left, 1);
});

test('a backup no longer holding the earlier content is not restored from', () => {
  const b = box('rb-nobackup');
  const r = stoppedRun(b);
  fs.writeFileSync(r.settings + '.pmhwc-backup', 'replaced\n');
  const t = planRollback(r.file).targets.find((x) => x.path === r.settings);
  // The backup is no longer content the run recorded for it, so it is left too; the settings file has no source.
  assert.equal(t?.action, 'left');
  assert.match(String(t?.why), /no backup of its earlier content/);
});

test('system-wide files root wrote (op apply) are left, and make the roll-back partial', () => {
  const b = box('rb-admin');
  const file = run(b);
  const floor = path.join(b.root, 'managed-settings.json');
  append(file, { event: 'intent', op: 'apply', path: floor, before: null });
  fs.writeFileSync(floor, '{}\n');
  append(file, { event: 'done', op: 'apply', path: floor, after: sha('{}\n') });
  const user = path.join(b.home, 'x.md');
  wrote(file, user, 'x\n');
  const plan = planRollback(file);
  assert.deepEqual(plan.admin, [floor]);
  assert.ok(!plan.targets.some((t) => t.path === floor));
  const s = sink();
  assert.equal(offerRollback(/** @type {any} */ (incompleteRun(b.env)), './mhw', true, false, b.env, s.io, () => true), 1, s.text);
  assert.ok(fs.existsSync(floor), 'a system-wide file was removed');
  assert.equal(fs.existsSync(user), false);
  assert.match(s.text, /LEFT {5}1 system-wide file\(s\)/);
  assert.match(s.text, /Rolled back in part:/);
  assert.equal(incompleteRun(b.env)?.left, 1);
});

test('--yes and no terminal never roll back, never ask, and say so in one line', () => {
  for (const [asking, yes, why] of /** @type {const} */ ([[true, true, /--yes answers no question/], [false, false, /no terminal to ask in/], [false, true, /--yes/]])) {
    const b = box('rb-noask');
    const r = stoppedRun(b);
    const mid = snapshot([b.home, b.root]);
    const s = sink();
    let asked = 0;
    assert.equal(offerRollback(/** @type {any} */ (incompleteRun(b.env)), './mhw', asking, yes, b.env, s.io, () => { asked++; return true; }), null);
    assert.equal(asked, 0);
    assert.match(s.text, why);
    assert.match(s.text, /Not rolled back: a roll-back asks first/);
    assert.deepEqual(differ(mid, snapshot([b.home, b.root]), b.dir), []);
    assert.ok(incompleteRun(b.env), 'still named');
    assert.notDeepEqual(differ(r.before, mid, b.dir), []);
  }
});

test('declined: nothing is touched and the install goes on', () => {
  const b = box('rb-declined');
  stoppedRun(b);
  const mid = snapshot([b.home, b.root]);
  const s = sink();
  let asked = 0;
  assert.equal(offerRollback(/** @type {any} */ (incompleteRun(b.env)), './mhw', true, false, b.env, s.io, () => { asked++; return false; }), null);
  assert.equal(asked, 1);
  assert.match(s.text, /Not rolled back\.\n/);
  assert.deepEqual(differ(mid, snapshot([b.home, b.root]), b.dir), []);
});

test('a run whose process is still alive is not offered', () => {
  const b = box('rb-alive');
  stoppedRun(b);
  const stopped = /** @type {any} */ ({ ...incompleteRun(b.env), pid: process.ppid });
  assert.ok(pidAlive(process.ppid));
  assert.equal(pidAlive(process.pid), false, 'this process is never "another run"');
  const s = sink();
  let asked = 0;
  assert.equal(offerRollback(stopped, './mhw', true, false, b.env, s.io, () => { asked++; return true; }), null);
  assert.equal(asked, 0);
  assert.match(s.text, /is still running, so it is not offered/);
});

test('a run with nothing left to undo is recorded as rolled back without a question', () => {
  const b = box('rb-nothing');
  const file = run(b);
  const p = path.join(b.home, 'f');
  wrote(file, p, 'x\n');
  fs.rmSync(p);
  let asked = 0;
  assert.equal(offerRollback(/** @type {any} */ (incompleteRun(b.env)), './mhw', true, false, b.env, sink().io, () => { asked++; return true; }), null);
  assert.equal(asked, 0);
  assert.equal(readRun(file).at(-1)?.outcome, 'rolled-back');
  assert.equal(incompleteRun(b.env), null);
});

test('uninstall supersedes a stopped run: status no longer names it (lens advisory, PR #644)', { skip: (!POSIX || !JQ) && 'POSIX sh and jq' }, () => {
  const b = box('rb-uninstall');
  stoppedRun(b);
  assert.ok(incompleteRun(b.env));
  const s = sink();
  assert.equal(uninstall({ yes: true }, b.env, s.io, { asking: false, npm: false }), 0, s.text);
  assert.equal(incompleteRun(b.env), null);
  assert.equal(readRun(fs.readdirSync(journalDir(b.env)).filter((n) => RUN_FILE.test(n)).map((n) => path.join(journalDir(b.env), n))[0]).at(-1)?.event, 'superseded');
});

test('mhw install, killed part-way in a throwaway HOME, is rolled back by the next install after one y (#551)', { skip: (!POSIX || !JQ) && 'POSIX sh and jq' }, () => {
  const b = box('rb-interrupt');
  // The owner's own settings, which the install backs up and rewrites.
  fs.mkdirSync(path.join(b.home, '.claude'));
  fs.writeFileSync(path.join(b.home, '.claude', 'settings.json'), '{"note": "mine"}\n');
  const before = snapshot([b.home, b.root]);
  // The interrupt, at a fixed point mid-run: a module every node of the run preloads (NODE_OPTIONS reaches
  // each step) that, once its process has recorded the first finished write of ~/.claude/settings.json (the
  // backup of the owner's file is taken by then, and another step writes it later), kills the whole process
  // group (the top mhw install and every step under it), as a Ctrl+C or a closed terminal would.
  const preload = path.join(b.dir, 'interrupt.mjs');
  fs.writeFileSync(preload, "import fs from 'node:fs';\nconst w = fs.writeSync;\n"
    + "fs.writeSync = function (...a) {\n  const r = w.apply(this, a);\n"
    + "  if (typeof a[1] === 'string' && a[1].includes('\"event\":\"done\"') && a[1].includes('/.claude/settings.json\"')) process.kill(0, 'SIGKILL');\n"
    + "  return r;\n};\n");
  const env = { ...b.env, NODE_OPTIONS: '--import=' + preload };
  // detached: its own process group, so the kill reaches the run and never this test. spawnSync honours it
  // (normalizeSpawnArguments is shared with spawn) though its type does not list it.
  const p = spawnSync(process.execPath, [BIN, 'install', '--yes', '--no-admin'],
    /** @type {import('node:child_process').SpawnSyncOptionsWithStringEncoding} */ ({ env, detached: true, encoding: 'utf8', timeout: 120000 }));
  assert.equal(p.signal, 'SIGKILL', 'the run was not interrupted: ' + p.status + '\n' + p.stdout + p.stderr);
  const stopped = incompleteRun(b.env);
  assert.ok(stopped, 'the interrupted run is not named');
  assert.equal(readRun(stopped.file).some((e) => e.event === 'end'), false, 'an interrupted run has no end line');
  assert.ok(stopped.writes >= 3);
  const mid = snapshot([b.home, b.root]);
  assert.notDeepEqual(differ(before, mid, b.dir), [], 'the interrupted run changed nothing');
  // The next install, in a terminal: one question, y, and the roll-back. It stops there.
  const s = sink();
  let asked = 0;
  const code = install({ noAdmin: true }, b.env, s.io, { asking: true, ask: () => { asked++; return true; },
    run: () => { throw new Error('the install went on after the roll-back'); } });
  assert.equal(asked, 1);
  assert.equal(code, 0, s.text);
  assert.match(s.text, /Rolled back: \d+ file\(s\) are as they were before/);
  assert.match(s.text, /RESTORED .*\/\.claude\/settings\.json\n/);
  // Each restored target verified, and the whole station as it was before the run.
  assert.deepEqual(differ(before, snapshot([b.home, b.root]), b.dir), []);
  assert.equal(fs.readFileSync(path.join(b.home, '.claude', 'settings.json'), 'utf8'), '{"note": "mine"}\n');
  assert.equal(incompleteRun(b.env), null);
  const rec = readRun(stopped.file).at(-1);
  assert.equal(rec?.event, 'rollback');
  assert.equal(rec?.outcome, 'rolled-back');
  assert.equal(rec?.left, 0);
});


test('a restore whose bytes do not give the digest before the run is reported, not counted as restored', () => {
  const b = box('rb-verify');
  const p = path.join(b.home, 'f');
  fs.writeFileSync(p, 'now\n');
  const [r] = applyRollback({ targets: [{ path: p, before: sha('was\n'), action: 'restore', content: Buffer.from('not it\n'), mode: 0o600 }], admin: [] });
  assert.equal(r.ok, false);
  assert.match(String(r.why), /digest after the roll-back is not the one before the run/);
  // The control: the right bytes verify.
  const [ok] = applyRollback({ targets: [{ path: p, before: sha('was\n'), action: 'restore', content: Buffer.from('was\n'), mode: 0o600 }], admin: [] });
  assert.equal(ok.ok, true);
});

test('the roll-back question: only y or Y is yes; RETURN, n and end of input are no', { skip: !POSIX && 'POSIX' }, () => {
  const mod = path.resolve(import.meta.dirname, '..', '..', 'src', 'lib', 'lifecycle.js');
  const code = "import { askYes } from " + JSON.stringify(mod) + ";\n"
    + "process.exitCode = askYes('Roll back?', { out: () => {}, err: () => {} }) ? 0 : 1;\n";
  for (const [input, yes] of /** @type {const} */ ([['y\n', true], ['Y\n', true], ['\n', false], ['n\n', false], ['', false], ['yes\n', true], ['x\n', false]])) {
    const p = spawnSync(process.execPath, ['--input-type=module', '-e', code], { input, encoding: 'utf8', timeout: 30000 });
    assert.equal(p.status, yes ? 0 : 1, JSON.stringify(input) + ': ' + p.stderr);
  }
});

test('a file moved aside is put back, and the backup the move made (no intent of its own) is removed', () => {
  const b = box('rb-aside');
  const file = run(b);
  const f = path.join(b.home, 'old.md');
  const bak = f + '.pmhwc-backup';
  fs.writeFileSync(f, 'the owner wrote this\n');
  const before = snapshot([b.home, b.root]);
  // As install-user's moveAside records it: one intent for the file, a done with the backup it made.
  append(file, { event: 'intent', op: 'move-aside', path: f, before: sha('the owner wrote this\n') });
  fs.renameSync(f, bak);
  append(file, { event: 'done', op: 'move-aside', path: f, after: null, backup: bak, backup_sha256: sha('the owner wrote this\n') });
  const results = applyRollback(planRollback(file));
  assert.ok(results.every((r) => r.ok), JSON.stringify(results));
  assert.deepEqual(results.map((r) => [r.path.replace(b.home, '~'), r.action]), [['~/old.md', 'restore'], ['~/old.md.pmhwc-backup', 'remove']]);
  assert.deepEqual(differ(before, snapshot([b.home, b.root]), b.dir), []);
});
