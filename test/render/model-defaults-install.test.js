// The user layer's models step (#481, S10 of #470): which node runs src/render/model-defaults.js. It was
// install.sh's models_step, read out of install.sh and run alone in /bin/sh; since #503 (S25) it is
// `phw install-user`'s modelsStep, run alone by test/helpers/install-step-driver.js with a throwaway HOME and
// a recording stand-in node on PATH. POSIX only: the Windows lookup is held by test/install/windows.test.js,
// case 15 (#497; global/install.test.ps1 until then).
//   - no PHW_NODE and no node on PATH: SKIP, status 2, nothing run;
//   - an absolute PHW_NODE that is not an executable file: REFUSE naming it, status 2, and the node on PATH
//     is NOT run in its place (PR #515 lens A1);
//   - an absolute PHW_NODE that is node: it runs, ahead of the node on PATH;
//   - a relative PHW_NODE: ignored, the node on PATH runs.
import '../helpers/isolate.js';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const POSIX = process.platform !== 'win32';
const cleanups = /** @type {Array<() => void>} */ ([]);
after(() => cleanups.forEach((c) => c()));

/**
 * Run models_step with the given PHW_NODE and PATH.
 * @param {{ phwNode?: string, fakeNode: boolean }} o
 */
function step(o) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'phw-s10-step-')));
  cleanups.push(() => fs.rmSync(dir, { recursive: true, force: true }));
  const bin = path.join(dir, 'bin');
  const home = path.join(dir, 'home');
  fs.mkdirSync(bin);
  fs.mkdirSync(home);
  const calls = path.join(dir, 'fake-node-ran');
  if (o.fakeNode) {
    fs.writeFileSync(path.join(bin, 'node'), '#!/bin/sh\necho ran > \'' + calls + '\'\necho FAKE-NODE\n');
    fs.chmodSync(path.join(bin, 'node'), 0o755);
  }
  /** @type {Record<string, string>} */
  const env = { PATH: bin + ':/usr/bin:/bin', HOME: home, A_PHASE: 'models', A_MODE: 'check', A_STAMP: 'release: v0.0.0; commit: x',
    A_SCRIPT_DIR: path.join(ROOT, 'global') };
  if (o.phwNode !== undefined) env.PHW_NODE = o.phwNode;
  const p = spawnSync(process.execPath, [path.join(ROOT, 'test', 'helpers', 'install-step-driver.js')], { env, encoding: 'utf8', cwd: dir });
  // The driver exits with the step's status, as the shell form echoed it.
  p.stdout += 'STATUS ' + p.status + '\n';
  p.status = 0;
  return { code: p.status, out: p.stdout + p.stderr, fakeRan: fs.existsSync(calls), dir };
}

const systemNode = ['/usr/bin/node', '/bin/node'].some((p) => fs.existsSync(p));

test('the user-layer installer runs src/render/model-defaults.js as its models step', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src', 'commands', 'install-user.js'), 'utf8');
  assert.match(src, /export function modelsStep\(ctx\)/);
  assert.match(src, /src\/render\/model-defaults\.js/);
});

test('no node at all: SKIP, status 2', { skip: (!POSIX && 'POSIX sh') || (systemNode && 'a node in /usr/bin or /bin') }, () => {
  const r = step({ fakeNode: false });
  assert.equal(r.code, 0);
  assert.match(r.out, /^SKIP {4}the session-start model defaults: node \(26 or later\) is required$/m);
  assert.match(r.out, /^STATUS 2$/m);
});

test('an absolute PHW_NODE that is not executable is refused, and the node on PATH is not run', { skip: !POSIX && 'POSIX sh' }, () => {
  const r0 = step({ fakeNode: true, phwNode: '/nonexistent/node' });
  assert.match(r0.out, /^REFUSE {2}the session-start model defaults: PHW_NODE \(\/nonexistent\/node\) is not an executable file; nothing written$/m);
  assert.match(r0.out, /^STATUS 2$/m);
  assert.equal(r0.fakeRan, false);
  const plain = path.join(r0.dir, 'plain-node');
  fs.writeFileSync(plain, '#!/bin/sh\necho PLAIN\n');
  fs.chmodSync(plain, 0o644);
  const r1 = step({ fakeNode: true, phwNode: plain });
  assert.match(r1.out, /is not an executable file; nothing written$/m);
  assert.doesNotMatch(r1.out, /FAKE-NODE|PLAIN/);
  assert.equal(r1.fakeRan, false);
  const r2 = step({ fakeNode: true, phwNode: r0.dir });
  assert.match(r2.out, /is not an executable file; nothing written$/m, 'a directory is not a node');
  assert.equal(r2.fakeRan, false);
});

test('an absolute PHW_NODE that is node runs the step, ahead of the node on PATH', { skip: !POSIX && 'POSIX sh' }, () => {
  const r = step({ fakeNode: true, phwNode: process.execPath });
  assert.equal(r.fakeRan, false);
  assert.doesNotMatch(r.out, /FAKE-NODE|REFUSE|SKIP/);
  assert.match(r.out, /^STATUS 0$/m);
});

test('a relative PHW_NODE is ignored: the node on PATH runs', { skip: !POSIX && 'POSIX sh' }, () => {
  const r = step({ fakeNode: true, phwNode: 'node' });
  assert.equal(r.fakeRan, true);
  assert.match(r.out, /FAKE-NODE/);
  assert.match(r.out, /^STATUS 0$/m);
});
