// phw install detects the machine it runs on (Issue #580; the owner's decision of 2026-12-05, "Detectar
// sozinho"): no option, the same command on a laptop and in a Claude Code cloud VM. End to end against a
// throwaway HOME and admin root (WORKSTATION_MANAGED_ROOT, so no sudo runs), with CLAUDE_CODE_REMOTE=true and
// a PATH that holds only node, /usr/bin and /bin, plus stub codex and kiro-cli programs where a case says so. Root itself cannot
// be taken in a test; the root branches of src/lib/lifecycle.js are held by their own cases below.
// POSIX only: the user-layer installer is macOS and Linux.
import '../helpers/isolate.js';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { remote, isRoot, projectThread } from '../../src/lib/environment.js';
import { asRoot, adminAccess, SUDO } from '../../src/lib/lifecycle.js';
import { planLines } from '../../src/commands/install.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const NAME = 'personal-multi-harness-workstation-configuration';
const MARKER = 'managed-by: ' + NAME;
const POSIX = process.platform !== 'win32';
const skip = !POSIX && 'the user-layer installer is POSIX';
const BASE = POSIX ? fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'phw-580-'))) : '';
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

/** `./phw <args>` in this checkout, no terminal. @param {string[]} args @param {Record<string, string>} env */
function phw(args, env) {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'phw'), ...args], { cwd: BASE, env, encoding: 'utf8', timeout: 240000 });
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
const FLOOR_RULE = 'Bash(git reset *--hard*)';

test('a cloud VM: install, no flag, writes the Claude Code layers and nothing else', { skip }, () => {
  const m = machine('cloud');
  // With a profile named: a new cloud environment with none named gets none (#842).
  const env = envOf(m, { CLAUDE_CODE_REMOTE: 'true', WORKSTATION_OVERLAY: 'repository' });
  const r = phw(['install', '--yes'], env);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /Installation successful!/);
  // The user brief, with its marker.
  const brief = fs.readFileSync(path.join(m.home, '.claude', 'CLAUDE.md'), 'utf8');
  assert.ok(brief.includes(MARKER), 'the brief carries the marker');
  // The baseline is in the managed layer, and the user brief does not repeat it.
  const managed = fs.readFileSync(path.join(path.dirname(adminDir(m.root)), 'CLAUDE.md'), 'utf8');
  assert.ok(managed.includes(BRIEF_HEAD), 'the managed brief carries the baseline');
  assert.ok(!brief.includes(BRIEF_HEAD), 'the user brief carries only the profile');
  // The user layer: no copy of the deny list, which the managed layer below carries whole.
  const settings = JSON.parse(fs.readFileSync(path.join(m.home, '.claude', 'settings.json'), 'utf8'));
  assert.ok(!settings.permissions.deny.includes(FLOOR_RULE), 'the user layer repeats no rule');
  // The managed layer: the Claude Code drop-in, with the deny list and the starting mode.
  const drop = JSON.parse(fs.readFileSync(path.join(adminDir(m.root), '50-' + NAME + '.json'), 'utf8'));
  assert.ok(drop.permissions.deny.includes(FLOOR_RULE), 'the admin deny list is installed');
  assert.equal(drop.permissions.defaultMode, 'auto');
  // Nothing for Codex or Kiro, not even their directories, and no shell start-up file.
  for (const d of ['.codex', '.kiro', '.agents']) assert.ok(!fs.existsSync(path.join(m.home, d)), 'no ~/' + d);
  for (const rc of RC) assert.ok(!fs.existsSync(path.join(m.home, rc)), rc + ' is not written');
  // The plan named Claude Code alone, and the next step too.
  assert.match(r.out, /Your settings in Claude Code: /);
  assert.match(r.out, /Open new Claude Code sessions/);

  // phw status there: the cloud runtime, each layer installed, nothing differs.
  const s = phw(['status'], env);
  assert.equal(s.code, 0, s.out);
  assert.match(s.out, /runtime {10}Claude Code cloud VM \(CLAUDE_CODE_REMOTE=true\)/);
  assert.match(s.out, /layers {11}managed: installed · user: installed/);
  assert.match(s.out, /check {12}matches this checkout/);
  assert.match(s.out, /brief: installed \(an instruction\)/);
  assert.doesNotMatch(s.out + r.out, /Codex|Kiro/, 'neither harness is named: nothing of phw is left in either');
  assert.match(s.out, /policy: matches/);
  assert.match(s.out, /deny floor: the admin layer;/);

  // The user layer's own check agrees. (phw check also runs the prerequisites, which list gh as required, so
  // it is not the witness here.)
  const c = phw(['install-user', '--check', '--hooks=managed', '--managed-root=' + m.root], env);
  assert.equal(c.code, 0, c.out);
});

test('a cloud VM leaves a shell start-up file alone, even one holding the retired block', { skip }, () => {
  const m = machine('cloud-rc');
  const rc = path.join(m.home, '.bashrc');
  const text = '# >>> ' + NAME + ': paste wrapper (ADR-0011); managed block, phw uninstall removes it\n. x\n# <<< ' + NAME + ': paste wrapper\n';
  fs.writeFileSync(rc, text);
  const r = phw(['install-user', '--overlay=none', '--managed-root=' + m.root], envOf(m, { CLAUDE_CODE_REMOTE: 'true' }));
  assert.match(r.out, /SKIP {4}the shell start-up files: a Claude Code cloud VM/);
  assert.equal(fs.readFileSync(rc, 'utf8'), text, 'the file is unchanged');
  // Control: off the cloud the same block is taken out.
  const c = machine('local-rc');
  fs.writeFileSync(path.join(c.home, '.bashrc'), text);
  phw(['install-user', '--overlay=none', '--managed-root=' + c.root], envOf(c));
  assert.notEqual(fs.readFileSync(path.join(c.home, '.bashrc'), 'utf8'), text, 'off the cloud the block is removed');
});

test('Codex and Kiro on the machine: install writes nothing for either', { skip }, () => {
  const m = machine('both-present', ['codex', 'kiro-cli']);
  for (const d of ['.codex', '.kiro']) fs.mkdirSync(path.join(m.home, d));
  fs.writeFileSync(path.join(m.home, '.codex', 'config.toml'), 'model = "mine"\n');
  const r = phw(['install', '--yes'], envOf(m));
  assert.equal(r.code, 0, r.out);
  assert.ok(files(path.join(m.home, '.claude', 'skills')).length > 0, 'the Claude Code method is rendered');
  assert.deepEqual(files(path.join(m.home, '.codex')), ['config.toml'], 'the owner\'s own file, alone');
  assert.equal(fs.readFileSync(path.join(m.home, '.codex', 'config.toml'), 'utf8'), 'model = "mine"\n');
  assert.deepEqual(files(path.join(m.home, '.kiro')), []);
  assert.ok(!fs.existsSync(path.join(m.home, '.agents')));
  assert.deepEqual(files(m.root).filter((f) => /codex|kiro/i.test(f)), [], 'no admin file for either');
  assert.match(r.out, /Your settings in Claude Code: /);
  // Neither directory is a finding of the check, and neither harness is a floor to complete.
  const c = phw(['install-user', '--check', '--managed-root=' + m.root], envOf(m));
  assert.equal(c.code, 0, c.out);
  assert.doesNotMatch(c.out, /^FLOOR +(Codex|Kiro)/m);
});

test('with no admin layer, Claude Code alone completes the user layer in the FLOOR report', { skip }, () => {
  const m = machine('cloud-user-floor');
  const r = phw(['install-user', '--overlay=none', '--managed-root=' + m.root], envOf(m, { CLAUDE_CODE_REMOTE: 'true' }));
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /FLOOR {3}carried by: the user layer only;/, 'not "NO complete layer"');
});

test('detection: the cloud VM and root', () => {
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
  assert.match(planLines(plan, true)[0], /as root: no password needed/);
  assert.match(planLines(plan, false)[0], /needs your administrator password/);
});

test('a project thread is a cloud session that says so, and nothing else is one (#798)', () => {
  assert.equal(projectThread({ CLAUDE_CODE_REMOTE: 'true', CLAUDE_CODE_PROJECTS_SESSION: '1' }), true);
  assert.equal(projectThread({ CLAUDE_CODE_REMOTE: 'true' }), false, 'a regular cloud session');
  assert.equal(projectThread({ CLAUDE_CODE_PROJECTS_SESSION: '1' }), false, 'a thread on the owner\'s machine uses its rules');
  assert.equal(projectThread({}), false);
});
