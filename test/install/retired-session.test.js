// #79 and #624: mhw has no local container sessions any more. `mhw install` installs nothing for them, asks nothing about
// them, and removes what earlier releases installed. The home under test is built by running the previous release itself
// (v11.4.0, from git: test/helpers/previous-release.js), so the cleanup is held to that code's real output. Everything
// runs in a throwaway HOME and a throwaway administrator root; POSIX only. The home is built once, at one path (mhw's
// records name absolute paths), and copied back before each test.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { which } from '../helpers/home.js';
import { previousRelease, PREVIOUS } from '../helpers/previous-release.js';
import { journalDir } from '../../src/lib/journal.js';
import { SESSION_FILES } from '../../src/render/retired-session.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const BIN = path.join(ROOT, 'bin', 'mhw.js');
const NAME = 'personal-multi-harness-workstation-configuration';
const POSIX = process.platform !== 'win32';
const base = POSIX ? fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 's624-'))) : '';
const remove = (/** @type {string} */ dir) => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
after(() => {
  if (base) remove(base);
});
const old = POSIX && which('git') && which('tar') ? previousRelease(path.join(base, 'previous')) : null;
const skip = (!POSIX && 'POSIX') || (typeof process.getuid === 'function' && process.getuid() === 0 && 'never as root') || (!old && 'this checkout does not hold ' + PREVIOUS);

const station = path.join(base, 'station');
const home = path.join(station, 'home');
const data = path.join(home, '.local', 'share', NAME);
const session = path.join(data, 'session');
const record = path.join(data, 'local-overlay', 'session.local.json');
const FILES = SESSION_FILES.map((n) => path.join(session, n));
const stage = path.join(session, 'firewall', 'mhw-session-9', 'claude', '50-managed.json');
/** @type {Record<string, string>} */
const env = { PATH: path.dirname(process.execPath) + ':/usr/bin:/bin', HOME: home, WORKSTATION_MANAGED_ROOT: path.join(station, 'admin'), TMPDIR: path.join(base, 'tmp'),
  SHELL: '/bin/sh', LANG: 'C', GH_TELEMETRY: 'false', WORKSTATION_PREREQUISITES: path.join(base, 'prerequisites.json') };

/** @param {string} entry @param {string[]} args @param {Record<string, string>} [more] */
function run(entry, args, more = {}) {
  const p = spawnSync(process.execPath, [entry, ...args], { env: { ...env, ...more }, encoding: 'utf8', timeout: 300000 });
  return { code: p.status, out: p.stdout + p.stderr };
}
const mhw = (/** @type {string[]} */ ...args) => run(BIN, args);
const read = (/** @type {string} */ f) => fs.readFileSync(f, 'utf8');
const lines = (/** @type {string} */ out, /** @type {RegExp} */ re) => out.split('\n').filter((l) => re.test(l));
/** @param {string} f @param {string} text */
function put(f, text) {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, text);
}
/** Where a run's copy of a file is. @param {string} f @param {string} [n] */
const copyOf = (f, n = '1') => path.join(data, 'retired-harnesses', n, path.relative(home, f));
/** Whether the output says a file was left, and why. @param {string} out @param {string} f @param {string} why */
const left = (out, f, why) => lines(out, /^ *LEFT /).some((l) => l.includes(f + ': ' + why));

before(() => {
  if (skip) return;
  fs.mkdirSync(env.TMPDIR, { recursive: true });
  fs.writeFileSync(env.WORKSTATION_PREREQUISITES, '{"items": []}\n');
  fs.mkdirSync(env.WORKSTATION_MANAGED_ROOT, { recursive: true });
  fs.mkdirSync(home);
  const r = run(/** @type {string} */ (old), ['install', '--yes', '--no-admin'], { MHW_SESSION_MODE: 'container', MHW_CONTAINER_RUNTIME: 'podman' });
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(fs.readdirSync(session).sort(), [...SESSION_FILES].sort(), 'the list is what that release installs');
  assert.equal(read(record), '{"session_mode":"container","container_runtime":"podman"}\n');
  fs.cpSync(station, path.join(base, 'pristine'), { recursive: true, verbatimSymlinks: true, preserveTimestamps: true });
});

/** The home as the previous release left it. */
function fresh() {
  remove(station);
  fs.cpSync(path.join(base, 'pristine'), station, { recursive: true, verbatimSymlinks: true, preserveTimestamps: true });
}

test('check, status and a dry run name what is left and change nothing; install removes it, keeps a copy of each and settles', { skip }, () => {
  fresh();
  const was = Object.fromEntries([...FILES, record].map((f) => [f, read(f)]));
  const c = mhw('check');
  assert.equal(c.code, 1, c.out);
  const said = lines(c.out, /container/i);
  assert.equal(said.length, 1, said.join('\n'));
  assert.match(said[0], /^STALE {3}Local container sessions, removed: 7 file\(s\) an earlier release installed; .*mhw install clears them$/);
  const s = mhw('status').out + mhw('status', '--summary').out;
  assert.equal(lines(s, /^ {2}leftovers {8}Local container sessions, removed: 7 file\(s\)/).length, 1, s);
  assert.match(s, /container session leftovers/);
  const dry = run(BIN, ['install-user', '--dry-run', '--hooks=user']);
  assert.equal(dry.code, 0, dry.out);
  for (const f of Object.keys(was)) {
    assert.ok(dry.out.includes('WOULD REMOVE ' + f + ' '), f);
    assert.equal(read(f), was[f]);
  }
  // A scripted answer to the question an earlier release asked means nothing now, even one it refused.
  const r = run(BIN, ['install', '--yes', '--no-admin'], { MHW_SESSION_MODE: 'neither' });
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /^ {2}- Local container sessions, no longer part of mhw: remove what mhw installed for them \(7 file\(s\); a copy of each is kept\)$/m);
  for (const [f, text] of Object.entries(was)) {
    assert.ok(!fs.existsSync(f), f);
    assert.equal(read(copyOf(f)), text, f);
    assert.equal(fs.statSync(copyOf(f)).mode & 0o777, 0o600, f);
  }
  assert.ok(!fs.existsSync(session) && !fs.existsSync(path.dirname(record)), 'the emptied directories go');
  assert.match(r.out, /RETIRED 7 file\(s\) mhw had installed for local container sessions removed/);
  assert.ok(r.out.includes('is kept in ' + path.join(data, 'retired-harnesses', '1') + ' (0600'), r.out);
  assert.match(r.out, /mhw does not remove them\. .*podman volume rm mhw-login-claude mhw-login-gh/);
  assert.doesNotMatch(r.out, /no record says what mhw wrote|session mode: /i);
  const again = mhw('install', '--yes', '--no-admin');
  assert.equal(again.code, 0, again.out);
  assert.doesNotMatch(again.out, /RETIRED|LEFT|container/i);
  assert.deepEqual(fs.readdirSync(path.join(data, 'retired-harnesses')), ['1']);
  const after = mhw('check');
  assert.equal(after.code, 0, after.out);
  assert.doesNotMatch(after.out, /container/i);
  // The one thing out of place: check fails for it alone, and install plans it alone and keeps the earlier copies.
  put(record, was[record]);
  assert.equal(mhw('check').code, 1);
  const last = mhw('install', '--yes', '--no-admin');
  assert.equal(last.code, 0, last.out);
  assert.doesNotMatch(last.out, /Your settings in Claude Code: /);
  assert.ok(!fs.existsSync(record));
  assert.equal(read(copyOf(record, '2')), was[record]);
  assert.equal(read(copyOf(FILES[1])), was[FILES[1]]);
});

test('what mhw cannot call its own stays as it is, and is named: an edited file, one without the marker, a link, another record, a stage', { skip }, () => {
  fresh();
  const at = (/** @type {string} */ n) => path.join(session, n);
  const target = path.join(station, 'elsewhere.js');
  fs.renameSync(at('runtime.js'), target);
  fs.symlinkSync(target, at('runtime.js'));
  const mine = { [at('launcher.js')]: read(at('launcher.js')) + '// mine\n', [at('Containerfile')]: 'FROM scratch\n', [at('notes.txt')]: 'mine\n',
    [record]: '{"session_mode":"container","container_runtime":"podman","mine":1}\n', [stage]: '{}\n' };
  for (const [f, text] of Object.entries(mine)) put(f, text);
  mine[target] = read(target);
  const r = mhw('install', '--yes', '--no-admin');
  assert.equal(r.code, 0, r.out);
  for (const [f, text] of Object.entries(mine)) assert.equal(read(f), text, f);
  assert.ok(fs.lstatSync(at('runtime.js')).isSymbolicLink());
  for (const [f, why] of [[at('launcher.js'), 'changed since mhw wrote it'], [at('Containerfile'), 'without mhw\'s mark, or not readable'], [at('runtime.js'), 'reached through a symbolic link'],
    [record, 'not the content mhw writes there'], [at('pre-push.js'), 'a container session that is still running may use it'], [path.join(session, 'firewall', 'mhw-session-9'), 'mhw\'s copy of its protections']]) {
    assert.ok(left(r.out, f, why), f + '\n' + r.out);
  }
  for (const n of ['package.json', 'record.js']) assert.ok(!fs.existsSync(at(n)), 'control: ' + n);
  // A note, not a failure: nothing here is for install to fix.
  const c = mhw('check');
  assert.equal(c.code, 0, c.out);
  const note = lines(c.out, /container sessions/i);
  assert.equal(note.length, 1, c.out);
  assert.match(note[0], /^NOTE {4}Local container sessions, removed: 6 item\(s\) left for you: /);
  assert.ok(note[0].includes(at('Containerfile') + ' (without mhw\'s mark, or not readable)'), note[0]);
  // Nothing left to remove: a plain install stops before the cleanup and names none; mhw check names them every time.
  const plain = mhw('install', '--yes', '--no-admin');
  assert.equal(plain.code, 0, plain.out);
  assert.match(plain.out, /already (?:matches|installed)/i);
  assert.doesNotMatch(plain.out, /LEFT|container/);
  assert.equal(lines(mhw('check').out, /container sessions/i)[0], note[0]);
  // An install that has something to write runs the cleanup and names each. With the stage gone, the last file of mhw goes too.
  fs.appendFileSync(path.join(home, '.claude', 'CLAUDE.md'), 'edited\n');
  const again = mhw('install', '--yes', '--no-admin', '--verbose');
  assert.equal(again.code, 0, again.out);
  assert.doesNotMatch(again.out, /RETIRED/);
  assert.ok(left(again.out, at('Containerfile'), 'without mhw\'s mark, or not readable') && left(again.out, at('launcher.js'), 'changed since'), again.out);
  fs.unlinkSync(stage);
  assert.equal(mhw('check').code, 1);
  assert.equal(mhw('install', '--yes', '--no-admin').code, 0);
  assert.ok(!fs.existsSync(at('pre-push.js')) && !fs.existsSync(path.join(session, 'firewall')));
});

test('a stage directory that cannot be read is named and counts as in use: pre-push.js stays', { skip: skip || process.getuid?.() === 0 }, () => {
  for (const closed of [path.join(session, 'firewall'), path.join(session, 'firewall', 'mhw-session-9')]) {
    fresh();
    put(stage, '{}\n');
    fs.chmodSync(closed, 0);
    try {
      const r = mhw('install', '--yes', '--no-admin');
      assert.equal(r.code, 0, r.out);
      assert.ok(left(r.out, closed, 'cannot be read'), r.out);
      assert.ok(fs.existsSync(path.join(session, 'pre-push.js')), r.out);
      assert.ok(!fs.existsSync(path.join(session, 'launcher.js')), 'control');
      assert.ok(lines(mhw('check').out, /container sessions/i)[0].includes(closed + ' (cannot be read'));
      const u = mhw('uninstall', '--yes');
      assert.ok(left(u.out, closed, 'cannot be read'), u.out);
    } finally {
      fs.chmodSync(closed, 0o700);
    }
    assert.equal(read(stage), '{}\n');
  }
});

test('a linked stage directory is named and not followed, on install and on uninstall', { skip }, () => {
  for (const link of [path.join(session, 'firewall'), path.join(session, 'firewall', 'mhw-session-9')]) {
    fresh();
    const there = path.join(station, 'stage');
    put(path.join(there, 'mhw-session-9', 'a.json'), 'mine\n');
    fs.mkdirSync(path.dirname(link), { recursive: true });
    fs.symlinkSync(there, link);
    for (const args of [['install', '--yes', '--no-admin'], ['uninstall', '--yes']]) {
      const r = mhw(...args);
      assert.equal(r.code, 0, r.out);
      assert.ok(left(r.out, link, 'reached through a symbolic link'), r.out);
      assert.equal(read(path.join(there, 'mhw-session-9', 'a.json')), 'mine\n');
      assert.equal(fs.existsSync(path.join(session, 'pre-push.js')), args[0] === 'install');
    }
  }
});

test('a session directory or a local overlay that is a link: nothing behind it is touched', { skip }, () => {
  fresh();
  const [there, over] = [path.join(station, 'session'), path.join(station, 'overlay')];
  fs.renameSync(session, there);
  fs.symlinkSync(there, session);
  fs.renameSync(path.dirname(record), over);
  fs.symlinkSync(over, path.dirname(record));
  const r = mhw('install', '--yes', '--no-admin');
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(fs.readdirSync(there).sort(), [...SESSION_FILES].sort());
  assert.ok(fs.existsSync(path.join(over, 'session.local.json')));
  assert.ok(left(r.out, session, 'reached through a symbolic link') && left(r.out, record, 'reached through a symbolic link'), r.out);
  const u = mhw('uninstall', '--yes');
  assert.equal(u.code, 0, u.out);
  assert.deepEqual(fs.readdirSync(there).sort(), [...SESSION_FILES].sort());
});

test('with no journal to say what mhw wrote, the files go and the report says an edit could not be told', { skip }, () => {
  fresh();
  remove(journalDir(env));
  fs.mkdirSync(path.join(session, 'firewall', 'mhw-session-8', 'claude'), { recursive: true }); // a stage that holds only an empty directory
  const edited = read(FILES[1]) + '// mine\n';
  fs.writeFileSync(FILES[1], edited);
  const r = mhw('install', '--yes', '--no-admin');
  assert.equal(r.code, 0, r.out);
  assert.ok(!fs.existsSync(session));
  assert.equal(read(copyOf(FILES[1])), edited);
  assert.match(r.out, /no record says what mhw wrote in 6 of them, so an edit of yours there cannot be told/);
});

test('uninstall removes the same files and a stage too, each with a copy, and leaves a file of the owner', { skip }, () => {
  fresh();
  put(stage, '{"a": 1}\n');
  const note = path.join(session, 'notes.txt');
  put(note, 'mine\n');
  const r = mhw('uninstall', '--yes');
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /mhw will remove[^]*Codex or Kiro, or from local container sessions \(/);
  assert.deepEqual(fs.readdirSync(session), ['notes.txt']);
  assert.equal(read(note), 'mine\n');
  assert.ok(!fs.existsSync(record));
  assert.equal(read(copyOf(stage)), '{"a": 1}\n');
  assert.ok(fs.existsSync(copyOf(record)));
});

test('a new install writes nothing for container sessions and says nothing about them', { skip }, () => {
  remove(station);
  fs.mkdirSync(home, { recursive: true });
  fs.mkdirSync(env.WORKSTATION_MANAGED_ROOT);
  const r = mhw('install', '--yes', '--no-admin');
  assert.equal(r.code, 0, r.out);
  assert.ok(fs.existsSync(path.join(home, '.claude', 'CLAUDE.md')), 'control: it installed');
  assert.ok(!fs.existsSync(session) && !fs.existsSync(path.dirname(record)));
  assert.doesNotMatch(r.out, /container|session mode/i);
});
