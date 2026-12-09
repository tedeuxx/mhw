// #606 (ADR-0055): Windows runs the same `mhw install` as macOS and Linux, under WSL or Git Bash. Under Git
// Bash the node is the Windows node (process.platform 'win32'), whose paths the hooks' /bin/sh command lines
// cannot name, so install-user registers no fixed-pattern hook there, says so in one NOTE line, and does not
// fail: the briefs, the deny floor and the rest are installed.
//
// What this suite measures: the win32 branch of install-user, run on this POSIX runner with process.platform
// read as 'win32' (a preload), in a throwaway HOME and admin root. It is a simulation of the platform word only:
// the file system, the path module and the shell are still POSIX here. The real Git Bash route is measured by
// the windows job in .github/workflows/tests.yml, on a Windows runner. Skipped on Windows itself, where that
// job is the measurement.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { WINDOWS_HOOKS_NOTE } from '../../src/commands/install-user.js';
import { adminSupported } from '../../src/lib/environment.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const skip = process.platform === 'win32' && 'on Windows the Git Bash leg of the windows job measures the real route';
const base = fs.mkdtempSync(path.join(os.tmpdir(), 'mhw-win-git-bash-'));
after(() => fs.rmSync(base, { recursive: true, force: true }));
const FAKE = path.join(base, 'fake-win32.mjs');
fs.writeFileSync(FAKE, "Object.defineProperty(process, 'platform', { value: 'win32' });\n");

/**
 * install-user in a fresh throwaway HOME and admin root, with process.platform read as `platform`.
 * @param {string} name @param {'win32' | null} platform @param {string[]} [extra] more install-user arguments
 */
function installUser(name, platform, extra = []) {
  const dir = path.join(base, name);
  const home = path.join(dir, 'home');
  const tmp = path.join(dir, 'tmp');
  for (const d of [home, tmp, path.join(dir, 'root')]) fs.mkdirSync(d, { recursive: true });
  /** @type {Record<string, string>} */
  const env = { PATH: path.dirname(process.execPath) + ':/usr/bin:/bin', HOME: home, TMPDIR: tmp, TEMP: tmp, LANG: 'C.UTF-8', MHW_NODE: process.execPath };
  // NODE_OPTIONS carries the preload to every node the installer starts (the allow list, the floor report).
  if (platform) env.NODE_OPTIONS = '--import=' + FAKE;
  const p = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'mhw.js'), 'install-user', '--managed-root=' + path.join(dir, 'root'),
    '--overlay=none', '--shell-rc=none', ...extra], { env, cwd: dir, encoding: 'utf8' });
  const settings = path.join(home, '.claude', 'settings.json');
  return { code: p.status, out: p.stdout, err: p.stderr, home, settings: fs.existsSync(settings) ? fs.readFileSync(settings, 'utf8') : '' };
}

test('under Git Bash (a Windows node): no fixed-pattern hook, one NOTE line, exit 0, the brief and the deny floor installed', { skip }, () => {
  const r = installUser('win32', 'win32');
  assert.equal(r.code, 0, r.out + r.err);
  assert.ok(r.out.split('\n').includes(WINDOWS_HOOKS_NOTE), r.out);
  assert.match(WINDOWS_HOOKS_NOTE, /^NOTE {4}.*not registered on Windows outside WSL \(#606, ADR-0055\)/);
  assert.ok(!/^REFUSE/m.test(r.out + r.err), r.out + r.err);
  // Lens B6 on PR #650: the allow list's RISK line and the floor report offer no admin layer here.
  assert.match(r.out, /^RISK .*no admin layer on Windows outside WSL/m);
  assert.ok(!r.out.includes('administrator password') && !r.out.includes('install the admin copy'), r.out);
  // Lens B1: no Codex hook was written, so no /hooks step (Codex is absent in this HOME; the CLI test has it).
  assert.ok(!/(?:in|type) \/hooks/.test(r.out), r.out);
  assert.ok(fs.existsSync(path.join(r.home, '.claude', 'CLAUDE.md')), 'the brief');
  assert.ok(r.settings.includes('"deny"'), 'the deny floor');
  assert.ok(!r.settings.includes('pattern-check.js'), 'no fixed-pattern hook registered');
  assert.ok(!fs.existsSync(path.join(r.home, '.local', 'share', 'personal-multi-harness-workstation-configuration', 'pattern-check')), 'no pattern-check files');
});

test('under Git Bash, uninstall does not print the install NOTE, and removes the brief', { skip }, () => {
  assert.equal(installUser('win32-uninstall', 'win32').code, 0);
  const r = installUser('win32-uninstall', 'win32', ['--uninstall']);
  // The exit is not asserted: the settings backup's win32 branch runs icacls (src/lib/private-copy.js), which
  // this POSIX runner lacks, so it refuses here. The windows job's real uninstall exits 0.
  assert.match(r.out, /^REMOVED .*CLAUDE\.md$/m, r.out);
  assert.ok(!r.out.includes(WINDOWS_HOOKS_NOTE), r.out);
  assert.ok(!fs.existsSync(path.join(r.home, '.claude', 'CLAUDE.md')), 'the brief is removed');
});

test('control: the same run on this platform registers the hook and prints no such NOTE', { skip }, () => {
  const r = installUser('posix', null);
  assert.equal(r.code, 0, r.out + r.err);
  assert.ok(!r.out.includes(WINDOWS_HOOKS_NOTE), r.out);
  assert.ok(r.settings.includes('pattern-check.js'), 'the fixed-pattern hook');
});

/**
 * `mhw <args>` in a fresh throwaway HOME (Codex present) and admin root. With platform 'win32' every node
 * the run starts reads process.platform as 'win32' (NODE_OPTIONS carries the preload to the installers).
 * @param {string} name @param {'win32' | null} platform @param {string[][]} runs
 */
function mhw(name, platform, runs) {
  const dir = path.join(base, name);
  const home = path.join(dir, 'home');
  const tmp = path.join(dir, 'tmp');
  for (const d of [path.join(home, '.codex'), tmp, path.join(dir, 'root')]) fs.mkdirSync(d, { recursive: true });
  /** @type {Record<string, string>} */
  const env = { PATH: path.dirname(process.execPath) + ':/usr/bin:/bin', HOME: home, TMPDIR: tmp, TEMP: tmp, LANG: 'C.UTF-8',
    WORKSTATION_MANAGED_ROOT: path.join(dir, 'root') };
  if (platform) env.NODE_OPTIONS = '--import=' + FAKE;
  return runs.map((args) => {
    const p = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'mhw.js'), ...args], { env, cwd: dir, encoding: 'utf8' });
    return { code: p.status, text: p.stdout + p.stderr };
  });
}

// Lens B1 and B6 on PR #650: the NOTE reaches the owner without --verbose, no step sends him to approve a
// Codex hook that was not written, and nothing offers an admin layer (or its password) that Windows lacks.
test('mhw install and status under Git Bash: the NOTE shown, no /hooks step, no admin layer offered', { skip }, () => {
  const [inst, st] = mhw('win32-cli', 'win32', [['install', '--yes', '--overlay=none'], ['status', '--overlay=none']]);
  assert.equal(inst.code, 0, inst.text);
  assert.ok(inst.text.includes('    ' + WINDOWS_HOOKS_NOTE + '\n'), inst.text);
  assert.ok(!/(?:in|type) \/hooks/.test(inst.text), inst.text);
  assert.equal(st.code, 0, st.text);
  for (const t of [inst.text, st.text]) {
    assert.ok(!t.includes('administrator password'), t);
    assert.ok(!t.includes('install the admin copy'), t);
  }
  assert.match(st.text, /no admin layer on Windows outside WSL/);
});

test('control: on this platform install keeps the /hooks step and the admin offer, and prints no NOTE', { skip }, () => {
  assert.ok(adminSupported());
  assert.ok(!adminSupported('win32'));
  const [inst, st] = mhw('posix-cli', null, [['install', '--yes', '--no-admin', '--overlay=none'], ['status', '--overlay=none']]);
  assert.equal(inst.code, 0, inst.text);
  assert.ok(!inst.text.includes(WINDOWS_HOOKS_NOTE), inst.text);
  assert.ok(/type \/hooks/.test(inst.text), inst.text);
  assert.ok(st.text.includes('administrator password'), st.text);
});
