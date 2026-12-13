// The managed layer's hooks inside a real container (#621, the owner's ruling "Hooks rodando", 2026-12-13): the
// launcher stages the managed layer with its hook command's host node and bin directory rewritten, mounts the
// scripts read-only at /opt/mhw/hook-bin, and the hook runs on the image's node. It runs only when
// MHW_CONTAINER_TEST names a runtime whose session image is built; every host file is a throwaway one.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { firewall, mountArgs, stageDir, stageManaged, unstage, IMAGE } from '../../src/session/launcher.js';
import { adapterFor } from '../../src/session/runtime.js';

const RUNTIME = process.env.MHW_CONTAINER_TEST || '';
const SKIP = !RUNTIME ? 'set MHW_CONTAINER_TEST=podman or docker to run it against a built session image' : false;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DROPIN = '50-personal-multi-harness-workstation-configuration.json';
const cleanups = /** @type {Array<() => void>} */ ([]);
after(() => cleanups.reverse().forEach((c) => c()));

/** The runtime, with stdin closed and a timeout. @param {string[]} args */
function rt(args) {
  const r = spawnSync(RUNTIME, args, { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', timeout: 180000 });
  return { code: r.status ?? 1, out: String(r.stdout || ''), err: String(r.stderr || '') + (r.error ? String(r.error) : '') };
}

test('the managed hooks run inside the container: the staged layer names the image\'s node and the mounted scripts (#621)', { skip: SKIP }, () => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'mhw-fwh-')));
  cleanups.push(() => fs.rmSync(dir, { recursive: true, force: true }));
  // The admin bin directory as mhw install-admin places it: the check and its two libraries, and its settings.
  const bin = path.join(dir, 'root/adminbin');
  for (const f of ['src/hooks/pattern-check.js', 'src/lib/clean.js', 'src/lib/clean-unicode.js']) {
    fs.mkdirSync(path.dirname(path.join(bin, 'hook', f)), { recursive: true });
    fs.copyFileSync(path.join(ROOT, f), path.join(bin, 'hook', f));
  }
  fs.writeFileSync(path.join(bin, 'hook/package.json'), '{"type": "module"}\n');
  fs.copyFileSync(path.join(ROOT, 'global/clipboard.conf'), path.join(bin, 'clipboard.conf'));
  // The host's node, as install-admin names it: an absolute path the image does not have.
  const cmd = '/bin/sh -c \'/usr/bin/env -u NODE_OPTIONS -u NODE_ICU_DATA -u NODE_PATH -u NODE_COMPILE_CACHE "' + process.execPath + '" "' + bin
    + '/hook/src/hooks/pattern-check.js" pre-tool --harness claude --config "' + bin + '/clipboard.conf" || { [ $? -eq 2 ] && exit 2; echo HookStartError >&2; exit 2; }\'';
  const lib = 'root/Library/Application Support';
  const managed = path.join(dir, process.platform === 'darwin' ? lib + '/ClaudeCode/managed-settings.d/' + DROPIN : 'root/etc/claude-code/managed-settings.d/' + DROPIN);
  fs.mkdirSync(path.dirname(managed), { recursive: true });
  fs.writeFileSync(managed, JSON.stringify({ hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: cmd }] }] } }) + '\n');
  const env = { HOME: path.join(dir, 'home'), WORKSTATION_MANAGED_ROOT: path.join(dir, 'root'), XDG_DATA_HOME: path.join(dir, 'data') };
  const fw = firewall(env, process.platform, path.join(dir, 'session'));
  const stage = stageDir(env, 'mhw-fwh-' + process.pid);
  assert.equal(stageManaged(fw, stage), '');
  cleanups.push(() => unstage(stage));
  // Inside: read the hook command from the mounted managed layer and run it, as Claude Code would, on a tool call.
  const run = 'c=$(node -e \'process.stdout.write(require(process.argv[1]).hooks.PreToolUse[0].hooks[0].command)\' /etc/claude-code/managed-settings.d/' + DROPIN
    + '); printf \'%s\' \'{"hook_event_name":"PreToolUse","tool_name":"Bash","tool_input":{"command":"git status"},"cwd":"/home/node"}\' | sh -c "$c"; echo "exit=$?"';
  const r = rt(['run', '--rm', ...adapterFor(RUNTIME).mountUserArgs, ...mountArgs(fw, stage, {}), IMAGE, 'sh', '-c', run]);
  assert.equal(r.code, 0, r.err);
  assert.equal(r.out, 'exit=0\n', 'the hook ran in the image and let git status through: ' + r.err);
  assert.doesNotMatch(r.err, /HookStartError|No such file/);
});
