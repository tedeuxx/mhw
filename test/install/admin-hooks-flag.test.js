// #723: the admin installer's stage render passes --hooks=user to its child `mhw install-user` (#714, PR #722).
// Without the flag the child derives its hooks mode from the admin layer, and on a host whose admin layer is
// installed it renders no prompt hook, so `install-admin` stops with "rendered no prompt hook". The other admin
// tests pass no WORKSTATION_MANAGED_ROOT, so on a host with no admin layer (CI) removing the flag stays green.
// This test reproduces the admin-installed host under a throwaway root: a stamped drop-in there, the root
// threaded to the child through WORKSTATION_MANAGED_ROOT. It never reads or writes the host's /etc. It is not
// skipped as root: the render writes only into throwaway paths, and it runs as non-root in CI's node job.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { adminDropin, adminInstalled } from '../../src/lib/readers/admin.js';
import { hooksModeOf } from '../../src/commands/install-user.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const NAME = 'personal-multi-harness-workstation-configuration';
const SKIP = process.platform === 'win32' && 'the admin layer is macOS and Linux only';
const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 's723-admin-')));
after(() => fs.rmSync(base, { recursive: true, force: true }));

/** A throwaway admin root holding our stamped Claude Code drop-in, as an installed admin layer leaves it. */
function stampedRoot() {
  const root = path.join(base, 'managed');
  const dropin = adminDropin({ WORKSTATION_MANAGED_ROOT: root });
  fs.mkdirSync(path.dirname(dropin), { recursive: true });
  fs.writeFileSync(dropin, JSON.stringify({ [NAME]: 'managed-by ' + NAME + '; test fixture (#723)' }) + '\n');
  return root;
}

test('the stamped throwaway root reads as an installed admin layer, so a child with no --hooks= derives managed', { skip: SKIP }, () => {
  const root = stampedRoot();
  const env = { WORKSTATION_MANAGED_ROOT: root };
  assert.ok(adminDropin(env).startsWith(root + '/'), 'the drop-in is under the throwaway root, never the host /etc');
  assert.equal(adminInstalled(env), true);
  // The calibration: if the fixture stopped reading as installed, the render below would pass with or without
  // the flag, and the test would pin nothing.
  assert.equal(hooksModeOf('', root, {}).mode, 'managed');
  assert.equal(hooksModeOf('user', root, {}).mode, 'user');
});

test('install-admin renders a stage on a host whose admin layer is installed (--hooks=user to the child, #723)', { skip: SKIP }, () => {
  const root = stampedRoot();
  const tmp = path.join(base, 'tmp');
  fs.mkdirSync(tmp, { recursive: true });
  fs.mkdirSync(path.join(base, 'home'), { recursive: true });
  const env = {
    HOME: path.join(base, 'home'), PATH: path.dirname(process.execPath) + ':/usr/bin:/bin', SHELL: '/bin/sh',
    TMPDIR: tmp, LANG: 'C', MHW_NODE: process.execPath, WORKSTATION_MANAGED_ROOT: root,
  };
  const p = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'mhw.js'), 'install-admin', '--root=' + path.join(base, 'target')],
    { env, encoding: 'utf8', timeout: 300000 });
  const out = (p.stdout || '') + (p.stderr || '');
  assert.doesNotMatch(out, /rendered no prompt hook/, out);
  assert.equal(p.status, 0, out);
  const staged = /^STAGED {2}(\S+) /m.exec(p.stdout);
  assert.ok(staged, out);
  // The stage's own hook files: the Claude Code prompt entry and the Codex hooks.json the child rendered in
  // user mode, which a managed-mode child leaves out.
  const settings = fs.readFileSync(path.join(staged[1], 'home', '.claude', 'settings.json'), 'utf8');
  assert.match(settings, /pattern-check\.js\\*" prompt --harness claude/);
  assert.ok(fs.existsSync(path.join(staged[1], 'home', '.codex', 'hooks.json')), 'the child rendered the Codex hooks.json');
});
