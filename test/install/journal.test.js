// The write journal of `mhw install` (#550): every write recorded as it happens, paths and digests only,
// never content; `mhw status` names a run that stopped part-way and the command that rolls it back or
// finishes it (#551; the roll-back itself is test/install/rollback.test.js).
// Throwaway HOMEs and admin roots only (WORKSTATION_MANAGED_ROOT, so no sudo ever runs).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { throwawayHome, harnessPath, which } from '../helpers/home.js';
import { install } from '../../src/commands/install.js';
import { show } from '../../src/lib/lifecycle.js';
import { prepare, processTarget, finish } from '../../src/commands/install-user.js';
import * as st from '../../src/commands/status.js';
import {
  JOURNAL_ENV, JOURNAL_NOTE, KEEP, RUN_FILE, journalDir, openRun, closeRun, journaled, readRun, incompleteRun, digest,
} from '../../src/lib/journal.js';

const POSIX = process.platform !== 'win32';
const JQ = !!which('jq');
const cleanups = /** @type {Array<() => void>} */ ([]);
after(() => cleanups.forEach((c) => c()));
const sha = (/** @type {string} */ s) => crypto.createHash('sha256').update(s).digest('hex');

/** A throwaway HOME and admin root, and an environment naming only them. @param {string} label @param {Record<string, string>} [extra] */
function box(label, extra = {}) {
  const h = throwawayHome(label);
  cleanups.push(h.cleanup);
  const env = { PATH: harnessPath(), HOME: h.home, TMPDIR: path.join(h.dir, 'tmp'), WORKSTATION_MANAGED_ROOT: h.root, SHELL: '/bin/sh',
    LANG: 'C.UTF-8', WORKSTATION_OVERLAY: 'none', MHW_NODE: process.execPath, MHW_CMD: './mhw', ...extra };
  return { ...h, env };
}

/** An Io that keeps what it is given. */
function sink() {
  const s = { text: '', io: /** @type {import('../../src/lib/lifecycle.js').Io} */ ({ out: (t) => { s.text += t; }, err: (t) => { s.text += t; }, tty: false }) };
  return s;
}

/** Every regular file under the dirs, with its digest, the journal itself left out. @param {string[]} dirs */
function snapshot(dirs) {
  const m = new Map();
  for (const d of dirs) {
    if (!fs.existsSync(d)) continue;
    for (const e of fs.readdirSync(d, { recursive: true, withFileTypes: true })) {
      const p = path.join(e.parentPath, e.name);
      if (!e.isFile() || p.includes(path.sep + 'journal' + path.sep)) continue;
      m.set(p, crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex'));
    }
  }
  return m;
}

/** The newest run file of env's journal. @param {Record<string, string>} env */
function newest(env) {
  const runs = fs.readdirSync(journalDir(env)).filter((n) => RUN_FILE.test(n)).sort();
  return path.join(journalDir(env), runs[runs.length - 1]);
}

const KEYS = /** @type {Record<string, string[]>} */ ({
  begin: ['event', 'schema', 'command', 'started', 'pid'],
  intent: ['event', 'op', 'path', 'before'],
  done: ['event', 'op', 'path', 'after', 'backup', 'backup_sha256'],
  failed: ['event', 'op', 'path', 'after', 'error'],
  end: ['event', 'code', 'outcome', 'ended'],
});

test('a run: begin, intent before the write, done after it with digests, end; nothing without an open run', () => {
  const b = box('journal-unit');
  const target = path.join(b.home, 'f.txt');
  // Without MHW_JOURNAL the write runs and nothing is recorded.
  assert.equal(journaled('write', target, () => { fs.writeFileSync(target, 'one'); return 7; }, { env: b.env }), 7);
  assert.equal(fs.existsSync(journalDir(b.env)), false);
  const r = openRun(b.env, 'install');
  assert.ok(r.file);
  // POSIX modes only: Windows reports 0o666 for any writable file.
  if (POSIX) assert.equal(fs.statSync(r.file).mode & 0o777, 0o600);
  const env = { ...b.env, [JOURNAL_ENV]: r.file };
  const bak = target + '.bak';
  journaled('write', target, () => { fs.copyFileSync(target, bak); fs.writeFileSync(target, 'two'); }, { env, backup: bak });
  assert.throws(() => journaled('write', target, () => { throw Object.assign(new Error('x'), { code: 'EACCES' }); }, { env }), /x/);
  const e = readRun(r.file);
  assert.deepEqual(e.map((x) => x.event), ['begin', 'intent', 'done', 'intent', 'failed']);
  assert.deepEqual(e[1], { event: 'intent', op: 'write', path: target, before: sha('one') });
  assert.deepEqual(e[2], { event: 'done', op: 'write', path: target, after: sha('two'), backup: bak, backup_sha256: sha('one') });
  assert.deepEqual(e[4], { event: 'failed', op: 'write', path: target, after: sha('two'), error: 'EACCES' });
  // No end line: the run stopped part-way.
  const inc = incompleteRun(b.env);
  assert.ok(inc);
  assert.equal(inc.file, r.file);
  assert.equal(inc.writes, 1);
  assert.equal(inc.open, 0);
  closeRun(r.file, 0, 'complete');
  assert.equal(incompleteRun(b.env), null);
});

test('an intent with no done is counted as begun and not finished; outcomes: incomplete names the run, partly does not', () => {
  const b = box('journal-outcome');
  const r = openRun(b.env, 'install', new Date('2026-01-01T00:00:00.000Z'));
  assert.ok(r.file);
  fs.appendFileSync(r.file, JSON.stringify({ event: 'intent', op: 'write', path: '/x', before: null }) + '\n{"event":"do');
  assert.deepEqual({ ...incompleteRun(b.env), file: '' }, { file: '', started: '2026-01-01T00:00:00.000Z', writes: 0, open: 1, pid: process.pid, left: 0 });
  fs.appendFileSync(r.file, '\n');
  closeRun(r.file, 1, 'incomplete');
  assert.ok(incompleteRun(b.env));
  const p = openRun(b.env, 'install', new Date('2026-01-02T00:00:00.000Z'));
  assert.ok(p.file);
  closeRun(p.file, 1, 'partly');
  assert.equal(incompleteRun(b.env), null, 'a newer finished run hides the older incomplete one');
});

test('the journal keeps the newest KEEP runs', () => {
  const b = box('journal-prune');
  for (let i = 0; i < KEEP + 3; i++) {
    const r = openRun(b.env, 'install', new Date(Date.UTC(2026, 0, 1, 0, 0, i)));
    assert.ok(r.file);
  }
  const runs = fs.readdirSync(journalDir(b.env)).sort();
  assert.equal(runs.length, KEEP);
  assert.match(runs[0], /^20260101T000003000Z-/);
});

test('mhw install records every write as it happens, paths and digests only, never content (#550)', { skip: (!POSIX || !JQ) && 'POSIX sh and jq' }, () => {
  const sentinel = 'JOURNAL-SENTINEL-' + crypto.randomBytes(8).toString('hex');
  const b = box('journal-install');
  const overlay = path.join(b.dir, 'overlay');
  fs.mkdirSync(overlay);
  fs.writeFileSync(path.join(overlay, 'AGENTS.md'), '\n' + sentinel + '\n');
  // The model defaults too, so their step writes (src/render/model-defaults.js).
  fs.copyFileSync(path.resolve(import.meta.dirname, '..', '..', 'overlay', 'model-defaults.json'), path.join(overlay, 'model-defaults.json'));
  const env = { ...b.env, WORKSTATION_OVERLAY: overlay };
  fs.mkdirSync(path.join(b.home, '.claude'));
  fs.writeFileSync(path.join(b.home, '.claude', 'settings.json'), '{"note": "' + sentinel + '"}\n');
  const before = snapshot([b.home, b.root]);
  const s = sink();
  assert.equal(install({ yes: true, verbose: true, method: true }, env, s.io, { asking: false }), 0, s.text);
  const changed = [...snapshot([b.home, b.root])].filter(([p, d]) => before.get(p) !== d).map(([p]) => p);
  const file = newest(env);
  const text = fs.readFileSync(file, 'utf8');
  // The control: the sentinel was written to the station, in the brief and in the settings backup.
  assert.ok(fs.readFileSync(path.join(b.home, '.claude', 'CLAUDE.md'), 'utf8').includes(sentinel));
  assert.ok(changed.length > 10);
  // No content: the sentinel is nowhere in the journal, and every line carries only its event's keys.
  assert.ok(!text.includes(sentinel), 'the journal carries file content');
  const entries = readRun(file);
  assert.equal(entries.length, text.trim().split('\n').length);
  for (const e of entries) {
    for (const k of Object.keys(e)) assert.ok(KEYS[e.event]?.includes(k), 'unexpected key ' + k + ' in ' + JSON.stringify(e));
    for (const k of ['before', 'after', 'backup_sha256']) if (k in e) assert.ok(e[k] === null || /^[0-9a-f]{64}$/.test(String(e[k])), k);
    if ('path' in e) assert.ok(path.isAbsolute(String(e.path)));
  }
  assert.equal(entries[0].event, 'begin');
  assert.deepEqual(entries[entries.length - 1].event === 'end' && [entries[entries.length - 1].code, entries[entries.length - 1].outcome], [0, 'complete']);
  // Every file the run changed, in HOME and in the admin root, is recorded with its digest after the write.
  /** @type {Map<string, unknown>} */
  const after = new Map();
  for (const e of entries.filter((x) => x.event === 'done')) {
    after.set(String(e.path), e.after);
    if (e.backup) after.set(String(e.backup), e.backup_sha256);
  }
  const now = snapshot([b.home, b.root]);
  for (const p of changed) {
    assert.ok(after.has(p), 'not recorded: ' + p.replace(b.dir, ''));
    assert.equal(after.get(p), now.get(p) ?? null, 'digest after: ' + p.replace(b.dir, ''));
  }
  // A file written twice in one run (settings.json: the hooks, then the allow list) is recorded twice: each
  // line the steps print for a write has its own done entry.
  /** @type {Map<string, number>} */
  const said = new Map();
  for (const l of s.text.split('\n')) {
    const m = /^\s*(?:WROTE|RESTAMPED|MERGED|CHANGED|REMOVED|UNMERGED)\s+(\/\S+?):?(?:\s|$)/.exec(l);
    if (m) said.set(m[1], (said.get(m[1]) || 0) + 1);
  }
  assert.ok((said.get(path.join(b.home, '.claude', 'settings.json')) || 0) >= 2, 'settings.json is written by two steps');
  for (const [p, n] of said) {
    const recorded = entries.filter((e) => e.event === 'done' && e.path === p).length;
    assert.ok(recorded >= n, p.replace(b.dir, '') + ': said ' + n + ' time(s), recorded ' + recorded);
  }
  // Only station files: every recorded path (and backup) is under HOME or the admin root, never the admin
  // stage's throwaway home under TMPDIR (lens B1 on PR #644).
  const station = (/** @type {unknown} */ p) => [b.home, b.root].some((d) => String(p).startsWith(d + path.sep));
  for (const e of entries.filter((x) => 'path' in x)) {
    assert.ok(station(e.path), 'not a station path: ' + String(e.path).replace(b.dir, ''));
    if (e.backup) assert.ok(station(e.backup), 'not a station backup: ' + String(e.backup).replace(b.dir, ''));
  }
  // Each intent comes before its done.
  const seen = new Set();
  for (const e of entries) {
    if (e.event === 'intent') seen.add(e.path);
    if (e.event === 'done') assert.ok(seen.has(e.path), 'done before intent: ' + e.path);
  }
  assert.equal(incompleteRun(env), null);
});

test('an install that stops part-way is named by mhw status, with the command that rolls it back or finishes it (#550)', { skip: (!POSIX || !JQ) && 'POSIX sh and jq' }, () => {
  const b = box('journal-stop');
  // A file where a harness directory must be: the user layer stops part-way.
  fs.writeFileSync(path.join(b.home, '.claude'), 'not a directory\n');
  const s = sink();
  assert.equal(install({ yes: true, noAdmin: true }, b.env, s.io, { asking: false }), 1, s.text);
  const end = readRun(newest(b.env)).at(-1);
  assert.equal(end?.event, 'end');
  assert.equal(end?.outcome, 'incomplete');
  const run = incompleteRun(b.env);
  assert.ok(run);
  st.useWordsOf(path.resolve(import.meta.dirname, '..', '..'));
  const W = st.words();
  const line = st.renderStatus(/** @type {st.Facts} */ ({
    source: 'none', user_stamps: {}, admin: false, admin_stamp: 'none', user_issues: 0, admin_issues: 0, user_lines: [], admin_lines: [],
    harnesses: {}, workspace: { name: '', root: '', carriers: [] }, plugins: [], brief: '', floor: '', hooks: '', key: null, runtime: '',
    install_run: run,
  })).find((l) => l.startsWith('  install run'));
  assert.ok(line);
  assert.match(line, /INCOMPLETE: the install started \S+ stopped part-way/);
  assert.ok(line.includes('; ' + W.fix + ' in a terminal offers to roll it back, or finishes it'), line);
  assert.ok(line.includes(newest(b.env)), line);
  // Run again once the cause is gone: the newest run finishes, and status names nothing.
  fs.rmSync(path.join(b.home, '.claude'));
  assert.equal(install({ yes: true, noAdmin: true }, b.env, sink().io, { asking: false }), 0);
  assert.equal(incompleteRun(b.env), null);
});

test('status: the incomplete-run line comes first, and the summary carries it on the workstation item', () => {
  const run = { file: '/h/j.jsonl', started: '2026-01-01T00:00:00.000Z', writes: 3, open: 1, pid: 0, left: 0 };
  st.useWordsOf(path.resolve(import.meta.dirname, '..', '..'));
  const W = st.words();
  assert.equal(st.installRunText(run), 'INCOMPLETE: the install started 2026-01-01T00:00:00.000Z stopped part-way after 3 recorded write(s)'
    + ' (1 begun, not finished); ' + W.fix + ' in a terminal offers to roll it back, or finishes it (journal: /h/j.jsonl)');
  // A partial roll-back (#551) is named on the same line.
  assert.match(st.installRunText({ ...run, left: 2 }), /\(1 begun, not finished\) \(a roll-back left 2 file\(s\) as they are\); /);
  const f = /** @type {st.Facts} */ ({
    source: 'none', user_stamps: {}, admin: false, admin_stamp: 'none', user_issues: 0, admin_issues: 0, user_lines: [], admin_lines: [],
    harnesses: { 'Claude Code': null }, workspace: { name: '', root: '', carriers: [] }, plugins: [], brief: '', floor: '', hooks: '', key: null,
    runtime: '',
  });
  assert.ok(!st.renderStatus(f).some((l) => l.startsWith('  install run')));
  assert.equal(st.renderStatus({ ...f, install_run: run })[1], '  install run      ' + st.installRunText(run));
  const summary = st.renderSummary({ ...f, install_run: run }, { HOME: '/h' });
  assert.ok(summary.length <= 11);
  assert.ok(summary.find((l) => l.startsWith('  workstation'))?.endsWith(' · INCOMPLETE INSTALL (' + W.fix + ' rolls it back or finishes it)'));
  assert.ok(!st.renderSummary(f, { HOME: '/h' }).some((l) => l.includes('INCOMPLETE')));
});

test('digest: a regular file only', () => {
  const b = box('journal-digest');
  assert.equal(digest(b.home), null);
  assert.equal(digest(path.join(b.home, 'absent')), null);
});

test('the journal directory: XDG_STATE_HOME when absolute, else ~/.local/state (a relative one is ignored)', () => {
  const NAME = 'personal-multi-harness-workstation-configuration';
  assert.equal(journalDir({ HOME: '/h' }), path.join('/h/.local/state', NAME, 'journal'));
  assert.equal(journalDir({ HOME: '/h', XDG_STATE_HOME: '/s' }), path.join('/s', NAME, 'journal'));
  assert.equal(journalDir({ HOME: '/h', XDG_STATE_HOME: 'rel/state' }), path.join('/h/.local/state', NAME, 'journal'));
});

test("a step's journal NOTE is shown without --verbose; an OK line is not", () => {
  const s = sink();
  show(['OK      /h/a', JOURNAL_NOTE + '/h/j.jsonl could not be appended (EACCES); this run is not fully recorded'], false, s.io);
  assert.equal(s.text, '    ' + JOURNAL_NOTE + '/h/j.jsonl could not be appended (EACCES); this run is not fully recorded\n');
});

test('a journal that cannot be opened drops an inherited MHW_JOURNAL: no step appends to another file', { skip: (!POSIX || !JQ) && 'POSIX sh and jq' }, () => {
  const b = box('journal-unopened');
  // A file where the state directory must be: openRun fails.
  fs.mkdirSync(path.join(b.home, '.local'), { recursive: true });
  fs.writeFileSync(path.join(b.home, '.local', 'state'), 'not a directory\n');
  const other = path.join(b.dir, 'other.jsonl');
  fs.writeFileSync(other, '');
  const s = sink();
  assert.equal(install({ yes: true, noAdmin: true }, { ...b.env, [JOURNAL_ENV]: other }, s.io, { asking: false }), 0, s.text);
  assert.match(s.text, /^NOTE    write journal: not opened \(/m);
  assert.equal(fs.readFileSync(other, 'utf8'), '', 'an inherited journal was appended to');
});

test('replacing an earlier backup records its removal (install-user processTarget with a kept backup)', { skip: !POSIX && 'POSIX' }, () => {
  const b = box('journal-backup');
  const r = openRun(b.env, 'install');
  assert.ok(r.file);
  const env = { ...b.env, [JOURNAL_ENV]: r.file };
  const ctx = prepare(['--overlay=none'], env, { out: () => {}, err: () => {} });
  assert.ok(typeof ctx !== 'number', 'prepare stopped');
  const dest = path.join(b.home, '.claude', 'CLAUDE.md');
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  try {
    ctx.mode = 'install';
    processTarget(ctx, 'plain', dest);
    fs.appendFileSync(dest, 'edited\n');
    fs.writeFileSync(dest + '.pmhwc-backup', 'old backup\n');
    processTarget(ctx, 'plain', dest, true);
  } finally {
    finish(ctx, () => 0);
  }
  const e = readRun(r.file);
  const intent = e.filter((x) => x.event === 'intent' && x.op === 'remove' && x.path === dest + '.pmhwc-backup');
  assert.equal(intent.length, 1, JSON.stringify(e.map((x) => [x.event, x.op, String(x.path).replace(b.dir, '')])));
  assert.equal(intent[0].before, sha('old backup\n'));
  const write = e.filter((x) => x.event === 'done' && x.op === 'write' && x.path === dest).at(-1);
  assert.equal(write?.backup, dest + '.pmhwc-backup');
});
