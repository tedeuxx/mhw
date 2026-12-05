// The npx route (Issue #584): `npx -y github:tedeuxx/mhw install` is the one install command. The copy npx
// runs sits in npx's cache, so after the one confirmation it puts mhw on PATH with npm (a pack of that very
// copy, then npm install -g) and runs the installed mhw's own install with --yes. These cases use a stand-in
// runner and a stand-in for the last step; test/lifecycle/npm-package.test.js runs the route with the real
// npm and npx, offline, in throwaway prefixes and HOMEs.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { install, fromNpx, npxSpec, commandLine } from '../../src/commands/install.js';
import { npxCopy } from '../../src/lib/package.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'mhw-test-npx-')));
after(() => fs.rmSync(base, { recursive: true, force: true }));
const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;

/** A copy laid out as npx lays it out (measured, npm 11.13.0): <cache>/_npx/<hash>/node_modules/mhw. */
function npxTree(label = 'c') {
  const root = path.join(base, label, '_npx', '0123abcd', 'node_modules', 'mhw');
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'mhw', version: VERSION }));
  return root;
}

function sink() {
  const s = { text: '', err: '', io: /** @type {import('../../src/lib/lifecycle.js').Io} */ ({ out: (t) => { s.text += t; }, err: (t) => { s.err += t; }, tty: false }) };
  return s;
}

/**
 * A stand-in runner: the npm calls it was asked for, the installers' --check answering "nothing to do", npm
 * pack writing a tarball, npm install -g and npm root -g answering as told.
 * @param {{ pack?: number, packWrites?: boolean, inst?: number, modules?: string | null }} [o]
 */
function runner(o = {}) {
  /** @type {string[][]} */
  const calls = [];
  /** @type {import('../../src/lib/lifecycle.js').Runner} */
  const run = (exe, args) => {
    calls.push([exe, ...args]);
    if (args[0] === 'pack') {
      const dest = args[args.indexOf('--pack-destination') + 1];
      if (o.pack && !o.packWrites) return [o.pack, ['npm ERR! pack failed']];
      fs.writeFileSync(path.join(dest, 'mhw-' + VERSION + '.tgz'), 'x');
      return [o.pack || 0, ['mhw-' + VERSION + '.tgz']];
    }
    if (args[0] === 'install') return [o.inst || 0, o.inst ? ['npm ERR! install failed'] : ['added 1 package']];
    if (args[0] === 'root') return o.modules === null ? [1, []] : [0, [o.modules || '']];
    return [0, []];
  };
  return { run, calls, npm: () => calls.filter((c) => c[0] === '/stand-in/npm') };
}

/** A global prefix holding an installed mhw entry. */
function globalModules() {
  const modules = fs.mkdtempSync(path.join(base, 'modules-'));
  fs.mkdirSync(path.join(modules, 'mhw', 'bin'), { recursive: true });
  fs.writeFileSync(path.join(modules, 'mhw', 'bin', 'mhw.js'), '');
  return modules;
}

const ENV = { MHW_NPM: '/stand-in/npm', WORKSTATION_MANAGED_ROOT: '/nonexistent-admin-root', HOME: '/nonexistent-home' };

test("npxCopy: only npx's cache layout, with the package's own directory last", () => {
  assert.equal(npxCopy(npxTree('a')), true);
  for (const [label, rel] of /** @type {Array<[string, string[]]>} */ ([['b', ['node_modules', 'mhw']], ['c', ['_npx', 'h', 'mhw']], ['d', ['_npx', 'node_modules', 'mhw']], ['e', ['lib', 'node_modules', 'mhw']],
    ['f', ['_npx', 'h', 'node_modules', 'mhw', 'src']]])) {
    const dir = path.join(base, 'layout-' + label, ...rel);
    fs.mkdirSync(dir, { recursive: true });
    assert.equal(npxCopy(dir), false, rel.join('/'));
  }
  assert.equal(npxCopy(ROOT), false, 'a checkout is not npx');
  assert.equal(npxCopy(path.join(base, 'missing', '_npx', 'h', 'node_modules', 'mhw')), false, 'a path that does not exist');
});

const SHA = '0123456789abcdef0123456789abcdef01234567';
/** @param {string} root @param {string} text */
const stamp = (root, text) => fs.writeFileSync(path.join(root, '.workstation-archive'), text);

test('npxSpec pins the release this copy is: its exact tag, else its commit, else its version', () => {
  const root = npxTree('spec');
  // No stamp: package.json's version.
  assert.equal(npxSpec({}, root), 'github:tedeuxx/mhw#v' + VERSION);
  stamp(root, 'commit: ' + SHA + '\ndescribe: v11.0.0\n');
  assert.equal(npxSpec({}, root), 'github:tedeuxx/mhw#v11.0.0');
  // npx's --package value is not trusted over the copy: the copy is what was confirmed.
  assert.equal(npxSpec({ npm_config_package: 'github:tedeuxx/mhw' }, root), 'github:tedeuxx/mhw#v11.0.0');
  stamp(root, 'commit: ' + SHA + '\ndescribe: v11.0.0-3-g0123456\n');
  assert.equal(npxSpec({}, root), 'github:tedeuxx/mhw#' + SHA);
  stamp(root, 'commit: $Format:%H$\ndescribe: $Format:%(describe)$\n');
  assert.equal(npxSpec({}, root), 'github:tedeuxx/mhw#v' + VERSION);
});

test('the npx route lists putting mhw on PATH, and without a terminal changes nothing', () => {
  const root = npxTree('noterm');
  const r = runner();
  const s = sink();
  let passed = false;
  // The positional form the docs use (`npx -y github:tedeuxx/mhw#v11.0.0 install`): npx sets no
  // npm_config_package for it, so the pin comes from the copy's own stamp.
  stamp(root, 'commit: ' + SHA + '\ndescribe: v11.0.0\n');
  const code = install({}, ENV, s.io, { root, asking: false, run: r.run, pass: () => { passed = true; return 0; } });
  assert.equal(code, 0, s.text);
  assert.ok(s.text.includes('  - ' + commandLine('v' + VERSION) + '\n'), s.text);
  assert.ok(s.text.includes('Nothing was changed: no terminal to confirm in.'));
  assert.ok(s.text.includes('`npx -y github:tedeuxx/mhw#v11.0.0 install --yes`'), s.text);
  assert.deepEqual(r.npm(), [], 'npm ran before a confirmation');
  assert.equal(passed, false);
});

test('the npx route asks once: an abort runs no npm, RETURN puts mhw on PATH and hands over with --yes', () => {
  const root = npxTree('confirm');
  let r = runner();
  let s = sink();
  let handed = /** @type {string[] | null} */ (null);
  /** @type {any} */
  const pass = (/** @type {string} */ exe, /** @type {string[]} */ args) => { handed = [exe, ...args]; return 0; };
  assert.equal(install({}, ENV, s.io, { root, asking: true, confirm: () => false, run: r.run, pass }), 1);
  assert.ok(s.text.includes('Aborted; nothing was changed.'));
  assert.deepEqual(r.npm(), []);
  assert.equal(handed, null);
  const modules = globalModules();
  r = runner({ modules });
  s = sink();
  let asked = 0;
  assert.equal(install({ verbose: true }, ENV, s.io, { root, asking: true, confirm: () => (asked++, true), run: r.run, pass }), 0, s.text);
  assert.equal(asked, 1);
  assert.deepEqual(r.npm().map((c) => c[1]), ['pack', 'install', 'root']);
  assert.equal(r.npm()[0][2], root, 'npm packs this very copy');
  const inst = r.npm()[1];
  assert.deepEqual(inst.slice(1, 3), ['install', '-g']);
  assert.ok(inst.at(-1)?.endsWith('mhw-' + VERSION + '.tgz'), inst.join(' '));
  assert.ok(!fs.existsSync(path.dirname(/** @type {string} */ (inst.at(-1)))), 'the packed tarball is removed');
  assert.deepEqual(handed, [process.execPath, path.join(modules, 'mhw', 'bin', 'mhw.js'), 'install', '--verbose', '--yes']);
  assert.ok(s.text.includes('==> Installing the mhw command\n'), s.text);
  assert.ok(!s.text.includes('Installation successful!'), 'the installed mhw says how it ended, not this copy');
});

test('the npx route forwards --admin, --no-admin and --method, and returns the installed mhw\'s exit code', () => {
  const root = npxTree('flags');
  const modules = globalModules();
  for (const [o, flags] of /** @type {const} */ ([[{ adminOnly: true }, ['--admin', '--yes']], [{ noAdmin: true, method: true }, ['--no-admin', '--method', '--yes']]])) {
    const s = sink();
    /** @type {string[]} */
    let got = [];
    const code = fromNpx(root, 'v' + VERSION, o, ENV, s.io, runner({ modules }).run, (_exe, args) => { got = args.slice(2); return 7; });
    assert.equal(code, 7);
    assert.deepEqual(got, flags);
  }
});

test("the installed mhw is found under the global prefix npx hands over, and only without it from npm root -g", () => {
  const root = npxTree('prefix');
  // npx sets npm_config_global_prefix; npm root -g is not asked (npm masks a secret-like path segment).
  const prefix = fs.mkdtempSync(path.join(base, 'prefix-'));
  fs.mkdirSync(path.join(prefix, 'lib', 'node_modules', 'mhw', 'bin'), { recursive: true });
  fs.writeFileSync(path.join(prefix, 'lib', 'node_modules', 'mhw', 'bin', 'mhw.js'), '');
  let r = runner({ modules: path.join(base, 'not-this-one') });
  /** @type {string[]} */
  let got = [];
  assert.equal(fromNpx(root, 'v' + VERSION, {}, { ...ENV, npm_config_global_prefix: prefix }, sink().io, r.run, (_e, args) => { got = args; return 0; }), 0);
  assert.equal(got[0], path.join(prefix, 'lib', 'node_modules', 'mhw', 'bin', 'mhw.js'));
  assert.deepEqual(r.npm().map((c) => c[1]), ['pack', 'install']);
  // A global prefix holding no mhw: npm root -g is asked.
  const modules = globalModules();
  r = runner({ modules });
  assert.equal(fromNpx(root, 'v' + VERSION, {}, { ...ENV, npm_config_global_prefix: path.join(base, 'empty-prefix') }, sink().io, r.run, (_e, args) => { got = args; return 0; }), 0);
  assert.equal(got[0], path.join(modules, 'mhw', 'bin', 'mhw.js'));
  assert.deepEqual(r.npm().map((c) => c[1]), ['pack', 'install', 'root']);
});

test('the npx route stops, and says so, when a step of npm fails: nothing is handed over', () => {
  const root = npxTree('fail');
  for (const [o, words, code] of /** @type {const} */ ([[{ pack: 3 }, 'npm pack exited 3; nothing was installed.', 3],
    [{ pack: 5, packWrites: true }, 'npm pack exited 5; nothing was installed.', 5], [{ inst: 4 }, 'npm install -g exited 4; the workstation was not changed.', 4],
    [{ modules: null }, 'the installed mhw was not found (npm root -g exited 1).', 1], [{ modules: path.join(base, 'nowhere') }, 'the installed mhw was not found (npm root -g exited 0).', 1]])) {
    const s = sink();
    let passed = false;
    const r = runner(o);
    assert.equal(fromNpx(root, 'v' + VERSION, {}, ENV, s.io, r.run, () => { passed = true; return 0; }), code, JSON.stringify(o));
    assert.ok(s.text.includes('Installation incomplete: ' + words), s.text);
    assert.equal(passed, false, JSON.stringify(o));
    if ('inst' in o) {
      assert.ok(s.text.includes('npm ERR! install failed'), 'npm\'s own error is shown');
      assert.ok(s.text.includes('npm installs global packages under (see `npm prefix -g`).'), s.text);
      assert.ok(s.text.includes('Or install in two steps: `npm install -g github:tedeuxx/mhw#v' + VERSION + '`, then `mhw install`.'), s.text);
    } else {
      assert.ok(s.text.includes('`npx -y github:tedeuxx/mhw#v' + VERSION + ' install` again'), s.text);
    }
  }
  // A failed npm install -g names the global prefix npx handed over.
  const g = sink();
  fromNpx(root, 'v' + VERSION, {}, { ...ENV, npm_config_global_prefix: '/opt/prefix' }, g.io, runner({ inst: 4 }).run, () => 0);
  assert.ok(g.text.includes('npm installs global packages under /opt/prefix. If you cannot write there'), g.text);
  // No npm beside node: nothing runs.
  const s = sink();
  const r = runner();
  const env = { HOME: '/nonexistent-home' };
  const code = fromNpx(root, 'v' + VERSION, {}, env, s.io, r.run, () => 0, () => null);
  assert.equal(code, 1);
  assert.ok(s.text.includes('Installation incomplete: no npm beside the node running mhw'), s.text);
  assert.deepEqual(r.calls, []);
});

test('a checkout and an npm install keep their own install: no npm step, no hand-over', () => {
  const s = sink();
  const r = runner();
  let passed = false;
  install({ yes: true, noAdmin: true }, ENV, s.io, { root: ROOT, asking: false, run: r.run, pass: () => { passed = true; return 0; } });
  assert.deepEqual(r.npm(), []);
  assert.equal(passed, false);
  assert.ok(!s.text.includes('The mhw command:'));
});

test('on Windows, install from npx\'s cache is refused with the two commands to run instead', { skip: process.platform === 'win32' && 'the copy is laid out with a POSIX launcher' }, () => {
  const root = path.join(base, 'win', '_npx', 'h', 'node_modules', 'mhw');
  fs.mkdirSync(root, { recursive: true });
  for (const f of ['package.json', 'bin', 'src', 'global', 'overlay']) fs.cpSync(path.join(ROOT, f), path.join(root, f), { recursive: true });
  const env = { ...process.env, WORKSTATION_LAUNCHER_PLATFORM: 'win32', USERPROFILE: path.join(base, 'win-home'), HOME: path.join(base, 'win-home') };
  const p = spawnSync(process.execPath, [path.join(root, 'bin', 'mhw.js'), 'install'], { env, encoding: 'utf8' });
  assert.equal(p.status, 2, p.stdout + p.stderr);
  assert.equal(p.stdout, '');
  assert.match(p.stderr, /^mhw: on Windows, install with `npm install -g github:tedeuxx\/mhw#vX\.Y\.Z`, then `mhw install`/);
  assert.ok(!fs.existsSync(path.join(base, 'win-home', '.claude')), 'nothing written');
});
