// src/cli.js: the NODE line of `mhw status` (D11) under a stubbed process.version, on the real entry
// (bin/mhw.js), and the ESM entry's module shape.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { throwawayHome } from './helpers/home.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STUB = pathToFileURL(path.join(ROOT, 'test', 'helpers', 'stub-node-version.js')).href;

/**
 * bin/mhw.js under a stubbed process.version, in a throwaway HOME.
 * @param {string[]} args
 * @param {string} version
 * @param {Record<string, string>} env
 */
function mhw(args, version, env) {
  const h = throwawayHome('cli', { MHW_TEST_NODE_VERSION: version, ...env });
  try {
    const p = spawnSync(process.execPath, ['--import', STUB, path.join(ROOT, 'bin', 'mhw.js'), ...args], { env: h.env, cwd: h.dir, encoding: 'utf8' });
    return { code: p.status, out: p.stdout.split(/\r?\n/), err: p.stderr };
  } finally {
    h.cleanup();
  }
}

test('mhw status prints a NODE line that fails visibly on an older node, and keeps its exit code', () => {
  const env = {};
  const old = mhw(['status', '--overlay=none'], 'v20.11.1', env);
  assert.equal(old.out[0], 'NODE    FAIL  node v20.11.1 is older than engines.node >=26; install the Node 26 LTS line or later');
  const cur = mhw(['status', '--overlay=none'], 'v26.13.1', env);
  assert.equal(cur.out[0], 'NODE    ok    node v26.13.1 meets engines.node >=26');
  // A report, like the rest of status: the NODE line never changes status's own exit code.
  assert.equal(old.code, cur.code);
});

test('the NODE line is printed by status alone', () => {
  // Only commands that are refused or print: since #606 every OS takes the lifecycle route, where `update vX.Y.Z`
  // in a checkout checks the tag out in this very tree, so no such command is run here.
  // `update --nope` is refused at parsing, before any git call (lens B2 on PR #650: `update main` ran a real
  // `git fetch --tags` on this checkout before refusing the tag).
  for (const args of [['--help'], ['update', '--nope'], ['install', '--admin', '--no-admin'], ['nope']]) {
    const r = mhw(args, 'v20.11.1', {});
    assert.ok(!r.out.some((l) => l.startsWith('NODE ')), args.join(' ') + ': ' + r.out.join('|'));
  }
});

test('mhw install-windows is refused by name, with the route that replaced it, and runs nothing (#606, ADR-0055)', () => {
  for (const args of [['install-windows'], ['install-windows', '--check'], ['install-windows', '--method', '--overlay=none']]) {
    const r = mhw(args, 'v26.13.1', {});
    assert.equal(r.code, 2, args.join(' '));
    assert.equal(r.err, 'mhw: install-windows was removed (#606): on Windows, run mhw under WSL or Git Bash, where `mhw install`, '
      + '`check`, `status`, `update` and `uninstall` are the same commands as on macOS and Linux\n');
    assert.deepEqual(r.out, ['']);
  }
});

test('the module that answered it is gone, and nothing in the package maps a command onto it (#606)', () => {
  assert.ok(!fs.existsSync(path.join(ROOT, 'src', 'commands', 'install-windows.js')));
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.ok(!JSON.stringify(pkg).includes('install-windows'));
  const cli = fs.readFileSync(path.join(ROOT, 'src', 'cli.js'), 'utf8').replace(/\r\n/g, '\n');
  assert.ok(!/from '\.\/commands\/install-windows\.js'/.test(cli));
  assert.ok(!/['"]win32['"]/.test(cli), 'src/cli.js routes no command by platform');
});

test('the entry points are ES modules with the exports the Python suites import', async () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.type, 'module');
  const cli = await import(pathToFileURL(path.join(ROOT, 'src', 'cli.js')).href);
  for (const name of ['main', 'ROOT', 'INSTALL_WINDOWS_GONE']) assert.ok(name in cli, name);
  for (const name of ['windowsPlan', 'updateLines', 'NPX_WINDOWS']) assert.ok(!(name in cli), name + ' left with the Windows mapping (#606)');
  assert.equal(cli.ROOT, ROOT);
  // #584 removed the npm postinstall and `mhw postinstall`: no lifecycle entry is left beside bin/mhw.js.
  assert.ok(!fs.existsSync(path.join(ROOT, 'bin', 'postinstall.js')));
  assert.ok(!fs.existsSync(path.join(ROOT, 'src', 'commands', 'postinstall.js')));
});
