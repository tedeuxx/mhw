// mhw install detects the machine it runs on (Issue #580; the owner's decision of 2026-12-05, "Detectar
// sozinho"): no option, the same command on a laptop and in a Claude Code cloud VM. End to end against a
// throwaway HOME and admin root (WORKSTATION_MANAGED_ROOT, so no sudo runs), with CLAUDE_CODE_REMOTE=true and
// a PATH that holds only node, /usr/bin and /bin, plus a stub codex where a case says so. Root itself cannot
// be taken in a test; the root branches of src/lib/lifecycle.js are held by their own cases below.
// POSIX only: the user-layer installer is macOS and Linux.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { harnesses, remote, isRoot } from '../../src/lib/environment.js';
import { asRoot, adminAccess, SUDO } from '../../src/lib/lifecycle.js';
import { planLines } from '../../src/commands/install.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const NAME = 'personal-multi-harness-workstation-configuration';
const MARKER = 'managed-by: ' + NAME;
const POSIX = process.platform !== 'win32';
const skip = !POSIX && 'the user-layer installer is POSIX';
const BASE = POSIX ? fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'mhw-580-'))) : '';
after(() => {
  if (BASE) fs.rmSync(BASE, { recursive: true, force: true });
});

/**
 * A throwaway machine: HOME, admin root, TMPDIR, and a bin directory holding node and the named stubs.
 * @param {string} label @param {string[]} [stubs] programs to put on PATH (each prints a version and exits 0)
 */
function machine(label, stubs = []) {
  const dir = path.join(BASE, label);
  const m = { dir, home: path.join(dir, 'home'), root: path.join(dir, 'root'), bin: path.join(dir, 'bin'), tmp: path.join(dir, 'tmp') };
  for (const d of [m.home, m.root, m.bin, m.tmp]) fs.mkdirSync(d, { recursive: true });
  fs.symlinkSync(process.execPath, path.join(m.bin, 'node'));
  for (const s of stubs) fs.writeFileSync(path.join(m.bin, s), '#!/bin/sh\necho "' + s + ' 0.0.0-stub"\n', { mode: 0o755 });
  return m;
}

/** @param {ReturnType<typeof machine>} m @param {Record<string, string>} [extra] */
function envOf(m, extra = {}) {
  return { PATH: m.bin + ':/usr/bin:/bin', HOME: m.home, TMPDIR: m.tmp, WORKSTATION_MANAGED_ROOT: m.root, LANG: 'C.UTF-8',
    TERM: 'dumb', NO_COLOR: '1', SHELL: '/bin/bash', ...extra };
}

/** `./mhw <args>` in this checkout, no terminal. @param {string[]} args @param {Record<string, string>} env */
function mhw(args, env) {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'mhw'), ...args], { cwd: BASE, env, encoding: 'utf8', timeout: 240000 });
  return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
}

/** Every file under dir, relative, or [] when dir is absent. @param {string} dir */
function files(dir) {
  if (!fs.existsSync(dir)) return [];
  return /** @type {string[]} */ (fs.readdirSync(dir, { recursive: true })).filter((f) => fs.statSync(path.join(dir, f)).isFile());
}

const adminDir = (/** @type {string} */ root) => path.join(root, process.platform === 'darwin'
  ? 'Library/Application Support/ClaudeCode/managed-settings.d' : 'etc/claude-code/managed-settings.d');
const RC = ['.bashrc', '.zshrc', '.bash_profile', '.bash_login', '.profile'];
const BRIEF_HEAD = fs.readFileSync(path.join(ROOT, 'global', 'AGENTS.md'), 'utf8').split('\n')[0];
const FLOOR_RULE = 'Bash(git reset --hard:*)';

test('a cloud VM with no Codex and no Kiro: install, no flag, writes the Claude Code layers and nothing else', { skip }, () => {
  const m = machine('cloud');
  const env = envOf(m, { CLAUDE_CODE_REMOTE: 'true' });
  const r = mhw(['install', '--yes'], env);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /Installation successful!/);
  // The brief, with its marker and the global text.
  const brief = fs.readFileSync(path.join(m.home, '.claude', 'CLAUDE.md'), 'utf8');
  assert.ok(brief.includes(MARKER), 'the brief carries the marker');
  assert.ok(brief.includes(BRIEF_HEAD), 'the brief carries the global text');
  // The user layer: the deny floor in settings.json.
  const settings = JSON.parse(fs.readFileSync(path.join(m.home, '.claude', 'settings.json'), 'utf8'));
  assert.ok(settings.permissions.deny.includes(FLOOR_RULE), 'the user deny floor is merged');
  // The managed layer: the Claude Code drop-in, with the same floor.
  const drop = JSON.parse(fs.readFileSync(path.join(adminDir(m.root), '50-' + NAME + '.json'), 'utf8'));
  assert.ok(drop.permissions.deny.includes(FLOOR_RULE), 'the admin deny floor is installed');
  // Nothing for Codex or Kiro in the user layer, and no shell start-up file.
  assert.deepEqual(files(path.join(m.home, '.codex')), [], 'no Codex file');
  assert.deepEqual(files(path.join(m.home, '.kiro')), [], 'no Kiro file');
  assert.deepEqual(files(path.join(m.home, '.agents')), [], 'no Codex skill file');
  for (const rc of RC) assert.ok(!fs.existsSync(path.join(m.home, rc)), rc + ' is not written');
  // The plan named Claude Code alone, and the next step too.
  assert.match(r.out, /Your settings in Claude Code: /);
  assert.match(r.out, /Open new Claude Code sessions/);

  // mhw status there: the cloud runtime, each layer installed, nothing differs.
  const s = mhw(['status'], env);
  assert.equal(s.code, 0, s.out);
  assert.match(s.out, /runtime {10}Claude Code cloud VM \(CLAUDE_CODE_REMOTE=true\)/);
  assert.match(s.out, /layers {11}managed: installed · user: installed/);
  assert.match(s.out, /check {12}matches this checkout/);
  assert.match(s.out, /brief: installed in 1\/1 agent harness\(es\) found \(an instruction\); Codex, Kiro not found on this machine/);
  assert.match(s.out, /policy: matches/);
  assert.match(s.out, /deny floor: the admin layer;/, 'an absent Codex does not make the floor incomplete');

  // The user layer's own check agrees: an absent harness is not drift. (mhw check also runs the
  // prerequisites, which list Codex and gh as required, so it is not the witness here.)
  const c = mhw(['install-user', '--check', '--hooks=managed', '--managed-root=' + m.root], env);
  assert.equal(c.code, 0, c.out);
});

test('a cloud VM leaves a shell start-up file alone, even one holding the retired block', { skip }, () => {
  const m = machine('cloud-rc');
  const rc = path.join(m.home, '.bashrc');
  const text = '# >>> ' + NAME + ': paste wrapper (ADR-0011); managed block, mhw uninstall removes it\n. x\n# <<< ' + NAME + ': paste wrapper\n';
  fs.writeFileSync(rc, text);
  const r = mhw(['install-user', '--overlay=none', '--managed-root=' + m.root], envOf(m, { CLAUDE_CODE_REMOTE: 'true' }));
  assert.match(r.out, /SKIP {4}the shell start-up files: a Claude Code cloud VM/);
  assert.equal(fs.readFileSync(rc, 'utf8'), text, 'the file is unchanged');
  // Control: off the cloud the same block is taken out.
  const c = machine('local-rc');
  fs.writeFileSync(path.join(c.home, '.bashrc'), text);
  mhw(['install-user', '--overlay=none', '--managed-root=' + c.root], envOf(c));
  assert.notEqual(fs.readFileSync(path.join(c.home, '.bashrc'), 'utf8'), text, 'off the cloud the block is removed');
});

test('the working method, opted in, skips the absent harnesses\' carriers', { skip }, () => {
  const m = machine('cloud-method');
  const r = mhw(['install-user', '--method', '--overlay=none', '--managed-root=' + m.root], envOf(m, { CLAUDE_CODE_REMOTE: 'true' }));
  assert.equal(r.code, 0, r.out);
  assert.ok(files(path.join(m.home, '.claude', 'skills')).length > 0, 'the Claude Code method is rendered');
  for (const d of ['.codex', '.kiro', '.agents']) assert.deepEqual(files(path.join(m.home, d)), [], 'no ' + d + ' file');
});

test('with no admin layer, an absent Codex leaves the user layer complete in the FLOOR report', { skip }, () => {
  const m = machine('cloud-user-floor');
  const r = mhw(['install-user', '--overlay=none', '--managed-root=' + m.root], envOf(m, { CLAUDE_CODE_REMOTE: 'true' }));
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /FLOOR {3}Codex: not found on this machine/);
  assert.match(r.out, /FLOOR {3}Kiro: not found on this machine/);
  assert.match(r.out, /FLOOR {3}carried by: the user layer only;/, 'not "NO complete layer"');
});

test('a harness on PATH is configured: codex present, Kiro absent', { skip }, () => {
  const m = machine('codex-only', ['codex']);
  const r = mhw(['install', '--yes'], envOf(m, { CLAUDE_CODE_REMOTE: 'true' }));
  assert.equal(r.code, 0, r.out);
  // hooks.json is the admin layer's here (--hooks=managed, ADR-0025).
  for (const f of ['AGENTS.md', 'rules/workstation-deny-floor.rules', 'rules/workstation-allow-list.rules', 'config.toml']) {
    assert.ok(fs.existsSync(path.join(m.home, '.codex', f)), 'Codex ' + f + ' is written');
  }
  assert.deepEqual(files(path.join(m.home, '.kiro')), [], 'no Kiro file');
  assert.match(r.out, /Your settings in Claude Code and Codex: /);
});

test('a harness directory alone counts as present: ~/.kiro without kiro on PATH', { skip }, () => {
  const m = machine('kiro-dir');
  fs.mkdirSync(path.join(m.home, '.kiro'));
  const r = mhw(['install-user', '--overlay=none', '--managed-root=' + m.root], envOf(m));
  assert.equal(r.code, 0, r.out);
  assert.ok(fs.existsSync(path.join(m.home, '.kiro', 'steering', 'workstation-global-brief.md')));
  assert.ok(fs.existsSync(path.join(m.home, '.kiro', 'settings', 'permissions.yaml')));
  assert.deepEqual(files(path.join(m.home, '.codex')), [], 'no Codex file');
});

test('a harness installed after mhw is reported, never silent: check names its files MISSING', { skip }, () => {
  const m = machine('late-codex');
  const env = envOf(m);
  assert.equal(mhw(['install-user', '--overlay=none', '--managed-root=' + m.root], env).code, 0);
  fs.mkdirSync(path.join(m.home, '.codex'));
  const c = mhw(['install-user', '--check', '--overlay=none', '--managed-root=' + m.root], env);
  assert.equal(c.code, 1, c.out);
  assert.match(c.out, /MISSING .*\.codex\/AGENTS\.md/);
});

test('detection: programs and directories, each alone', { skip }, () => {
  const m = machine('detect', ['kiro-cli']);
  const env = { PATH: m.bin, HOME: m.home };
  assert.deepEqual(harnesses(env, m.home).present, ['kiro']);
  assert.deepEqual(harnesses(env, m.home).absent.map((a) => a.harness), ['codex']);
  assert.deepEqual(harnesses({ ...env, CODEX_HOME: m.bin }, m.home).present, ['codex', 'kiro'], 'CODEX_HOME as a directory');
  assert.deepEqual(harnesses({ PATH: '', HOME: m.home }, m.home).present, []);
  assert.equal(remote({ CLAUDE_CODE_REMOTE: 'true' }), true);
  assert.equal(remote({ CLAUDE_CODE_REMOTE: '1' }), false);
  assert.equal(remote({}), false);
  assert.equal(isRoot(() => 0), true);
  assert.equal(isRoot(() => 501), false);
});

test('as root the admin step runs directly, with no sudo and no terminal', () => {
  const env = { HOME: '/root' };
  assert.deepEqual(asRoot(['/n', 'a', 'b'], env, true), ['/n', ['a', 'b']]);
  assert.deepEqual(asRoot(['/n', 'a'], env, false), [SUDO, ['-k', '-p', 'Password for %u: ', '/n', 'a']]);
  let said = '';
  const io = { out: (/** @type {string} */ s) => { said += s; }, err: () => {} };
  assert.equal(adminAccess(false, env, io, true), true, 'no terminal, root: the step runs');
  assert.match(said, /runs as root here/);
  assert.equal(adminAccess(false, env, io, false), false, 'no terminal, not root: it does not');
  const plan = { user: 0, admin: /** @type {'absent'} */ ('absent'), admin_count: 0 };
  assert.match(planLines(plan, 'Claude Code', true)[0], /as root: no password needed/);
  assert.match(planLines(plan, 'Claude Code', false)[0], /needs your administrator password/);
});
